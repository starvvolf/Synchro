// 화면 오른쪽 아래의 카드 패널과 뽑기 연출. Shadow DOM 안에 그려서 제타 화면의 스타일과 섞이지 않게 한다.

const PANEL_CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  .wrap { position: fixed; right: 12px; bottom: 96px; z-index: 2147483646; width: 300px;
          font: 13px/1.5 system-ui, sans-serif; color: #ece6d6; }
  .box { background: linear-gradient(#1b1630, #120f20); border: 1px solid #6d5a2c; border-radius: 12px;
         box-shadow: 0 8px 28px rgba(0,0,0,.5); overflow: hidden; }
  .head { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px;
          background: #241d3d; cursor: pointer; border-bottom: 1px solid #3b3160; }
  .head b { font-family: "Noto Serif KR", "Batang", serif; letter-spacing: .04em; color: #f1d58a; }
  .toggle { color: #a89fc4; font-size: 12px; }
  .gear { color: #a89fc4; margin-right: 6px; cursor: pointer; }
  .body { padding: 10px 12px; max-height: 62vh; overflow-y: auto; }
  .mini .body { display: none; }

  .table { display: flex; gap: 8px; align-items: flex-end; }
  .deck { position: relative; width: 64px; height: 109px; flex: none; cursor: pointer; border: 0; padding: 0; background: none; }
  .deck .back { position: absolute; inset: 0; }
  .deck .back:nth-child(1) { transform: translate(4px, -4px); filter: brightness(.6); }
  .deck .back:nth-child(2) { transform: translate(2px, -2px); filter: brightness(.8); }
  .deck:hover:not(:disabled) .back:nth-child(3) { transform: translateY(-4px); transition: transform .15s; }
  .deck:disabled { cursor: default; filter: grayscale(.7) brightness(.7); }
  .deck-label { position: absolute; bottom: -8px; left: 50%; transform: translateX(-50%); z-index: 2; white-space: nowrap;
                background: #f1d58a; color: #1b1630; border-radius: 8px; padding: 0 8px; font: 700 11px/16px system-ui; }
  .badge { position: absolute; right: -6px; top: -10px; z-index: 2; min-width: 22px; height: 22px; border-radius: 11px;
           background: #f1d58a; color: #1b1630; font: 700 12px/22px system-ui; text-align: center; padding: 0 6px; }
  .slots { display: flex; gap: 6px; flex: 1; }
  .slot { width: 64px; height: 109px; border: 1px dashed #4a3f6e; border-radius: 6px; position: relative; flex: none; }
  .slot[data-i] { cursor: zoom-in; border: 0; }
  .slot .card { transform: scale(.32); transform-origin: top left; position: absolute; left: 0; top: 0; }
  .left { position: absolute; bottom: -8px; left: 50%; transform: translateX(-50%); z-index: 2; white-space: nowrap;
          background: #1b1630; border: 1px solid #6d5a2c; border-radius: 8px; padding: 0 6px; font-size: 11px; color: #f1d58a; }
  .left.rev { color: #ff9e9e; border-color: #7a2e3a; }
  .hint { margin-top: 14px; color: #a89fc4; font-size: 12px; }
  .odds { margin-top: 4px; display: flex; gap: 10px; font-size: 12px; color: #c9c3e0; }
  .odds b { color: #ff9e9e; } .odds .up { color: #f1d58a; }
  .log { margin-top: 8px; border-top: 1px solid #2f2750; padding-top: 6px; }
  .log p { margin: 3px 0; color: #c9c3e0; font-size: 12px; }
  .log p.boon { color: #f1d58a; } .log p.curse { color: #ff9e9e; } .log p.expire, .log p.charge { color: #8d879c; }

  /* 카드 한 장 (200 x 340): 크림색 종이 + 얇은 이중 선 + 판화풍 선 그림. 역방향(저주)은 붉은 선, 그림이 뒤집힘 */
  .card { width: 200px; height: 340px; border-radius: 10px; padding: 9px; position: relative; background: #efe6d2;
          box-shadow: 0 10px 30px rgba(0,0,0,.6); color: #5b4520; --line: #9a7b3c; font-family: "Gowun Batang", "Batang", "Noto Serif KR", serif; }
  .card.rare, .card.legendary { --line: #b8913a; }
  .card.rev { color: #8c2f2f; --line: #8c2f2f; }
  .face { height: 100%; border: 1.5px solid var(--line); outline: 1px solid var(--line); outline-offset: -6px; border-radius: 5px;
          display: flex; flex-direction: column; align-items: center; padding: 16px 12px 12px; }
  .num { font: 700 15px Georgia, "Times New Roman", serif; font-variant-numeric: lining-nums; letter-spacing: .25em; }
  .card.legendary .num::before, .card.legendary .num::after { content: "✦"; font-size: 10px; margin: 0 6px; vertical-align: 2px; }
  .art { flex: 1; width: 100%; margin: 4px 0; }
  .art svg { width: 100%; height: 100%; display: block; }
  .name { font-size: 18px; font-weight: 700; color: #2b2112; }
  .card.rev .name { color: #8c2f2f; }
  .desc { font: 12px/1.45 "Gowun Batang", "Batang", serif; color: #5b4a2e; text-align: center; margin-top: 6px; min-height: 35px; word-break: keep-all; }
  .tag { position: absolute; top: -9px; left: 50%; transform: translateX(-50%); white-space: nowrap; z-index: 2;
         font: 700 10px/1 system-ui; letter-spacing: .12em; background: #2b2112; color: #efe6d2; padding: 4px 10px; border-radius: 9px; }
  .card.rev .tag { background: #8c2f2f; }

  /* 카드 뒷면 */
  .back { width: 100%; height: 100%; border-radius: 6px; border: 3px solid #efe6d2;
          background: #23263a; overflow: hidden; }
  .back svg { width: 100%; height: 100%; display: block; }

  /* 뽑기 연출: 뒷면에서 앞면으로 뒤집힌다 */
  .overlay { position: fixed; inset: 0; z-index: 2147483647; background: rgba(8, 6, 16, .78);
             display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; }
  .flip { width: 200px; height: 340px; perspective: 900px; margin-bottom: 22px; }
  .overlay.still .inner { animation: none; transform: rotateY(180deg) scale(1.15); }
  .overlay.still .verdict, .overlay.still button { animation: none; opacity: 1; }
  .flip .inner { position: relative; width: 100%; height: 100%; transform-style: preserve-3d;
                 animation: flip .9s .35s cubic-bezier(.3,.7,.3,1) both; }
  .flip .side { position: absolute; inset: 0; backface-visibility: hidden; }
  .flip .side.front { transform: rotateY(180deg); }
  .flip .side.back-side .back { border-radius: 10px; border-width: 9px; }
  @keyframes flip { from { transform: rotateY(0) scale(.8); } to { transform: rotateY(180deg) scale(1.15); } }
  .verdict { text-align: center; opacity: 0; animation: fade .4s 1.2s forwards; max-width: 300px; }
  .verdict b { display: block; font: 700 18px "Noto Serif KR", "Batang", serif; color: #f1d58a; }
  .verdict.rev b { color: #ff9e9e; }
  .verdict span { color: #c9c3e0; font-size: 13px; }
  .overlay button { opacity: 0; animation: fade .4s 1.4s forwards; background: #f1d58a; color: #1b1630; border: 0;
                    border-radius: 8px; padding: 8px 22px; font: 700 14px system-ui; cursor: pointer; }
  @keyframes fade { to { opacity: 1; } }
`;

// 카드 뒷면: 남색 바탕에 금선 문양(고전 타로 뒷면 느낌)
const BACK_SVG = `<svg viewBox="0 0 100 170" preserveAspectRatio="none" fill="none" stroke="#c9a85a" stroke-width=".8">
  <rect x="6" y="6" width="88" height="158" rx="3"/><rect x="10" y="10" width="80" height="150" rx="2" stroke-dasharray="1 2"/>
  <circle cx="50" cy="85" r="26"/><circle cx="50" cy="85" r="18"/>
  <path d="M50 59 L54 81 L76 85 L54 89 L50 111 L46 89 L24 85 L46 81 Z" fill="#c9a85a" stroke="none"/>
  <path d="M50 20 v14 M50 136 v14 M43 27 h14 M43 143 h14"/></svg>`;

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

function cardHTML(card, reversed, left) {
  return `<div class="card ${card.rarity} ${reversed ? "rev" : ""}">
    <span class="tag">${reversed ? "저주" : "후원"} · ${left}턴</span>
    <div class="face">
      <div class="num">${card.num}</div>
      <div class="art">${artSVG(card.id, reversed)}</div>
      <div class="name">${esc(card.name)}</div>
      <div class="desc">${esc(reversed ? card.reversed : card.upright)}</div>
    </div></div>`;
}

function createPanel({ onDraw }) {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${PANEL_CSS}</style><div class="wrap"><div class="box">
    <div class="head"><b>✦ 운명의 카드</b><span><a class="gear" title="설정">⚙</a> <span class="toggle">접기</span></span></div>
    <div class="body"></div></div></div>`;
  document.body.appendChild(host);

  const box = root.querySelector(".box");
  root.querySelector(".gear").onclick = (e) => {
    e.stopPropagation();
    window.open(chrome.runtime.getURL("options.html"), "_blank");
  };
  root.querySelector(".head").onclick = () => {
    box.classList.toggle("mini");
    root.querySelector(".toggle").textContent = box.classList.contains("mini") ? "펼치기" : "접기";
  };
  root.querySelector(".body").addEventListener("click", (e) => {
    if (e.target.closest("button.deck")) onDraw();
    const slot = e.target.closest(".slot[data-i]");
    if (slot) showActive(lastState.active[Number(slot.dataset.i)]);
  });

  let lastState = null;

  function render(state) {
    lastState = state;
    // 빈 자리는 그리지 않는다(빈 칸이 뭔지 헷갈린다는 피드백). 걸린 카드만 보인다.
    const slots = state.active.map((a, i) => {
      return `<div class="slot" data-i="${i}" title="크게 보기">${cardHTML(cardOf(a.id), a.reversed, a.left)}<span class="left ${a.reversed ? "rev" : ""}">${a.left}턴 남음</span></div>`;
    }).join("");
    const untilCharge = RULES.TURNS_PER_CHARGE - (state.turn % RULES.TURNS_PER_CHARGE);
    const hint = canDraw(state) ? "덱을 눌러 운명의 카드를 뽑으세요. 정방향은 후원, 역방향은 저주입니다."
      : state.active.length >= RULES.MAX_ACTIVE ? "카드 자리가 가득 찼습니다. 효과가 끝나면 다시 뽑을 수 있습니다."
      : `메시지를 ${untilCharge}번 더 보내면 뽑기가 충전됩니다.`;
    const p = Math.round(nerfChance(state) * 100);
    const deck = RULES.DECK_ON ? `<span>덱 <span class="up">후원 ${state.deck.buff}</span> · <b>저주 ${state.deck.nerf}</b></span>` : "";
    const odds = `<div class="odds">${deck}<span>다음 뽑기 저주 확률 <b>${p}%</b></span></div>`;
    const log = state.log.slice(0, 6).map((e) => `<p class="${e.type}">${esc(e.text)}</p>`).join("");
    root.querySelector(".body").innerHTML = `
      <div class="table">
        <button class="deck" ${canDraw(state) ? "" : "disabled"} title="카드 뽑기">
          <div class="back">${BACK_SVG}</div><div class="back">${BACK_SVG}</div><div class="back">${BACK_SVG}</div>
          <span class="badge">${state.charges}</span><span class="deck-label">뽑기</span></button>
        <div class="slots">${slots}</div>
      </div>
      <div class="hint">${hint}</div>
      ${odds}
      ${log ? `<div class="log">${log}</div>` : ""}`;
  }

  // 카드를 화면 가운데에 크게 띄운다. 막 뽑은 카드는 뒷면에서 앞면으로 뒤집히고(still=false), 걸려 있는 카드는 그대로 보여 준다.
  function overlay({ card, reversed, left, still }) {
    const ov = document.createElement("div");
    ov.className = "overlay" + (still ? " still" : "");
    const who = `성좌 '${esc(card.patron)}'가 당신을 ${reversed ? "저주합니다" : "후원합니다"}`;
    const note = still ? `남은 ${left}번의 메시지에 이 효과가 함께 전달됩니다.` : `앞으로 ${left}번의 메시지에 이 효과가 함께 전달됩니다.`;
    ov.innerHTML = `
      <div class="flip"><div class="inner">
        <div class="side back-side"><div class="back">${BACK_SVG}</div></div>
        <div class="side front">${cardHTML(card, reversed, left)}</div>
      </div></div>
      <div class="verdict ${reversed ? "rev" : ""}"><b>${who}</b><span>${note}</span></div>
      <button>${still ? "닫기" : "받아들인다"}</button>`;
    ov.querySelector("button").onclick = () => ov.remove();
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
    root.appendChild(ov);
  }

  const reveal = ({ card, reversed }) => overlay({ card, reversed, left: card.turns, still: false });
  const showActive = (a) => a && overlay({ card: cardOf(a.id), reversed: a.reversed, left: a.left, still: true });

  return { render, reveal };
}
