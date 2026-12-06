// LLM을 쓰는 두 곳. 요청을 만들고 답을 읽는 순수 함수만 둔다. 실제 호출은 background.js가 한다(키를 채팅 페이지 쪽에 두지 않으려고).
//   1) 질문 만들기: 지금 장면에 맞는 양자택일 질문 (Chat Completions)
//   2) 판정: 제타 인물의 답을 읽고 어느 쪽을 골랐는지 정하기
//      - 먼저 OpenAI Decisions API(POST /v1/decisions). 글을 쓰는 대신 정해 둔 질문에 확률로 답하는 전용 창구라 빠르고 싸다.
//      - 실패하면 Chat Completions로 같은 판정을 시킨다.
// 어느 쪽을 고를지는 LLM이 정하지 않는다. 고르는 것은 언제나 제타의 인물이다.

// model: 질문을 만드는 모델. judge: 판정기. 설정 화면에서 고른다.
const LLM_DEFAULTS = { model: "gpt-6-luna", judge: "decisions", decisionModel: "gpt-6-luna", maxChars: 4000 };
// 판정기 선택지. "decisions"는 Decisions API(gpt-6-luna 고정), 나머지는 그 이름의 모델에게 Chat Completions로 판정을 시킨다.
const JUDGES = ["decisions", "gpt-6-luna", "gpt-6.1-terra"];

const ASK_SYSTEM = `너는 캐릭터 챗 롤플레이의 미니게임 '싱크로'를 진행한다.
이야기 도중 상대 인물의 속마음에 문득 양자택일의 생각이 떠오르고, 유저도 같은 질문에 답해 같은 쪽을 골랐는지 본다.
아래 대화를 읽고 다음을 정한다.
1. character: 지금 유저와 가장 직접 이야기하고 있는 인물의 이름(유저 자신은 제외).
2. question: 지금 장면에서 그 인물의 속마음에 문득 떠오를 법한 양자택일 질문 한 줄. 이야기 흐름을 깨지 않는 것으로.
3. a, b: 두 선택지. 각각 14자 이내. 둘 다 아까워서 고민되는 것으로. 한쪽이 뻔히 좋으면 안 된다. 그 인물의 성격을 아는 사람이라면 짐작할 수 있지만 확신은 못 할 정도로. 두 선택지에 같은 낱말이 겹치지 않게 쓴다.
어느 쪽을 고를지는 정하지 않는다.
JSON 한 줄로만 답한다: {"character":"","question":"","a":"","b":""}`;

const JUDGE_SYSTEM = `너는 캐릭터 챗 미니게임의 판정자다.
이야기 속 인물이 속으로 양자택일 질문을 받았다. 아래 응답을 읽고 그 인물이 최종적으로 어느 쪽을 골랐는지 판정한다.
- 저울질하다가 뒤집을 수 있다. 마지막 결론을 본다.
- '전자'·'후자', 돌려 말하기, 부정("~는 아니다")도 해석한다. 선택지 문구가 그대로 나오지 않아도 뜻으로 판단한다.
- 반드시 a나 b 중 하나로 판정한다. 결론이 흐리면 더 기울어진 쪽을 고른다.
JSON 한 줄로만 답한다: {"pick":"a" | "b","why":"그렇게 판단한 근거를 응답의 표현을 짚어 한 문장으로"}`;

// recent: [{ user: boolean, text }] 오래된 것 → 최신. 뒤에서부터 글자 수 한도까지만 보낸다.
function buildAskRequest(recent, model = LLM_DEFAULTS.model) {
  const lines = [];
  let used = 0;
  for (const m of [...recent].reverse()) {
    const line = `${m.user ? "[유저]" : "[상대·서술]"} ${m.text}`;
    if (used + line.length > LLM_DEFAULTS.maxChars && lines.length) break;
    lines.unshift(line.slice(-LLM_DEFAULTS.maxChars));
    used += line.length;
  }
  return { model, messages: [
    { role: "system", content: ASK_SYSTEM },
    { role: "user", content: `대화:\n<<<\n${lines.join("\n\n")}\n>>>` },
  ] };
}

