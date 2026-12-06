// 싱크로 한 판의 규칙. 화면(DOM)과 무관한 순수 함수라 따로 테스트할 수 있다.
//
// 한 판(round)의 단계
//   ask    질문이 떴고 내가 고르기 전
//   await  내가 골랐다. 다음 메시지에 질문을 실어 보낼 차례
//   listen 질문을 보냈다. 상대의 답을 기다린다
//   result 상대의 선택을 읽었다. 다음 메시지에 결과를 실어 보낼 차례
//
// 고르는 것은 언제나 제타의 인물이다. 익스텐션은 그 답을 읽기만 한다.
// 읽는 방법은 둘: LLM 판정(llm.js, 키가 있을 때)과 문구 찾기(detectPick, 키가 없거나 실패했을 때). 둘 다 못 읽으면 패널에서 직접 누른다.

// 숫자 규칙. 설정 화면에서 바꾸면 덮어쓴다. 면접에서 바꿔 보기 쉬운 곳.
const DEFAULT_RULES = {
  START_CHARGES: 1,     // 처음 가진 횟수
  TURNS_PER_CHARGE: 4,  // 메시지를 이만큼 보내면 +1
  MAX_CHARGES: 2,       // 쌓아 둘 수 있는 최대 횟수
  NO_REPEAT: 8,         // 기본 질문을 이 횟수 안에는 다시 내지 않는다
  HISTORY: 8,           // 게이지에 점으로 보여 줄 최근 판 수
};
const RULES = { ...DEFAULT_RULES };

function newState() {
  return {
    turn: 0,                              // 보낸 메시지 수
    charges: RULES.START_CHARGES,
    round: null,                          // 진행 중인 판
    sync: { streak: 0, best: 0, hit: 0, total: 0 },
    history: [],                          // 최근 판 결과 { a, b, mine, pick, match } (최신이 앞)
    asked: [],                            // 최근에 낸 기본 질문 번호
  };
}

const canStart = (state) => state.charges > 0 && !state.round;
const untilCharge = (state) => RULES.TURNS_PER_CHARGE - (state.turn % RULES.TURNS_PER_CHARGE);

// 기본 질문 하나를 고른다. 최근에 낸 것은 피한다. rand는 테스트에서 고정값을 넣을 수 있게 받는다.
function pickQuestion(state, rand = Math.random) {
  const recent = state.asked.slice(0, Math.min(RULES.NO_REPEAT, QUESTIONS.length - 1));
  const pool = QUESTIONS.map((q, i) => i).filter((i) => !recent.includes(i));
  const i = pool[Math.floor(rand() * pool.length)];
  state.asked = [i, ...state.asked].slice(0, RULES.NO_REPEAT);
  return QUESTIONS[i];
}

// 판을 시작한다. q = { a, b } (기본 질문) 또는 { question, a, b, character } (LLM이 만든 질문).
function startRound(state, q) {
  if (!canStart(state)) return false;
  state.charges -= 1;
  const clean = (v) => String(v || "").replace(/[*\[\]\n]/g, " ").trim();   // 지시문의 서식 기호(*, [ ])와 겹치지 않게
  state.round = {
    phase: "ask",
    question: clean(q.question), a: clean(q.a), b: clean(q.b),
    character: clean(q.character),
    mine: null,                  // 내 선택
    pick: null,                  // 상대의 선택. 답을 읽어야 안다
    note: "",                    // 그렇게 읽은 근거 한 줄(LLM 판정일 때). 공개 화면에 보여 준다
  };
  return true;
}

// 내가 고른다. 내 선택은 익스텐션 안에만 두고, 다음 메시지에는 질문만 실린다.
function choose(state, side) {
  const r = state.round;
  if (!r || r.phase !== "ask" || !["a", "b"].includes(side)) return false;
  r.mine = side;
  r.phase = "await";
  return true;
}

// 상대의 선택이 정해졌다(LLM이 읽었거나, 문구로 찾았거나, 내가 직접 눌렀거나).
function setPartnerPick(state, side, note = "") {
  const r = state.round;
  if (!r || r.phase !== "listen" || !["a", "b"].includes(side)) return false;
  r.pick = side;
  r.note = String(note || "");
  settle(state);
  return true;
}

function settle(state) {
  const r = state.round, s = state.sync;
  r.match = r.mine === r.pick;
  r.phase = "result";
  s.total += 1;
  if (r.match) { s.hit += 1; s.streak += 1; s.best = Math.max(s.best, s.streak); }
  else s.streak = 0;
  state.history = [{ a: r.a, b: r.b, mine: r.mine, pick: r.pick, match: r.match }, ...state.history].slice(0, RULES.HISTORY);
}

// 내가 메시지를 하나 보낸 뒤 호출. 그 메시지에 지시문이 실려 나갔으므로 단계를 넘긴다.
function afterSend(state) {
  state.turn += 1;
  if (state.turn % RULES.TURNS_PER_CHARGE === 0 && state.charges < RULES.MAX_CHARGES) state.charges += 1;
  const r = state.round;
  if (r && r.phase === "await") r.phase = "listen";      // 질문이 전달됐다
  else if (r && r.phase === "result") state.round = null; // 결과가 전달됐다. 판 끝
}

