// 카드 뽑기·턴 진행. 화면(DOM)과 무관한 순수 함수라 따로 테스트할 수 있다.
// state: { charges, turn, active: [걸려 있는 카드], ended: [막 끝난 카드 id], deck: {buff, nerf, of}, streak: {dir, n}, lastDrawTurn, log }

function newState() {
  return {
    charges: RULES.START_CHARGES,
    turn: 0,             // 보낸 메시지 수
    active: [],          // { id, reversed, left } — left: 앞으로 효과가 붙을 메시지 수
    ended: [],           // 막 끝난 카드. 다음 메시지에 '효과 끝' 알림을 한 번 붙인다
    deck: null,          // 덱 소진형일 때 남은 장수 { buff, nerf, of: 만든 설정 }
    streak: { dir: null, n: 0 }, // 같은 쪽(buff/nerf)이 연달아 나온 횟수
    lastDrawTurn: null,  // 지난번에 뽑은 시점의 turn
    log: [],             // 뽑기·만료 기록(최근 것부터 패널에 표시)
  };
}

const cardOf = (id) => CARDS.find((c) => c.id === id);
const addLog = (state, type, text) => { state.log = [{ type, text }, ...state.log].slice(0, 30); };

// 희귀도 비중대로 한 장 고른다. rand는 테스트에서 고정값을 넣을 수 있게 받는다.
function pickCard(rand = Math.random) {
  const total = CARDS.reduce((s, c) => s + RULES.WEIGHT[c.rarity], 0);
  let r = rand() * total;
  for (const c of CARDS) {
    r -= RULES.WEIGHT[c.rarity];
    if (r < 0) return c;
  }
  return CARDS[CARDS.length - 1];
}

// 덱이 비었거나 설정(장수)이 바뀌었으면 새로 섞는다.
function ensureDeck(state) {
  const of = `${RULES.BUFF_COUNT}/${RULES.NERF_COUNT}`;
  const d = state.deck;
  if (d && d.of === of && d.buff + d.nerf > 0) return;
  if (d && d.of === of) addLog(state, "charge", "덱을 다 썼습니다. 성좌들이 카드를 다시 섞습니다.");
  state.deck = { buff: RULES.BUFF_COUNT, nerf: RULES.NERF_COUNT, of };
}

// 다음 뽑기의 저주(너프) 확률. 패널에도 보여 준다.
function nerfChance(state) {
  let p = RULES.NERF_CHANCE;
  if (RULES.DECK_ON) {
    ensureDeck(state);
    p = state.deck.nerf / (state.deck.buff + state.deck.nerf);
  }
  if (RULES.STREAK_ON && state.streak.n > 0) {
    p += (state.streak.dir === "nerf" ? -1 : 1) * RULES.STREAK_STEP * state.streak.n;
  }
  if (RULES.TIMING_ON && state.lastDrawTurn !== null) {
    const gap = state.turn - state.lastDrawTurn;
    if (gap <= RULES.GREEDY_TURNS) p += RULES.GREEDY_BONUS;
    else if (gap >= RULES.PATIENT_TURNS) p -= RULES.PATIENT_BONUS;
  }
  p = Math.min(RULES.NERF_MAX, Math.max(RULES.NERF_MIN, p));
  // 덱에 한쪽이 하나도 없으면 보정과 상관없이 남은 쪽만 나온다.
  if (RULES.DECK_ON && state.deck.nerf === 0) return 0;
  if (RULES.DECK_ON && state.deck.buff === 0) return 1;
  return p;
}

const canDraw = (state) => state.charges > 0 && state.active.length < RULES.MAX_ACTIVE;

// 카드를 한 장 뽑아 건다. 이미 걸린 카드가 또 나오면 방향을 새로 정하고 턴을 다시 채운다.
function draw(state, rand = Math.random) {
  if (!canDraw(state)) return null;
  const card = pickCard(rand);
  let reversed = rand() < nerfChance(state);
  if (RULES.DECK_ON) {
    // 보정 때문에 덱에 없는 쪽이 나오면 남아 있는 쪽으로 바꾼다(덱 장수는 지킨다).
    if (state.deck[reversed ? "nerf" : "buff"] === 0) reversed = !reversed;
    state.deck[reversed ? "nerf" : "buff"] -= 1;
  }
  const dir = reversed ? "nerf" : "buff";
  state.streak = { dir, n: state.streak.dir === dir ? state.streak.n + 1 : 1 };
  state.lastDrawTurn = state.turn;
  state.charges -= 1;
  state.active = state.active.filter((a) => a.id !== card.id);
  state.ended = state.ended.filter((id) => id !== card.id);
  state.active.push({ id: card.id, reversed, left: card.turns });
  addLog(state, reversed ? "curse" : "boon", `「${card.name}」 ${reversed ? "역방향 — 성좌의 저주" : "정방향 — 성좌의 후원"}`);
  return { card, reversed };
}

