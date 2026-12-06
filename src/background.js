// 서비스 워커: LLM 호출만 맡는다. 채팅 프레임(content.js)이 부탁하면 OpenAI에 묻고 결과를 돌려준다.
//   sync-ask  : 최근 대화 → 질문 만들기 (Chat Completions)
//   sync-read : 질문 + 제타의 답 → 어느 쪽을 골랐는지 판정 (Decisions API, 실패하면 Chat Completions)
// 키는 설정 화면에서 chrome.storage.local에 저장한 것을 읽는다.
importScripts("llm.js");

const SETTINGS = "sync:settings";
const API = "https://api.openai.com/v1";

async function settings() {
  return (await chrome.storage.local.get(SETTINGS))[SETTINGS] || {};
}

// OpenAI에 POST하고 JSON을 돌려준다. 실패하면 { error }.
async function post(path, key, body) {
  try {
    const res = await fetch(API + path, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok ? await res.json() : { error: `HTTP ${res.status}` };
  } catch (e) {
    return { error: String(e.message || e) };
  }
}
const chatText = (json) => json.choices && json.choices[0] && json.choices[0].message.content;

async function ask(recent) {
  const s = await settings();
  if (!s.LLM_ON || !s.apiKey) return { ok: false, why: "no-key" };
  const json = await post("/chat/completions", s.apiKey, buildAskRequest(recent, s.model || LLM_DEFAULTS.model));
  if (json.error) return { ok: false, why: json.error };
  const q = parseAsk(chatText(json));
  return q ? { ok: true, q } : { ok: false, why: "bad-format" };
}

// 판정. 설정에서 고른 판정기를 쓴다. Decisions API가 실패하면 질문을 만드는 모델에게 같은 판정을 시킨다.
async function read(round, reply) {
  const s = await settings();
  if (!s.LLM_ON || !s.apiKey) return { ok: false, why: "no-key" };
  const judge = JUDGES.includes(s.judge) ? s.judge : LLM_DEFAULTS.judge;
  let out = null, via = judge, failed = "";
  if (judge === "decisions") {
    const decided = await post("/decisions", s.apiKey, buildDecisionRequest(round, reply));
    out = decided.error ? null : parseDecision(decided);
    if (!out) failed = `decisions: ${decided.error || "bad-format"}`;
  }
  if (!out) {
    const model = judge === "decisions" ? s.model || LLM_DEFAULTS.model : judge;
    const json = await post("/chat/completions", s.apiKey, buildJudgeRequest(round, reply, model));
    if (json.error) return { ok: false, why: [failed, `${model}: ${json.error}`].filter(Boolean).join(", ") };
    out = parseJudge(chatText(json));
    via = failed ? `${model} (${failed})` : model;
  }
  return out ? { ok: true, via, ...out } : { ok: false, why: "bad-format" };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === "sync-options") return void chrome.runtime.openOptionsPage();
  if (msg.type === "sync-ask") ask(msg.recent).then(sendResponse);
  else if (msg.type === "sync-read") read(msg.round, msg.reply).then(sendResponse);
  else return;
  return true; // 비동기로 답한다
});
