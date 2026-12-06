// 엔진과 LLM 입출력 함수의 단위 테스트. 실행: node --test tests/engine.test.js
// 소스 파일은 브라우저처럼 전역에 차례로 올린다(파일끼리 전역 이름으로 서로를 쓴다).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
for (const f of ["strings.js", "questions.js", "engine.js", "llm.js"]) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8"), { filename: f });
}

const Q = { a: "따뜻한 거짓말", b: "차가운 진실" };
const LLM_Q = { question: "지금 문을 연다면?", a: "먼저 들어가기", b: "뒤를 지키기", character: "리엔" };
// 한 판을 끝까지: 시작 → 내가 고름 → 질문 전송 → 상대의 선택이 읽힘
const play = (s, q, mine, pick, note) => { startRound(s, q); choose(s, mine); afterSend(s); setPartnerPick(s, pick, note); };

test("처음에는 한 번 시작할 수 있고, 시작하면 횟수가 줄어든다", () => {
  const s = newState();
  assert.equal(canStart(s), true);
  assert.equal(startRound(s, Q), true);
  assert.equal(s.charges, 0);
  assert.equal(s.round.phase, "ask");
  assert.equal(startRound(s, Q), false, "판이 진행 중이면 다시 시작할 수 없다");
});

test("메시지를 TURNS_PER_CHARGE개 보내면 충전되고, 최대치를 넘지 않는다", () => {
  const s = newState();
  s.charges = 0;
  for (let i = 0; i < RULES.TURNS_PER_CHARGE - 1; i++) afterSend(s);
  assert.equal(s.charges, 0);
  assert.equal(untilCharge(s), 1);
  afterSend(s);
  assert.equal(s.charges, 1);
  for (let i = 0; i < RULES.TURNS_PER_CHARGE * 5; i++) afterSend(s);
  assert.equal(s.charges, RULES.MAX_CHARGES);
});

test("같은 쪽을 고르면 통하고 연속이 오른다. 결과가 실려 나가면 판이 끝난다", () => {
  const s = newState();
  startRound(s, LLM_Q);
  assert.equal(effectText(s), "", "고르기 전에는 아무것도 붙지 않는다");
  choose(s, "b");
  assert.match(effectText(s), /문득 리엔의 머릿속에 생각 하나가 스친다\. 지금 문을 연다면\?/);
  afterSend(s);
  setPartnerPick(s, "b", "'뒤를 지키겠다'고 결론을 냈다");
  assert.equal(s.round.match, true);
  assert.equal(s.round.note, "'뒤를 지키겠다'고 결론을 냈다");
  assert.deepEqual(s.sync, { streak: 1, best: 1, hit: 1, total: 1 });
  const text = effectText(s);
  assert.match(text, /같은 순간, 두 사람은 같은 쪽을 떠올렸다/);
  assert.match(text, /리엔의 선택: 「뒤를 지키기」/);
  assert.match(text, /유저의 선택: 「뒤를 지키기」/);
  assert.match(text, /결과: 일치/);
  afterSend(s);
  assert.equal(s.round, null);
  assert.equal(effectText(s), "");
});

test("다르게 고르면 어긋나고 연속이 끊긴다", () => {
  const s = newState();
  s.sync = { streak: 3, best: 3, hit: 3, total: 3 };
  play(s, LLM_Q, "a", "b");
  assert.equal(s.round.match, false);
  assert.deepEqual(s.sync, { streak: 0, best: 3, hit: 3, total: 4 });
  assert.match(effectText(s), /결과: 불일치/);
});

test("단계: 질문을 보내고 → 답을 기다리고 → 상대의 선택이 정해지면 결판난다", () => {
  const s = newState();
  startRound(s, Q);
  choose(s, "a");
  assert.equal(s.round.phase, "await");
  const ask = effectText(s);
  assert.match(ask, /「따뜻한 거짓말」 대 「차가운 진실」/);
  assert.doesNotMatch(ask, /유저의 선택/, "내 선택은 상대에게 알리지 않는다");
  assert.equal(setPartnerPick(s, "a"), false, "질문을 보내기 전에는 상대의 선택을 받을 수 없다");
  afterSend(s);
  assert.equal(s.round.phase, "listen");
  assert.equal(effectText(s), "", "기다리는 동안에는 아무것도 붙지 않는다");
  assert.equal(setPartnerPick(s, "b"), true);
  assert.equal(s.round.match, false);
  assert.match(effectText(s), /선택: 「차가운 진실」\(앞선 응답에서 이미 골랐다\).*결과: 불일치/);
  afterSend(s);
  assert.equal(s.round, null);
});

