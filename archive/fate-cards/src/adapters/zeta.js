// 어댑터: 제타 채팅 화면.
// 제타 채팅은 zeta-ai.io 페이지 안의 다른 출처 iframe(frame.pingpong.ai)에 있다. 이 스크립트는 그 iframe 안에서 돈다.
// 선택자는 2026-12-06 관찰값(zeta-page/zeta_chat_structure.md)이고 공식 API가 아니다. 제타 화면이 바뀌면 이 파일만 고친다.
const ZETA_ADAPTER = {
  name: "zeta",
  matches: () => location.hostname === "frame.pingpong.ai",
  roomId: null,

  // 입력창이 그려지고, 바깥 페이지(zeta-outer.js)가 방 ID를 보내 줄 때까지 기다린다.
  // 채팅 입력창과 메시지 목록이 없는 프레임이면 false → 패널을 띄우지 않는다
  // (같은 주소의 iframe이 여러 개일 때 프레임마다 패널이 생기던 문제).
  async ready() {
    window.addEventListener("message", (e) => {
      if (/^https:\/\/([a-z0-9-]+\.)?zeta-ai\.io$/.test(e.origin) && e.data && e.data.type === "fate-room") {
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

  // 사용자 메시지: data-key 래퍼 중 사용자 말풍선을 가진 것. 키는 제타가 붙인 메시지 키.
  userMessages: () => [...document.querySelectorAll('[data-key^="message-"]')]
    .filter((el) => el.querySelector(".bg-bubble-user"))
    .map((el) => ({ key: el.dataset.key, text: el.innerText.trim() })),

  input: () => document.querySelector('textarea[name="message"]'),
  sendButton: () => document.querySelector('button[data-testid="chat-send-button"]'),
  chatContainer: () => document.querySelector('div[role="log"]'),
};
