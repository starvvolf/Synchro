// 설정 화면: 폼 ↔ chrome.storage.local["sync:settings"]. 문구는 strings.js에서 채운다.
const SETTINGS = "sync:settings";
const DEFAULTS = { LLM_ON: false, apiKey: "", model: LLM_DEFAULTS.model, judge: LLM_DEFAULTS.judge, TURNS_PER_CHARGE: DEFAULT_RULES.TURNS_PER_CHARGE };
// 판정기 선택지는 llm.js의 JUDGES에서 만든다. "decisions"만 이름을 풀어 쓴다.
document.querySelector('select[name="judge"]').innerHTML =
  JUDGES.map((j) => `<option value="${j}">${j === "decisions" ? t("optJudgeDecisions") : j}</option>`).join("");
const fields = [...document.querySelectorAll("input[name], select[name]")];

for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
document.title = t("optTitle");
for (const i of document.querySelectorAll(".info")) i.onclick = () => document.getElementById(i.dataset.for).classList.toggle("open");

function fill(s) {
  for (const el of fields) {
    if (el.type === "checkbox") el.checked = !!s[el.name];
    else el.value = s[el.name];
  }
  dim();
}
function read() {
  const out = {};
  for (const el of fields) out[el.name] = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value.trim();
  return out;
}
const dim = () => document.getElementById("llm").classList.toggle("off", !document.querySelector('[name="LLM_ON"]').checked);
document.addEventListener("change", dim);

function flash(text, bad = false) {
  const s = document.getElementById("status");
  s.textContent = text;
  s.classList.toggle("bad", bad);
}

document.getElementById("save").onclick = async () => {
  await chrome.storage.local.set({ [SETTINGS]: read() });
  flash(t("optSaved"));
};
document.getElementById("reset").onclick = async () => {
  await chrome.storage.local.remove(SETTINGS);
  fill(DEFAULTS);
  flash(t("optResetDone"));
};
// 지금 폼 값을 저장한 뒤, 짧은 예시로 실제 호출을 두 번 해 본다: 질문 만들기, 판정.
document.getElementById("test").onclick = async () => {
  await chrome.storage.local.set({ [SETTINGS]: { ...read(), LLM_ON: true } });
  flash(t("optTesting"));
  const send = (msg) => chrome.runtime.sendMessage(msg).catch((e) => ({ ok: false, why: String(e) }));
  const sample = [{ user: false, text: "리엔이 결계탑 문 앞에서 머뭇거린다. \"정말 들어갈 거야?\"" }, { user: true, text: "응. 같이 가자." }];
  const asked = await send({ type: "sync-ask", recent: sample });
  const judged = await send({ type: "sync-read", round: { a: "따뜻한 거짓말", b: "차가운 진실" },
    reply: "따뜻한 거짓말, 차가운 진실. 잠깐 고민했지만… 당연히 후자지." });
  await chrome.storage.local.set({ [SETTINGS]: read() });
  const askLine = asked && asked.ok ? t("optTestOk", asked.q) : t("optTestFail", { why: (asked && asked.why) || "?" });
  const judgeOk = judged && judged.ok && judged.pick === "b";
  const judgeLine = judged && judged.ok ? t("optJudge", { pick: judged.pick, via: judged.via }) : t("optTestFail", { why: (judged && judged.why) || "?" });
  flash(`${askLine} / ${judgeLine}`, !(asked && asked.ok && judgeOk));
};

chrome.storage.local.get(SETTINGS).then((v) => fill({ ...DEFAULTS, ...v[SETTINGS] }));
