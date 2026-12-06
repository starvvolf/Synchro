// 화면 오른쪽 아래 패널과 결과 공개 연출. Shadow DOM 안에 그려서 제타 화면의 스타일과 섞이지 않게 한다.
// 문구는 전부 strings.js의 t()로 가져온다.

const PANEL_CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  /* 위치는 place()가 입력창 바로 위 가운데로 맞춘다. 평소에는 작은 알약 모양으로 접혀 있고, 판이 진행 중일 때만 펼쳐진다. */
  .wrap { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 2147483646; width: 288px;
          font: 13px/1.5 system-ui, sans-serif; color: #ece6d6; }
  .wrap.mini { width: auto; }
  .mini .box { border-radius: 999px; }
  .mini .head { padding: 4px 12px; gap: 8px; }
  .mini .tools { display: none; }
  .mini.ready .box { animation: glow 1.8s ease-in-out infinite; border-color: #6d5a2c; }
  .box { background: linear-gradient(#1b1630, #120f20); border: 1px solid #4a3f6e; border-radius: 14px;
         box-shadow: 0 8px 28px rgba(0,0,0,.5); overflow: hidden; }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; cursor: pointer; }
  .head b { letter-spacing: .08em; color: #f1d58a; font-size: 13px; }
  .head .mini-streak { color: #1b1630; background: #f1d58a; font-size: 11px; margin-left: 8px; border-radius: 999px; padding: 0 8px; }
  .wrap:not(.mini) .mini-streak { display: none; }   /* 접었을 때만 머리줄에 상태(지금 / N턴 뒤)를 보여 준다 */
  .wrap.mini:not(.ready) .mini-streak { background: #2f2750; color: #a89fc4; }
  .tools { color: #a89fc4; font-size: 12px; display: flex; gap: 10px; }
  .tools a { cursor: pointer; }
  .body { padding: 4px 14px 14px; }
  .mini .body { display: none; }

  /* 게이지: 연속 횟수를 크게, 최근 판을 점으로 */
  .gauge { display: flex; align-items: flex-end; gap: 12px; margin-bottom: 12px; }
  .gauge .num { font: 800 34px/1 system-ui; color: #f1d58a; font-variant-numeric: tabular-nums; }
  .gauge .num small { font: 500 11px/1 system-ui; color: #a89fc4; margin-left: 4px; letter-spacing: .06em; }
  .gauge .side { flex: 1; text-align: right; }
  .dots { display: flex; gap: 4px; justify-content: flex-end; height: 8px; }
  .dots i { width: 8px; height: 8px; border-radius: 50%; background: #f1d58a; }
  .dots i.miss { background: none; border: 1.5px solid #ff9e9e; }
  .rate { color: #8d879c; font-size: 11px; margin-top: 5px; }

  /* 시작 버튼 */
  .go { width: 100%; border: 1px solid #6d5a2c; border-radius: 12px; padding: 12px; cursor: pointer;
        background: #241d3d; color: #f1d58a; font: 700 15px system-ui; letter-spacing: .1em;
        display: flex; align-items: center; justify-content: center; gap: 10px; }
  .go small { font: 500 11px system-ui; letter-spacing: 0; color: #1b1630; background: #f1d58a; border-radius: 999px; padding: 1px 8px; }
  .go.ready { animation: glow 1.8s ease-in-out infinite; }
  .go:disabled { cursor: default; color: #6f688a; border-color: #2f2750; animation: none; }
  .go:disabled small { background: #2f2750; color: #a89fc4; }
  @keyframes glow { 50% { box-shadow: 0 0 0 4px rgba(241,213,138,.18), 0 0 18px rgba(241,213,138,.35); } }
  .loading { text-align: center; color: #a89fc4; padding: 12px 0; animation: pulse 1.2s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .4; } }

  /* 질문과 두 선택지 */
  .q { text-align: center; color: #c9c3e0; font-size: 12px; margin: 0 0 8px; word-break: keep-all; }
  .vs { display: grid; grid-template-columns: 1fr auto 1fr; align-items: stretch; gap: 6px; }
  .vs span { align-self: center; font: 800 11px system-ui; color: #6f688a; }
  .opt { border: 1px solid #4a3f6e; border-radius: 12px; background: #241d3d; color: #ece6d6; padding: 14px 8px; min-height: 76px;
         font: 600 14px/1.35 system-ui; word-break: keep-all; cursor: pointer; transition: transform .12s, border-color .12s; }
  .opt:hover:not(:disabled) { transform: translateY(-2px); border-color: #f1d58a; }
  .opt:disabled { cursor: default; }
  .opt.mine { border-color: #f1d58a; background: #2e2548; color: #f1d58a; }
  .opt.dim { opacity: .35; }
  .note { text-align: center; color: #8d879c; font-size: 11px; margin: 10px 0 0; }
  .note.wait { animation: pulse 1.6s ease-in-out infinite; color: #a89fc4; }
  .manual { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 8px; color: #6f688a; font-size: 11px; }
  .manual button { border: 1px solid #2f2750; background: none; color: #a89fc4; border-radius: 999px; padding: 2px 10px;
                   font: 500 11px system-ui; cursor: pointer; max-width: 96px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .manual button:hover { border-color: #f1d58a; color: #f1d58a; }
  .hint { text-align: center; color: #6f688a; font-size: 10px; margin: 6px 0 0; word-break: break-all; }

  /* 결과 요약(패널 안) */
  .res { border-radius: 12px; padding: 10px 12px; background: #241d3d; border: 1px solid #6d5a2c; }
  .res.miss { border-color: #7a2e3a; }
  .res b { display: block; text-align: center; font: 800 18px system-ui; letter-spacing: .08em; color: #f1d58a; margin-bottom: 6px; }
  .res.miss b { color: #ff9e9e; }
  .res dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; margin: 0; font-size: 12px; }
  .res dt { color: #8d879c; } .res dd { margin: 0; color: #ece6d6; word-break: keep-all; }

  /* 공개 연출: 화면 가운데에서 상대의 선택이 뒤집힌다 */
  .overlay { position: fixed; inset: 0; z-index: 2147483647; background: rgba(8, 6, 16, .82);
             display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 20px; }
  .overlay .oq { color: #c9c3e0; font-size: 14px; text-align: center; max-width: 360px; word-break: keep-all; min-height: 20px; }
  .pair { display: flex; gap: 14px; }
  .tile { width: 150px; }
  .tile label { display: block; text-align: center; color: #a89fc4; font-size: 12px; margin-bottom: 6px; letter-spacing: .08em; }
  .flip { height: 130px; perspective: 800px; }
  .flip .inner { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; }
  .tile.partner .inner { animation: turn .7s .9s cubic-bezier(.3,.7,.3,1) both; }
  .flip .face { position: absolute; inset: 0; backface-visibility: hidden; border-radius: 14px; display: flex; align-items: center;
                justify-content: center; text-align: center; padding: 12px; font: 700 16px/1.35 system-ui; word-break: keep-all;
                background: #2e2548; border: 1.5px solid #f1d58a; color: #f1d58a; }
  .flip .face.back { background: #1b1630; border-color: #4a3f6e; color: #6f688a; font-size: 34px; }
  .flip .face.front { transform: rotateY(180deg); }
  .tile.me .face.front { transform: none; }
  .overlay.miss .tile.partner .face.front { border-color: #ff9e9e; color: #ff9e9e; }
  @keyframes turn { from { transform: rotateY(0); } to { transform: rotateY(180deg); } }
  .verdict { text-align: center; opacity: 0; animation: stamp .35s 1.7s cubic-bezier(.2,1.6,.4,1) forwards; }
  .verdict b { display: block; font: 900 40px/1.1 system-ui; letter-spacing: .12em; color: #f1d58a; }
  .overlay.miss .verdict b { color: #ff9e9e; }
  .verdict span { color: #c9c3e0; font-size: 13px; }
  @keyframes stamp { from { opacity: 0; transform: scale(1.8); } to { opacity: 1; transform: scale(1); } }
  .why { color: #a89fc4; font-size: 12px; text-align: center; max-width: 340px; word-break: keep-all; opacity: 0; animation: fade .4s 2.1s forwards; min-height: 18px; }
  .overlay button { opacity: 0; animation: fade .4s 2.1s forwards; background: #f1d58a; color: #1b1630; border: 0;
                    border-radius: 999px; padding: 8px 26px; font: 700 14px system-ui; cursor: pointer; }
  .overlay .carry { color: #6f688a; font-size: 11px; opacity: 0; animation: fade .4s 2.3s forwards; }
  @keyframes fade { to { opacity: 1; } }
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

// anchor: 패널을 붙일 기준 요소(입력창 영역)를 돌려주는 함수.
function createPanel({ onStart, onChoose, onPartner, anchor }) {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${PANEL_CSS}</style><div class="wrap"><div class="box">
    <div class="head"><span><b>◎ ${esc(t("title"))}</b><span class="mini-streak"></span></span>
      <span class="tools"><a class="gear" title="${esc(t("settings"))}">⚙</a><span class="toggle">${esc(t("close"))}</span></span></div>
    <div class="body"></div></div></div>`;
  document.body.appendChild(host);

  const wrap = root.querySelector(".wrap"), box = root.querySelector(".box"), body = root.querySelector(".body");

  // 입력창 영역 바로 위, 가로로는 그 가운데에 붙인다. 입력창 높이가 바뀌어도 따라가도록 주기적으로 다시 잰다.
  function place() {
    const el = anchor && anchor();
    if (!el) return;
    const r = el.getBoundingClientRect();
    wrap.style.left = `${r.left + r.width / 2}px`;
    wrap.style.bottom = `${window.innerHeight - r.top + 8}px`;
  }
  setInterval(place, 400);
  window.addEventListener("resize", place);
  root.querySelector(".gear").onclick = (e) => {
    e.stopPropagation();
    chrome.runtime.sendMessage({ type: "sync-options" });   // 채팅 iframe은 새 창을 못 열어서 서비스 워커에 부탁한다
  };
  let userOpen = false, last = null;            // 사용자가 직접 펼쳤는지. 판이 진행 중이면 이 값과 상관없이 펼친다
  root.querySelector(".head").onclick = () => {
    userOpen = wrap.classList.contains("mini");
    if (last) render(last.state, last.ui);
  };
  body.addEventListener("click", (e) => {
    if (e.target.closest(".go")) onStart();
    const opt = e.target.closest(".opt[data-side]");
    if (opt && !opt.disabled) onChoose(opt.dataset.side);
    const man = e.target.closest(".manual button");
    if (man) onPartner(man.dataset.side);
  });

  const who = (r) => r.character || t("partner");

  function gaugeHTML(state) {
    const s = state.sync;
    const dots = [...state.history].reverse().map((h) => `<i class="${h.match ? "" : "miss"}"></i>`).join("");
    return `<div class="gauge"><div class="num">${s.streak}<small>${esc(t("streak"))}</small></div>
      <div class="side"><div class="dots">${dots}</div><div class="rate">${esc(t("rate", s))}</div></div></div>`;
  }

  // 두 선택지. 고른 뒤에는 내 쪽을 밝히고 다른 쪽을 흐리게 한다.
  function vsHTML(r, locked) {
    const opt = (side) => `<button class="opt ${r.mine === side ? "mine" : locked ? "dim" : ""}" data-side="${side}" ${locked ? "disabled" : ""}>${esc(r[side])}</button>`;
    return `<p class="q">${esc(r.question || t("defaultQuestion"))}</p><div class="vs">${opt("a")}<span>${esc(t("vs"))}</span>${opt("b")}</div>`;
  }

  function stageHTML(state, ui) {
    const r = state.round;
    if (ui.loading) return `<div class="loading">${esc(t("loading"))}</div>`;
    if (!r) {
      const ready = canStart(state);
      return `<button class="go ${ready ? "ready" : ""}" ${ready ? "" : "disabled"}>${esc(t("start"))}<small>${esc(ready ? t("ready") : t("wait", { n: untilCharge(state) }))}</small></button>`;
    }
    if (r.phase === "ask") return vsHTML(r, false) + (ui.note ? `<p class="note">${esc(ui.note)}</p>` : "");
    if (r.phase === "await") return vsHTML(r, true) + `<p class="note">${esc(t("sendToAsk"))}</p>`;
    if (r.phase === "listen") {
      if (!ui.manual) return vsHTML(r, true) + `<p class="note wait">${esc(ui.reading ? t("reading") : t("listening", { who: who(r) }))}</p>`;
      return vsHTML(r, true) + `<p class="note">${esc(t("manual", { who: who(r) }))}</p>
        <div class="manual"><button data-side="a">${esc(r.a)}</button><button data-side="b">${esc(r.b)}</button></div>
        ${ui.hint ? `<p class="hint">${esc(ui.hint)}</p>` : ""}`;
    }
    return `<div class="res ${r.match ? "" : "miss"}"><b>${esc(t(r.match ? "match" : "miss"))}</b>
      <dl><dt>${esc(t("me"))}</dt><dd>${esc(r[r.mine])}</dd><dt>${esc(who(r))}</dt><dd>${esc(r[r.pick])}</dd></dl></div>
      <p class="note">${esc(t("carry"))}</p>`;
  }

  function render(state, ui = {}) {
    last = { state, ui };
    const active = !!state.round || !!ui.loading, ready = canStart(state);
    wrap.classList.toggle("mini", !(active || userOpen));
    wrap.classList.toggle("ready", ready);
    root.querySelector(".mini-streak").textContent = ready ? t("ready") : t("wait", { n: untilCharge(state) });
    body.innerHTML = gaugeHTML(state) + stageHTML(state, ui);
    place();
  }

  // 결과 공개: 내 선택은 보이는 채로, 상대의 선택이 '?'에서 뒤집히고, 판정이 찍힌다.
  function reveal(r) {
    const ov = document.createElement("div");
    ov.className = "overlay" + (r.match ? "" : " miss");
    ov.innerHTML = `
      <div class="oq">${esc(r.question || t("defaultQuestion"))}</div>
      <div class="pair">
        <div class="tile me"><label>${esc(t("me"))}</label><div class="flip"><div class="inner">
          <div class="face front">${esc(r[r.mine])}</div></div></div></div>
        <div class="tile partner"><label>${esc(who(r))}</label><div class="flip"><div class="inner">
          <div class="face back">${esc(t("hidden"))}</div><div class="face front">${esc(r[r.pick])}</div></div></div></div>
      </div>
      <div class="verdict"><b>${esc(t(r.match ? "match" : "miss"))}</b><span>${esc(t(r.match ? "matchSub" : "missSub"))}</span></div>
      <div class="why">${esc(r.note)}</div>
      <button>${esc(t("ok"))}</button>
      <div class="carry">${esc(t("carry"))}</div>`;
    ov.querySelector("button").onclick = () => ov.remove();
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    root.appendChild(ov);
  }

  return { render, reveal };
}
