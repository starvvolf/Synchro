// 화면에 보이는 문구를 한곳에 모은 표. 다른 언어로 옮길 때는 이 파일만 바꾼다.
// {이름} 자리는 t()가 채운다.
const STR = {
  title: "싱크로",
  open: "펼치기",
  close: "접기",
  settings: "설정",

  // 게이지
  streak: "연속",
  rate: "일치 {hit}/{total}",

  // 시작 버튼
  start: "싱크로",
  ready: "지금",
  wait: "{n}턴 뒤",
  loading: "질문을 고르는 중",
  llmFailed: "LLM 연결 실패 · 기본 질문으로",

  // 질문
  vs: "VS",
  defaultQuestion: "둘 중 하나만",
  me: "나",
  partner: "상대",
  hidden: "?",

  // 기다림
  sendToAsk: "메시지를 보내면 질문이 함께 갑니다",
  listening: "{who}의 답을 기다리는 중",
  reading: "답을 읽는 중",
  hintFailed: "판정 호출 실패 · {why}",
  hintNoReply: "화면에서 답을 찾지 못함",
  hintLLMOff: "LLM 꺼짐(키 없음) · 문구로 찾지 못함",
  hintReplySize: "읽은 답 {n}자",
  hintCounts: "메시지 {all} · 내 것 {mine} · 기준 {base}",
  manual: "답을 읽지 못했어요. {who}가 고른 쪽은?",

  // 결과
  match: "통했다",
  miss: "어긋났다",
  matchSub: "싱크로 +1",
  missSub: "연속이 끊겼습니다",
  carry: "다음 메시지에 실립니다",
  ok: "확인",

  // 말풍선에서 지시문을 가린 자리에 보이는 칩
  chipAsk: "싱크로 · 질문",
  chipMatch: "싱크로 · 통했다",
  chipMiss: "싱크로 · 어긋났다",

  // 설정 화면
  optTitle: "싱크로 설정",
  optLLM: "LLM 사용",
  optLLMInfo: "켜면 LLM이 두 가지를 합니다. 지금 장면에 맞는 질문을 만들고, 상대의 답을 읽어 어느 쪽을 골랐는지 판정합니다. 고르는 것은 언제나 제타의 인물입니다. 화면에 보이는 최근 대화 일부가 OpenAI로 전송됩니다. 끄거나 키가 없으면 미리 써 둔 질문을 쓰고, 답은 문구로 찾습니다.",
  optKey: "OpenAI API 키",
  optKeyInfo: "이 브라우저에만 저장됩니다.",
  optModel: "질문 모델",
  optJudgeModel: "판정기",
  optJudgeDecisions: "Decisions API (gpt-6-luna)",
  optTurns: "메시지 몇 개마다 충전",
  optSave: "저장",
  optSaved: "저장했습니다",
  optReset: "기본값으로",
  optResetDone: "기본값으로 되돌렸습니다",
  optTest: "연결 확인",
  optTesting: "확인하는 중",
  optTestOk: "질문 OK — 「{a}」 vs 「{b}」",
  optJudge: "판정 {pick} (정답 b) · {via}",
  optTestFail: "실패 — {why}",
};

const t = (key, vars = {}) => STR[key].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");

if (typeof module !== "undefined") module.exports = { STR, t };