// round: 진행 중인 판 { question, a, b, character }, reply: 질문을 보낸 뒤 제타가 쓴 답.
function buildJudgeRequest(round, reply, model = LLM_DEFAULTS.model) {
  return { model, messages: [
    { role: "system", content: JUDGE_SYSTEM },
    { role: "user", content: `${round.question ? `질문: ${round.question}\n` : ""}선택지 a: 「${round.a}」\n선택지 b: 「${round.b}」\n` +
      `인물: ${round.character || "유저와 이야기하던 인물"}\n응답:\n<<<\n${String(reply).slice(-LLM_DEFAULTS.maxChars)}\n>>>` },
  ] };
}

// Decisions API 요청. "a를 골랐는가", "b를 골랐는가"를 따로 묻고 각각 확률을 받는다(predicate 질문 두 개).
// 고르기(choice) 질문 하나로 물을 수도 있지만, 선택지 순서에 따라 확률이 달라진다는 사용 후기가 있어 따로 묻는 쪽을 택했다.
function buildDecisionRequest(round, reply) {
  const ask = (x) => `이야기 속 인물이 속으로 양자택일을 했다. 두 선택지는 「${round.a}」와 「${round.b}」다. ` +
    `인물이 최종 결론으로 「${x}」 쪽을 골랐는가? 저울질하다 뒤집었으면 마지막 결론을 본다. "전자"는 「${round.a}」, "후자"는 「${round.b}」를 가리킨다. 결론이 흐리면 더 기울어진 쪽을 참으로 본다.`;
  return {
    model: LLM_DEFAULTS.decisionModel,
    input: String(reply).slice(-LLM_DEFAULTS.maxChars),
    questions: [
      { type: "predicate", name: "picked_a", instructions: ask(round.a) },
      { type: "predicate", name: "picked_b", instructions: ask(round.b) },
    ],
  };
}

// Decisions API 응답 { answers: [{ type, name, probability }] } → { pick: "a" | "b", why }. 형식이 다르면 null.
// 반드시 한쪽으로 판정한다: 확률이 더 높은 쪽. 얼마나 확신하는지는 why에 담아 공개 화면에 보여 준다.
function parseDecision(json) {
  const answers = json && Array.isArray(json.answers) ? json.answers : null;
  if (!answers) return null;
  const prob = (name) => { const x = answers.find((v) => v && v.name === name); return x && typeof x.probability === "number" ? x.probability : null; };
  const pa = prob("picked_a"), pb = prob("picked_b");
  if (pa === null || pb === null) return null;
  return { pick: pa >= pb ? "a" : "b", why: `판정 확신 ${Math.round(Math.max(pa, pb) * 100)}%` };
}

// 모델 답에서 JSON을 꺼낸다. 형식이 틀리면 null → 호출한 쪽이 대비책으로 넘어간다.
function parseJSON(content) {
  const m = String(content).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
const str = (v) => (typeof v === "string" ? v.trim() : "");

function parseAsk(content) {
  const j = parseJSON(content);
  if (!j) return null;
  const out = { character: str(j.character), question: str(j.question), a: str(j.a), b: str(j.b) };
  return out.a && out.b && out.a !== out.b ? out : null;
}

function parseJudge(content) {
  const j = parseJSON(content);
  if (!j) return null;
  const pick = str(j.pick).toLowerCase();
  return ["a", "b"].includes(pick) ? { pick, why: str(j.why) } : null;
}

if (typeof module !== "undefined") {
  module.exports = { LLM_DEFAULTS, JUDGES, ASK_SYSTEM, JUDGE_SYSTEM, buildAskRequest, buildJudgeRequest, buildDecisionRequest,
    parseAsk, parseJudge, parseDecision };
}
