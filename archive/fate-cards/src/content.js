// 연결부: 어댑터로 화면을 읽고 → 카드 상태를 바꾸고 → 패널에 그리고 → 효과를 입력창에 넣는다.

(async function main() {
  if (window.__fateLoaded) return;          // 같은 프레임에 두 번 주입돼도 패널은 하나
  window.__fateLoaded = true;
  const adapter = [ZETA_ADAPTER, ASTEL_ADAPTER].find((a) => a.matches());
  if (!adapter || !(await adapter.ready())) return;   // 채팅 화면이 아닌 프레임은 건너뜀

  // 설정 화면(options.html)에서 저장한 규칙이 있으면 기본값을 덮어쓴다.
  const SETTINGS = "fate:settings";
  Object.assign(RULES, (await chrome.storage.local.get(SETTINGS))[SETTINGS]);

  const key = () => `fate:${adapter.name}:${adapter.roomKey()}`;
  const load = async () => ({ ...newState(), ...(await chrome.storage.local.get(key()))[key()] });  // 예전 버전 상태에 없는 칸은 기본값
  let state = await load();
  const save = () => chrome.storage.local.set({ [key()]: state });

  // 걸려 있는 카드 효과를 입력창 끝에 붙인다(사용자가 보고 고칠 수 있게, 자동 전송은 하지 않음).
  // React 같은 프레임워크가 값을 덮어쓰지 않도록 네이티브 setter로 넣고 input 이벤트를 보낸다.
  function syncInput() {
    const el = adapter.input();
    if (!el) return;
    const next = stripEffect(el.value) + effectText(state);
    if (next === el.value) return;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set;
    setter.call(el, next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  const panel = createPanel({
    onDraw() {
      const result = draw(state);
      if (!result) return;
      save();
      panel.render(state);
      panel.reveal(result);
      syncInput();
    },
  });
  panel.render(state);
  syncInput();

  // 다른 탭에서 설정을 바꾸면 바로 반영한다.
  chrome.storage.onChanged.addListener((changes) => {
    if (!changes[SETTINGS]) return;
    Object.assign(RULES, DEFAULT_RULES, changes[SETTINGS].newValue);
    panel.render(state);
  });

  // 사용자가 실제로 '보냈을 때'만 턴을 센다. 새로고침·스크롤로 지난 메시지가 다시 그려지는 건 무시한다.
  let armed = false;
  document.addEventListener("keydown", (e) => {
    if (e.target === adapter.input() && e.key === "Enter" && !e.shiftKey && !e.isComposing) armed = true;
  }, true);
  document.addEventListener("click", (e) => {
    const btn = adapter.sendButton();
    if (btn && btn.contains(e.target)) armed = true;
  }, true);

  // 새 메시지는 개수가 아니라 키로 판별한다(제타 목록은 가상화되어 개수가 줄었다 늘었다 할 수 있음).
  // 처음 보이는 키는 기준선으로만 등록하고, 전송 동작 뒤에 새로 나타난 사용자 메시지만 한 턴으로 센다.
  let seen = new Set(adapter.userMessages().map((m) => m.key));
  let lastRoom = key();
  new MutationObserver(async () => {
    if (key() !== lastRoom) {               // 다른 대화방으로 이동
      lastRoom = key();
      state = await load();
      seen = new Set(adapter.userMessages().map((m) => m.key));
      panel.render(state);
      syncInput();
      return;
    }
    const fresh = adapter.userMessages().filter((m) => !seen.has(m.key));
    if (!fresh.length) return;
    fresh.forEach((m) => seen.add(m.key));
    if (!armed) return;                     // 보낸 게 아니라 다시 그려진 것
    armed = false;
    afterSend(state);
    save();
    panel.render(state);
    setTimeout(syncInput, 50);              // 앱이 입력창을 비운 뒤에 남은 효과를 다시 채운다
  }).observe(adapter.chatContainer() || document.body, { childList: true, subtree: true });
})();