test("답에서 선택 읽기: 「」 표시 → 한쪽 문구만 → 전자/후자 순으로 보고, 안 갈리면 모름", () => {
  const r = { a: "모두에게 친절하기", b: "한 사람에게만 다정하기" };
  assert.equal(detectPick("모두에게 친절하기, 아니면 한 사람에게만 다정하기. 결론은 「한 사람에게만 다정하기」.", r), "b", "둘 다 나와도 「」가 붙은 쪽");
  assert.equal(detectPick("음… 모두에게\n친절하기 쪽이지.", r), "a", "한쪽만 나오면 그쪽. 줄바꿈·띄어쓰기는 무시");
  // 2026-12-06 실제 제타 응답: 두 문구를 다 떠올린 뒤 '후자'로 결론
  assert.equal(detectPick("…… 모두에게 친절하기. 아니면, 한 사람에게만 다정하기. 잠깐, 이게 왜 갑자기 떠오르지. …… 당연히 후자지.", r), "b");
  assert.equal(detectPick("모두에게 친절하기, 한 사람에게만 다정하기. 굳이 고르자면 전자.", r), "a");
  assert.equal(detectPick("모두에게 친절하기보다는 한 사람에게만 다정하기… 아니, 모르겠다.", r), null);
  assert.equal(detectPick("글쎄, 잘 모르겠네.", r), null);
});

