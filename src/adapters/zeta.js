// 어댑터: 제타 채팅 화면을 읽는 곳. 제타 화면이 바뀌면 이 파일만 고친다.
// 제타 채팅은 zeta-ai.io 페이지 안의 다른 출처 iframe(frame.pingpong.ai)에 있다. 이 스크립트는 그 iframe 안에서 돈다.
// 선택자는 2026-12-06 관찰값(zeta-page/zeta_chat_structure.md)이고 공식 API가 아니다.
const ZETA_ADAPTER = {
  name: "zeta",
  matches: () => location.hostname === "frame.pingpong.ai",
  roomId: null,

  // 입력창이 그려지고, 바깥 페이지(zeta-outer.js)가 방 ID를 보내 줄 때까지 기다린다.
  // 입력창과 메시지 목록이 없는 프레임이면 false → 패널을 띄우지 않는다(같은 주소의 iframe이 여러 개일 수 있다).
  async ready() {
    window.addEventListener("message", (e) => {
      if (/^https:\/\/([a-z0-9-]+\.)?zeta-ai\.io$/.test(e.origin) && e.data && e.data.type === "sync-room") {
        ZETA_ADAPTER.roomId = String(e.data.room);
      }
    });
    for (let i = 0; i < 100 && !(ZETA_ADAPTER.input() && ZETA_ADAPTER.roomId); i++) {
      await new Promise((r) => setTimeout(r, 200));
    }
    return !!(ZETA_ADAPTER.input() && ZETA_ADAPTER.chatContainer());
  },

  // 방 ID를 못 받으면 iframe 주소의 run 값으로 대신한다(방 ID와 같은지는 미확인).
  roomKey: () => ZETA_ADAPTER.roomId || new URLSearchParams(location.hash.slice(1)).get("run") || "unknown",

  // 화면에 그려진 메시지(오래된 것 → 최신). 목록이 가상화되어 있어 화면 밖 메시지는 없을 수 있다.
  // user: 내 말풍선인지. key: 제타가 붙인 메시지 키.
  // 키 이름(2026-12-06 실제 화면에서 확인): 지난 메시지는 "message-MESSAGE-…", 방금 온 답은 "local-reply-N".
  // 안내문("first-guide")과 구분선("player-character-divider")도 data-key가 있어서 이 둘로 시작하는 것만 고른다.
  messages: () => [...document.querySelectorAll('[data-key^="message-"], [data-key^="local-"]')]
    .map((el) => ({ el, key: el.dataset.key, idx: Number(el.dataset.index), user: !!el.querySelector(".bg-bubble-user"),
      text: el.innerText.trim(), raw: el.textContent }))   // raw: 화면에서 가린 글까지 포함(지시문이 들었는지 볼 때 쓴다)
    .sort((x, y) => x.idx - y.idx),

  input: () => document.querySelector('textarea[name="message"]'),
  sendButton: () => document.querySelector('button[data-testid="chat-send-button"]'),
  // 입력창을 감싼 영역. 패널을 이 바로 위에 붙인다.
  composer: () => document.querySelector('[data-testid="composer-input-box"]') || (ZETA_ADAPTER.input() && ZETA_ADAPTER.input().parentElement),
  chatContainer: () => document.querySelector('div[role="log"]'),
};