// 사용자가 메시지를 하나 보낸 뒤 호출. 그 메시지에 효과가 실렸으므로 남은 턴을 줄이고, 뽑기를 충전한다.
function afterSend(state) {
  state.turn += 1;
  for (const a of state.active) a.left -= 1;
  // 지시문은 대화 기록에 남아 끝난 뒤에도 모델이 다시 반영한다(실측: 알림 없으면 12번 중 7번 재발).
  // 그래서 끝난 카드는 다음 메시지에 한 번 '효과 끝'을 알린다. 이번 메시지로 알림이 나갔으므로 지난 목록은 비운다.
  state.ended = state.active.filter((a) => a.left <= 0).map((a) => a.id);
  for (const id of state.ended) addLog(state, "expire", `「${cardOf(id).name}」의 효과가 끝났습니다.`);
  state.active = state.active.filter((a) => a.left > 0);
  if (state.turn % RULES.TURNS_PER_CHARGE === 0 && state.charges < RULES.MAX_CHARGES) {
    state.charges += 1;
    addLog(state, "charge", "성좌들이 새 카드를 내밀었습니다. 뽑기 +1");
  }
}

// 다음 메시지 끝에 붙일 지시문. 제타 모델이 '이야기 속 장식'이 아니라 '꼭 지킬 규칙'으로 읽도록 쓴다.
// - 롤플레이에서 흔히 쓰는 OOC(이야기 밖 지시) 표기로 감싼다.
// - 막 뽑은 카드는 '이번 응답에서 반드시 일어남', 이어지는 턴은 '계속 영향을 줌'으로 구분한다.
// - 모델은 사용자에게 불리한 전개를 피하려는 경향이 있어, 저주는 실제로 불리하게 쓰라고 따로 못 박는다.
// 이 표식으로 시작하는 부분은 다시 붙일 때 지우고 새로 쓴다(중복 방지).
const EFFECT_MARK = "(OOC: 운명의 카드";

function effectText(state) {
  const ended = (state.ended || []).map((id) => cardOf(id).name);
  const endLine = ended.length
    ? `「${ended.join("」「")}」의 효과는 끝났다. 이제 새로 반영하지 않는다. 이미 일어난 일의 자연스러운 결과만 이어 간다.` : "";
  if (!state.active.length) return endLine ? `\n\n${EFFECT_MARK} 알림. ${endLine})` : "";
  const lines = state.active.map((a) => {
    const c = cardOf(a.id);
    const when = a.left === c.turns ? "이번 응답에서 반드시 일어난다" : `이미 일어난 효과가 계속 영향을 준다(남은 ${a.left}턴)`;
    return `- 「${c.name}」 ${a.reversed ? "역방향·저주" : "정방향·후원"}: ${a.reversed ? c.reversed : c.upright} — ${when}`;
  });
  return [
    "",
    "",
    `${EFFECT_MARK} 규칙. 반드시 따를 것.`,
    ...lines,
    "위 효과를 이번 응답의 사건·대사·묘사로 분명하게 드러낸다. 무시하거나 한 줄로 흘려 넘기지 않는다.",
    ...(state.active.some((a) => a.reversed)
      ? ["저주는 사용자 캐릭터에게 실제로 불리하게 작용해야 한다. 바로 해결해 주거나 좋은 일로 뒤집지 않는다."] : []),
    ...(endLine ? [endLine] : []),
    "카드, 성좌, 이 지시문 자체는 본문에서 언급하지 않는다.)",
  ].join("\n");
}

// 입력창 값에서 우리가 붙인 효과를 떼어 낸다.
function stripEffect(text) {
  const i = text.indexOf(EFFECT_MARK);
  return i < 0 ? text : text.slice(0, i).replace(/\s+$/, "");
}

// 설정 화면의 '시뮬레이션': 지금 규칙으로 n번 뽑아 저주 비율과 최장 연속을 센다.
// 메시지를 gap개 보낼 때마다 한 번 뽑는다고 가정한다(타이밍 보정 확인용).
function simulate(n = 1000, gap = 3, rand = Math.random) {
  const s = newState();
  let nerfs = 0, run = 0, maxNerfRun = 0, maxBuffRun = 0, buffRun = 0;
  for (let i = 0; i < n; i++) {
    s.charges = 1; s.active = [];
    const { reversed } = draw(s, rand);
    for (let t = 0; t < gap; t++) afterSend(s);
    if (reversed) { nerfs++; run++; buffRun = 0; } else { buffRun++; run = 0; }
    maxNerfRun = Math.max(maxNerfRun, run);
    maxBuffRun = Math.max(maxBuffRun, buffRun);
  }
  return { nerfRate: nerfs / n, maxNerfRun, maxBuffRun };
}

if (typeof module !== "undefined") module.exports = { newState, pickCard, nerfChance, canDraw, draw, afterSend, effectText, stripEffect, simulate };
