// 보낸 메시지에 남은 규칙 줄 '[OOC: 싱크로 …]'을 가리고 그 자리에 작은 칩을 보여 준다. 이야기 줄은 그대로 둔다.
// 익스텐션은 모델에게 전할 말을 내 메시지에 실어 보낼 수밖에 없다. 보내는 건 못 숨겨도 보이는 건 숨길 수 있다.
//
// 제타 화면은 제타의 코드(React)가 관리하므로 요소를 넣거나 빼지 않는다. 속성 하나만 달고 CSS로 가린다.
// 규칙 줄은 한 문단으로 쓰므로(engine.js) 그 문단 요소 하나만 찾으면 된다.

const VEIL_CSS = `
  [data-sync-veil] { font-size: 0 !important; line-height: 0 !important; color: transparent !important; margin-top: 6px !important; }
  [data-sync-veil] * { display: none !important; }
  [data-sync-veil]::before { content: "◎ " attr(data-sync-veil); display: inline-block; font: 600 11px/1.6 system-ui, sans-serif;
    letter-spacing: .02em; color: #f1d58a; background: rgba(18, 15, 32, .55); border: 1px solid rgba(241, 213, 138, .5);
    border-radius: 999px; padding: 1px 10px; }
`;

function installVeil() {
  const style = document.createElement("style");
  style.textContent = VEIL_CSS;
  document.head.appendChild(style);
}

// 규칙 줄만 담은 요소를 찾는다. 제타가 "@:"와 별표를 어떻게 그리는지에 기대지 않도록, 앞의 기호는 건너뛰고 본다.
// 가장 안쪽 요소에서 시작해, 글이 여전히 규칙 줄뿐인 동안 바깥 요소로 올라간다(빈 줄이 남지 않게).
// 내 글과 규칙 줄이 한 요소에 섞여 있으면 건드리지 않는다(null).
const onlyEffect = (el) => /^[@:*\s]*\[OOC: 싱크로/.test(el.textContent);

function findEffectBlock(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.data.includes(EFFECT_MARK)) continue;
    let el = n.parentElement;
    if (el === root || !onlyEffect(el)) return null;
    while (el.parentElement !== root && onlyEffect(el.parentElement)) el = el.parentElement;
    return el;
  }
  return null;
}

function veilMessages(messages) {
  for (const m of messages) {
    if (!m.raw.includes(EFFECT_MARK)) continue;
    const block = findEffectBlock(m.el);
    if (!block || block.dataset.syncVeil) continue;
    const text = block.textContent;
    block.dataset.syncVeil = text.includes("결과: 일치") ? t("chipMatch") : text.includes("결과: 불일치") ? t("chipMiss") : t("chipAsk");
  }
}
