// 어댑터: 사이트마다 다른 '채팅 화면 읽기·입력창 쓰기'만 담당한다.
// 이건 개발용 시제품(아스텔 마도학원) 화면용. 구조를 알고 있어 데모가 보장된다.
const ASTEL_ADAPTER = {
  name: "astel",
  matches: () => !!document.querySelector("#log") && !!document.querySelector("#inputForm"),
  ready: async () => true,
  // 사용자 메시지 목록(오래된 것 → 최신). 이 화면은 가상화가 없어 순번을 키로 쓴다.
  userMessages: () => [...document.querySelectorAll("#log .msg.user")].map((el, i) => ({ key: String(i), text: el.innerText.trim() })),
  // 대화방 구분 키(카드 상태를 방마다 따로 저장)
  roomKey: () => new URLSearchParams(location.search).get("s") || "default",
  input: () => document.querySelector("#input"),
  sendButton: () => document.querySelector("#sendBtn"),
  chatContainer: () => document.querySelector("#log"),
};
