// 바깥 페이지(zeta-ai.io)에서 도는 작은 스크립트.
// 방 ID는 바깥 주소(/rooms/{id})에만 있으므로, 채팅 iframe에 알려 준다. 방을 옮기거나 iframe이 새로 떠도 따라가도록 1초마다 보낸다.
setInterval(() => {
  const m = location.pathname.match(/\/rooms\/([^/?#]+)/);
  const frame = document.querySelector('iframe[title="scene"]');
  if (m && frame && frame.contentWindow) {
    frame.contentWindow.postMessage({ type: "fate-room", room: m[1] }, "https://frame.pingpong.ai");
  }
}, 1000);