// 상대의 답에서 어느 쪽을 골랐는지 찾는다. 확실한 신호부터 차례로 본다. 끝까지 갈리지 않으면 모름(null) → 패널에서 직접 누른다.
// 실제 제타에서 인물은 두 선택지를 다 떠올리며 저울질한 뒤 "당연히 후자지"처럼 결론을 냈다. 그래서 문구가 나왔는지만으로는 못 가린다.
function detectPick(text, round) {
  const flat = (s) => s.replace(/\s+/g, "");
  const body = flat(text), a = flat(round.a), b = flat(round.b);
  const count = (needle) => body.split(needle).length - 1;
  const decide = (x, y) => (x > 0 && y === 0 ? "a" : y > 0 && x === 0 ? "b" : null);
  return decide(count(`「${a}」`), count(`「${b}」`))     // 1) 결론에만 붙이라고 한 「」 표시
    || decide(count(a), count(b))                         // 2) 한쪽 문구만 나옴
    || decide(count("전자"), count("후자"));              // 3) "전자" / "후자"로 결론
}

// 다음 메시지 끝에 붙일 지시문. 제타 모델이 읽는다. 제타의 내레이터 표기(줄 앞에 "@:")로 두 줄을 붙인다.
//   1) 이야기 줄: 그대로 보여도 되는 서술. "문득 ○○의 머릿속에 생각 하나가 스친다…"
//   2) 규칙 줄: [OOC: 싱크로 …]. 모델에게만 필요한 말이라 화면에서는 칩으로 가린다(veil.js).
// - 질문은 유저가 묻는 것이 아니라 인물의 속마음에 떠오르는 생각으로 들어간다(이야기 흐름을 끊지 않게).
// - 형식은 제타 유저들의 관습을 따랐다: 내레이터로 입력, 대괄호, 대문자 OOC, 콜론 뒤 한 칸.
// - 규칙 줄은 줄바꿈 없는 한 문단이다. 그래야 말풍선에서 그 문단 하나만 찾아 가릴 수 있다.
// - '결과: 일치/불일치' 문구는 칩에 무엇을 보여 줄지 정하는 데도 쓴다.
const EFFECT_MARK = "[OOC: 싱크로";
const STORY_LEADS = ["@: *문득 ", "@: *같은 순간, "];   // 이야기 줄의 첫머리. 입력창에서 다시 떼어 낼 때 찾는다

function effectText(state) {
  const r = state.round;
  if (!r) return "";
  const q = `${r.question ? `질문 「${r.question}」 — ` : ""}「${r.a}」 대 「${r.b}」`;
  const name = r.character || "상대";
  const who = r.character || "상대(지금 유저와 이야기하던 인물)";
  const block = (story, rule) => `\n\n@: *${story}*\n\n@: *${EFFECT_MARK} ${rule} 이야기는 하던 대로 이어 가고, 이 지시 자체는 언급하지 않는다.]*`;
  if (r.phase === "await") {
    return block(
      `문득 ${name}의 머릿속에 생각 하나가 스친다. ${r.question ? r.question + " " : ""}「${r.a}」 아니면 「${r.b}」. 둘 중 하나만 고른다면.`,
      `질문. ${q}. ${who}의 속마음에 위 생각이 떠오른다. 그 인물은 속으로 자기 성격대로 한쪽을 고른다. ` +
      `그 속마음을 독백이나 서술로 보여 준다. 두 쪽을 저울질해도 좋다. 다만 반드시 이번 응답 안에서 한쪽으로 결론을 낸다. 미루거나, 둘 다 고르거나, 둘 다 버리지 않는다. 결론을 내릴 때는 고른 쪽 문구만 「」 안에 글자 그대로 한 번 쓰고 이유를 덧붙인다. ` +
      `고르지 않은 쪽에는 「」를 붙이지 않는다. 유저가 무엇을 골랐는지는 모른다.`);
  }
  if (r.phase === "result") {
    const pick = r.pick === "a" ? r.a : r.b, mine = r.mine === "a" ? r.a : r.b;
    const told = `${who}의 선택: 「${pick}」(앞선 응답에서 이미 골랐다).`;
    const react = r.match
      ? "결과: 일치. 말하지 않아도 마음이 통한 순간이 생긴다(눈이 마주친다, 같은 말을 동시에 꺼낸다 등 인물과 장면에 맞게). 기분이 좋아지고 유저에 대한 호감이 오른 것을 대사와 묘사에, 상태창이 있으면 거기에도 반영한다."
      : "결과: 불일치. 미묘하게 어긋난 순간이 생긴다(말이 엇갈린다, 머쓱한 침묵, 티격태격 등 인물과 장면에 맞게). 분위기가 살짝 서먹해진 것을 대사와 묘사에, 상태창이 있으면 거기에도 반영한다. 바로 좋게 수습하지 않는다.";
    return block(
      r.match ? "같은 순간, 두 사람은 같은 쪽을 떠올렸다." : "같은 순간, 두 사람이 떠올린 것은 서로 달랐다.",
      `결과. ${q}. ${told} 유저의 선택: 「${mine}」. ${react}`);
  }
  return "";
}

// 입력창 값에서 우리가 붙인 두 줄을 떼어 낸다(다시 붙일 때 중복 방지). 규칙 줄을 찾고, 그 앞이 이야기 줄이면 같이 뗀다.
function stripEffect(text) {
  const i = text.indexOf(EFFECT_MARK);
  if (i < 0) return text;
  const lineStart = text.lastIndexOf("@:", i);
  let head = text.slice(0, lineStart >= 0 ? lineStart : i).replace(/\s+$/, "");
  for (const lead of STORY_LEADS) {
    const j = head.lastIndexOf(lead);
    if (j >= 0 && !head.slice(j).includes("\n")) head = head.slice(0, j).replace(/\s+$/, "");
  }
  return head;
}

if (typeof module !== "undefined") {
  module.exports = { DEFAULT_RULES, RULES, newState, canStart, untilCharge, pickQuestion, startRound, choose,
    setPartnerPick, afterSend, detectPick, effectText, stripEffect, EFFECT_MARK, STORY_LEADS };
}
