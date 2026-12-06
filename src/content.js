// 연결부: 어댑터로 화면을 읽고 → 엔진으로 상태를 바꾸고 → 패널에 그리고 → 지시문을 입력창에 넣는다.

(async function main() {
  if (window.__syncLoaded) return;          // 같은 프레임에 두 번 주입돼도 패널은 하나
  window.__syncLoaded = true;
  const adapter = ZETA_ADAPTER;
  if (!adapter.matches() || !(await adapter.ready())) return;   // 채팅 화면이 아닌 프레임은 건너뜀

  // 설정 화면에서 저장한 값. 규칙 숫자는 RULES에 덮어쓰고, LLM은 켜져 있고 키가 있을 때만 쓴다.
  const SETTINGS = "sync:settings";
  let settings = {};
  function applySettings(s) {
    settings = s || {};
    Object.assign(RULES, DEFAULT_RULES);
    if (settings.TURNS_PER_CHARGE > 0) RULES.TURNS_PER_CHARGE = settings.TURNS_PER_CHARGE;
  }
  applySettings((await chrome.storage.local.get(SETTINGS))[SETTINGS]);
  const llmOn = () => !!(settings.LLM_ON && settings.apiKey);

  const key = () => `sync:${adapter.name}:${adapter.roomKey()}`;
  const load = async () => ({ ...newState(), ...(await chrome.storage.local.get(key()))[key()] });
  let state = await load();
  const save = () => chrome.storage.local.set({ [key()]: state });

  let ui = {};                               // 저장하지 않는 화면 상태 { loading, note }
  const draw = () => panel.render(state, ui);

  // 지시문을 입력창 끝에 붙인다(자동 전송은 하지 않는다. 보내는 건 언제나 사용자).
  // React가 값을 덮어쓰지 않도록 네이티브 setter로 넣고 input 이벤트를 보낸다.
  function syncInput() {
    const el = adapter.input();
    if (!el) return;
    const mine = stripEffect(el.value), next = mine + effectText(state);
    if (next === el.value) return;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (document.activeElement === el) el.setSelectionRange(mine.length, mine.length);  // 내 글은 지시문 앞에 쓰게
  }
  document.addEventListener("focusin", (e) => {
    const el = adapter.input();
    if (e.target !== el) return;
    const at = stripEffect(el.value).length;
    setTimeout(() => { if (el.selectionStart > at) el.setSelectionRange(at, at); }, 0);
  });

  // LLM에 보낼 최근 대화. 내 메시지에 붙어 있던 지시문은 뗀다.
  const recent = () => adapter.messages().slice(-12).map((m) => ({ user: m.user, text: stripEffect(m.text) }));

  function settled() {                       // 양쪽 선택이 정해진 직후
    ui = {};
    save(); draw(); syncInput();
    panel.reveal(state.round);
  }

  const panel = createPanel({
    anchor: adapter.composer,
    async onStart() {
      if (!canStart(state) || ui.loading) return;
      let q = null;
      ui = {};
      if (llmOn()) {
        ui = { loading: true }; draw();
        const res = await chrome.runtime.sendMessage({ type: "sync-ask", recent: recent() }).catch(() => null);
        ui = res && res.ok ? {} : { note: t("llmFailed") };
        if (res && res.ok) q = res.q;
      }
      startRound(state, q || pickQuestion(state));
      save(); draw();
    },
    onChoose(side) {
      if (!choose(state, side)) return;
      ui = {};
      save(); draw(); syncInput();
    },
    onPartner(side) {                        // 답을 못 읽었을 때 직접 눌러 준다
      if (setPartnerPick(state, side)) settled();
    },
  });
  installVeil();
  draw();
  syncInput();
  veilMessages(adapter.messages());

  chrome.storage.onChanged.addListener((changes) => {
    if (changes[SETTINGS]) { applySettings(changes[SETTINGS].newValue); draw(); }
  });

  // 사용자가 실제로 '보냈을 때'만 턴을 센다. 새로고침·스크롤로 지난 메시지가 다시 그려지는 건 무시한다.
  // 보내는 순간 화면에 있던 메시지 키도 적어 둔다(preSend). 그 뒤에 생긴 메시지만 '답'으로 보기 위해서다.
  // 보낸 뒤에 적으면 늦다: 제타는 내 메시지와 답이 들어갈 빈 자리를 한꺼번에 그릴 수 있다.
  let armed = false, preSend = null;
  const arm = () => { armed = true; preSend = new Set(adapter.messages().map((m) => m.key)); };
  document.addEventListener("keydown", (e) => {
    if (e.target === adapter.input() && e.key === "Enter" && !e.shiftKey && !e.isComposing) arm();
  }, true);
  document.addEventListener("click", (e) => {
    const btn = adapter.sendButton();
    if (btn && btn.contains(e.target)) arm();
  }, true);

  // 내레이터 줄만 보낸 메시지는 내 말풍선 모양이 아닐 수 있어서, 우리 지시문이 든 메시지도 내 것으로 본다.
  const isMine = (m) => m.user || m.raw.includes(EFFECT_MARK);
  const userKeys = () => adapter.messages().filter(isMine).map((m) => m.key);

  // 질문을 실어 보낸 뒤 온 상대의 답에서 선택을 읽는다. 기다리는 단계(listen) 동안 0.7초마다 화면을 본다.
  // - 답은 글자 단위로 흘러나온다. 두 번 연달아 같은 글이면(약 1.4초 동안 그대로면) 다 온 것으로 본다.
  // - 어떤 메시지가 '답'인가: 질문을 보낸 순간에 없던 메시지(baseline에 없는 키). 새로고침해서 baseline이 없으면 질문 메시지보다 뒤(data-index)에 있는 것.
  // - 읽는 순서: LLM 판정(키가 있을 때) → 문구 찾기 → 그래도 모르면 패널에 직접 누르는 버튼.
  // - 8초가 지나도 답을 못 찾으면 멈춰 있지 않고 직접 누르는 버튼을 보여 준다.
  let baseline = null, lastReply = "", stable = 0, waited = 0, reading = false;
  const resetListen = () => { baseline = preSend; lastReply = ""; stable = 0; waited = 0; };

  function replyText() {
    const all = adapter.messages();
    const asked = all.filter((m) => m.raw.includes(EFFECT_MARK)).pop();
    const isReply = (m) => !isMine(m) && ((baseline && !baseline.has(m.key)) || (!!asked && m.idx > asked.idx));
    return all.filter(isReply).map((m) => m.text).join("\n");
  }

  async function readReply(reply) {
    let side = null, note = "", hint = "";
    if (llmOn()) {
      reading = true; ui = { reading: true }; draw();
      const res = await chrome.runtime.sendMessage({ type: "sync-read", round: state.round, reply }).catch((e) => ({ ok: false, why: String(e) }));
      reading = false;
      if (res && res.ok) { side = res.pick; note = res.why; }
      else hint = t("hintFailed", { why: (res && res.why) || "?" });   // 호출이 왜 실패했는지 패널에 보여 준다
    }
    else hint = t("hintLLMOff");
    if (!side) side = detectPick(reply, state.round);
    if (side && setPartnerPick(state, side, note)) settled();
    else { ui = { manual: true, hint: `${hint} · ${t("hintReplySize", { n: reply.length })}` }; draw(); }   // 왜 못 읽었는지 한 줄로
  }

  setInterval(() => {
    if (!state.round || state.round.phase !== "listen" || reading || (ui.manual && !ui.noReply)) return;   // 답을 못 찾아 버튼을 띄운 뒤에도 계속 찾아본다
    const reply = replyText();
    waited += 1;
    stable = reply && reply === lastReply ? stable + 1 : 0;
    lastReply = reply;
    if (stable >= 2) readReply(reply);
    else if (!reply && waited === 12) {
      const all = adapter.messages();
      ui = { manual: true, noReply: true, hint: `${t("hintNoReply")} · ${t("hintCounts", { all: all.length, mine: all.filter(isMine).length, base: baseline ? baseline.size : "-" })}` };
      draw();
    }
  }, 700);

  // 새 메시지는 개수가 아니라 키로 판별한다(제타 목록은 가상화되어 개수가 줄었다 늘었다 할 수 있다).
  // 처음 보이는 키는 기준선으로만 등록하고, 전송 동작 뒤에 새로 나타난 내 메시지만 한 턴으로 센다.
  let seen = new Set(userKeys());
  let lastRoom = key();
  new MutationObserver(async () => {
    if (key() !== lastRoom) {               // 다른 대화방으로 이동
      lastRoom = key();
      state = await load();
      seen = new Set(userKeys());
      ui = {};
      draw(); syncInput();
      return;
    }
    veilMessages(adapter.messages());
    const fresh = userKeys().filter((k) => !seen.has(k));
    if (!fresh.length) return;
    fresh.forEach((k) => seen.add(k));
    if (!armed) return;                     // 보낸 게 아니라 다시 그려진 것
    armed = false;
    afterSend(state);
    resetListen();                          // 지금 화면에 있는 메시지는 '답'이 아니다
    ui = {};
    save(); draw();
    setTimeout(syncInput, 50);              // 앱이 입력창을 비운 뒤에 남은 지시문을 다시 채운다
  }).observe(adapter.chatContainer() || document.body, { childList: true, subtree: true, characterData: true });
})();
