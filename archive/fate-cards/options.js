// 설정 화면: 폼 ↔ RULES. 확률은 화면에서 %로 보여 주고 저장은 0~1로 한다.
const SETTINGS = "fate:settings";
const fields = [...document.querySelectorAll("input[name]")];

function fill(rules) {
  for (const el of fields) {
    const v = rules[el.name];
    if (el.type === "checkbox") el.checked = v;
    else el.value = "pct" in el.dataset ? Math.round(v * 100) : v;
  }
  dimOff();
}

function read() {
  const out = {};
  for (const el of fields) {
    if (el.type === "checkbox") out[el.name] = el.checked;
    else out[el.name] = "pct" in el.dataset ? Number(el.value) / 100 : Number(el.value);
  }
  return out;
}

// 꺼진 방식의 입력칸은 흐리게
function dimOff() {
  for (const fs of document.querySelectorAll("fieldset[data-toggle]")) {
    fs.classList.toggle("off", !fs.querySelector(`input[name="${fs.dataset.toggle}"]`).checked);
  }
}
document.addEventListener("change", dimOff);

function flash(text) {
  const s = document.getElementById("status");
  s.textContent = text;
  setTimeout(() => (s.textContent = ""), 1500);
}

document.getElementById("save").onclick = async () => {
  await chrome.storage.local.set({ [SETTINGS]: read() });
  flash("저장했습니다");
};

document.getElementById("reset").onclick = async () => {
  await chrome.storage.local.remove(SETTINGS);
  fill(DEFAULT_RULES);
  flash("기본값으로 되돌렸습니다");
};

// 지금 폼 값으로(저장 전이어도) 뽑기를 흉내 내 본다. 메시지 3개마다 한 번 뽑는다고 가정.
document.getElementById("simulate").onclick = () => {
  Object.assign(RULES, DEFAULT_RULES, read());
  const r = simulate(1000, RULES.TURNS_PER_CHARGE);
  document.getElementById("sim").innerHTML =
    `메시지 ${RULES.TURNS_PER_CHARGE}개마다 한 번씩 1000번 뽑았을 때 — 저주 비율 <b>${Math.round(r.nerfRate * 100)}%</b>, ` +
    `최장 연속 저주 <b>${r.maxNerfRun}번</b>, 최장 연속 후원 ${r.maxBuffRun}번`;
};

chrome.storage.local.get(SETTINGS).then((v) => fill({ ...DEFAULT_RULES, ...v[SETTINGS] }));