test("지시문은 내레이터 두 줄(이야기 줄 + 규칙 줄)이고, 입력창에서 다시 떼어 낼 수 있다", () => {
  const s = newState();
  startRound(s, Q);
  choose(s, "a");
  const text = effectText(s);
  const lines = text.trim().split("\n\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith("@: *문득 상대의 머릿속에"), lines[0]);
  assert.ok(lines[1].startsWith("@: *" + EFFECT_MARK), lines[1]);
  assert.equal(lines[1].includes("\n"), false, "규칙 줄은 한 문단이어야 통째로 가릴 수 있다");
  assert.equal(stripEffect("안녕, 뭐 해?" + text), "안녕, 뭐 해?");
  assert.equal(stripEffect(text), "", "내 글 없이 지시문만 있어도 깨끗이 떼어진다");
  assert.equal(stripEffect("지시문 없는 글"), "지시문 없는 글");
  afterSend(s); setPartnerPick(s, "a");
  assert.equal(stripEffect("그렇구나." + effectText(s)), "그렇구나.", "결과 지시문도 떼어진다");
});

test("지시문의 서식 기호와 겹치는 글자는 질문에서 뺀다", () => {
  const s = newState();
  startRound(s, { a: "별*표", b: "대[괄]호", question: "줄\n바꿈", character: "리엔" });
  assert.deepEqual([s.round.a, s.round.b, s.round.question], ["별 표", "대 괄 호", "줄 바꿈"]);
});

test("기본 질문은 최근에 낸 것을 피한다", () => {
  const s = newState();
  const seen = [];
  for (let i = 0; i < RULES.NO_REPEAT + 1; i++) seen.push(pickQuestion(s, () => 0));
  assert.equal(new Set(seen.slice(0, RULES.NO_REPEAT)).size, RULES.NO_REPEAT);
});

test("기본 질문 목록: 두 선택지가 서로의 일부가 아니다(답에서 헷갈리지 않게)", () => {
  const flat = (x) => x.replace(/\s+/g, "");
  for (const q of QUESTIONS) {
    assert.ok(!flat(q.a).includes(flat(q.b)) && !flat(q.b).includes(flat(q.a)), `${q.a} / ${q.b}`);
  }
});

test("기록은 최근 HISTORY판만 남긴다", () => {
  const s = newState();
  for (let i = 0; i < RULES.HISTORY + 3; i++) { s.charges = 1; play(s, LLM_Q, "b", "b"); afterSend(s); }
  assert.equal(s.history.length, RULES.HISTORY);
  assert.equal(s.sync.streak, RULES.HISTORY + 3);
});

test("LLM 질문 요청: 최근 대화를 글자 수 한도 안에서 뒤에서부터 담는다", () => {
  const long = "가".repeat(3000);
  const req = buildAskRequest([{ user: false, text: "오래된 말 " + long }, { user: true, text: "중간 " + long }, { user: false, text: "마지막 말" }], "m");
  const body = req.messages[1].content;
  assert.equal(req.model, "m");
  assert.ok(body.includes("마지막 말") && body.includes("[유저] 중간"));
  assert.equal(body.includes("오래된 말"), false);
});

test("LLM 질문 답 읽기: 형식이 맞으면 꺼내고, 틀리면 null. 어느 쪽을 고를지는 받지 않는다", () => {
  const ok = parseAsk('설명… {"character":"리엔","question":"q","a":"A안","b":"B안","pick":"b"} 끝');
  assert.deepEqual(ok, { character: "리엔", question: "q", a: "A안", b: "B안" });
  assert.equal(parseAsk("JSON 없음"), null);
  assert.equal(parseAsk('{"a":"같음","b":"같음"}'), null);
  assert.equal(parseAsk("{깨진 json}"), null);
});

test("LLM 판정 요청: 질문·두 선택지·인물·응답이 들어간다", () => {
  const body = buildJudgeRequest({ question: "지금 문을 연다면?", a: "먼저 들어가기", b: "뒤를 지키기", character: "리엔" }, "…… 당연히 후자지.", "m").messages[1].content;
  for (const part of ["질문: 지금 문을 연다면?", "선택지 a: 「먼저 들어가기」", "선택지 b: 「뒤를 지키기」", "인물: 리엔", "당연히 후자지"]) assert.ok(body.includes(part), part);
});

test("LLM 판정 답 읽기: a나 b만 받는다", () => {
  assert.deepEqual(parseJudge('{"pick":"B","why":"후자라고 결론"}'), { pick: "b", why: "후자라고 결론" });
  assert.equal(parseJudge('{"pick":"none","why":""}'), null);
  assert.equal(parseJudge('{"pick":"둘 다"}'), null);
  assert.equal(parseJudge("모르겠음"), null);
});

test("Decisions API 요청: 두 선택지를 따로 묻는 predicate 질문 두 개", () => {
  const req = buildDecisionRequest({ a: "먼저 들어가기", b: "뒤를 지키기" }, "…… 당연히 후자지.");
  assert.equal(req.model, "gpt-6-luna");
  assert.equal(req.input, "…… 당연히 후자지.");
  assert.deepEqual(req.questions.map((q) => [q.type, q.name]), [["predicate", "picked_a"], ["predicate", "picked_b"]]);
  assert.ok(req.questions[1].instructions.includes("「뒤를 지키기」 쪽을 골랐는가"));
});

test("Decisions API 응답 읽기: 반드시 확률이 높은 쪽으로 판정하고 확신 정도를 남긴다. 형식이 다르면 null", () => {
  const res = (pa, pb) => ({ answers: [{ type: "predicate", name: "picked_a", probability: pa }, { type: "predicate", name: "picked_b", probability: pb }] });
  assert.deepEqual(parseDecision(res(0.04, 0.93)), { pick: "b", why: "판정 확신 93%" });
  assert.deepEqual(parseDecision(res(0.8, 0.1)), { pick: "a", why: "판정 확신 80%" });
  assert.deepEqual(parseDecision(res(0.45, 0.5)), { pick: "b", why: "판정 확신 50%" }, "애매해도 한쪽으로 판정한다");
  assert.equal(parseDecision({ answers: [{ type: "refusal", name: "picked_a" }] }), null, "거절 응답");
  assert.equal(parseDecision({ error: "x" }), null);
});

test("판정기 선택지: Decisions API, 루나, 테라", () => {
  assert.deepEqual(JUDGES, ["decisions", "gpt-6-luna", "gpt-6.1-terra"]);
  assert.ok(JUDGES.includes(LLM_DEFAULTS.judge));
});

test("문구 표: 빈칸이 채워진다", () => {
  assert.equal(t("wait", { n: 3 }), "3턴 뒤");
  assert.equal(t("rate", { hit: 2, total: 5 }), "일치 2/5");
});
