// 운명의 카드 덱. 기획을 바꾸고 싶으면 이 파일만 고치면 된다.
// 카드를 뽑으면 정방향(성좌의 후원 = 버프) 또는 역방향(성좌의 저주 = 너프)으로 나온다.
// upright / reversed 문장은 몇 턴 동안 사용자 메시지 끝에 붙어 제타 모델이 읽는다.
// 그래서 ']' 문자를 쓰지 않고, 이야기 속에서 일어날 일로 쓴다.
// 그림은 art.js에 같은 id로 있다. rarity는 뽑힐 확률과 테두리 색.

const CARDS = [
  { id: "fool", num: "0", name: "바보", patron: "벼랑 끝에서 웃는 자", rarity: "common", turns: 3,
    upright: "무모한 행동이 뜻밖의 행운으로 이어진다",
    reversed: "사소한 부주의 하나가 일을 꼬이게 만든다" },
  { id: "magician", num: "I", name: "마법사", patron: "네 원소를 쥔 손", rarity: "common", turns: 3,
    upright: "당신의 말과 기술이 평소보다 훨씬 잘 통한다",
    reversed: "준비한 수가 엉뚱한 방향으로 빗나간다" },
  { id: "priestess", num: "II", name: "여사제", patron: "베일 너머를 읽는 자", rarity: "common", turns: 2,
    upright: "상대의 속마음이나 숨겨진 단서 하나가 드러난다",
    reversed: "상대가 무언가를 숨기며 대답을 피한다" },
  { id: "lovers", num: "VI", name: "연인", patron: "붉은 실을 엮는 자", rarity: "common", turns: 3,
    upright: "상대가 당신에게 호감을 느끼고 마음을 조금 연다",
    reversed: "사소한 오해로 상대와 마음이 어긋난다" },
  { id: "chariot", num: "VII", name: "전차", patron: "멈추지 않는 바퀴", rarity: "common", turns: 2,
    upright: "밀어붙이는 행동이 막힘없이 성공한다",
    reversed: "계획이 예상 못 한 장애물에 부딪혀 멈춘다" },
  { id: "strength", num: "VIII", name: "힘", patron: "사자를 길들인 자", rarity: "common", turns: 3,
    upright: "위기 속에서도 몸과 마음이 단단하게 버틴다",
    reversed: "피로가 몰려와 몸이 무겁고 실수가 잦아진다" },
  { id: "hermit", num: "IX", name: "은둔자", patron: "등불을 든 늙은 별", rarity: "common", turns: 2,
    upright: "혼자 조용히 살피면 남들이 놓친 것을 발견한다",
    reversed: "주변과 단절되어 도움을 청할 사람이 없다" },
  { id: "wheel", num: "X", name: "운명의 수레바퀴", patron: "주사위를 굴리는 자", rarity: "rare", turns: 2,
    upright: "상황이 갑자기 당신에게 유리하게 뒤집힌다",
    reversed: "예상치 못한 사건이 끼어들어 상황이 나빠진다" },
  { id: "death", num: "XIII", name: "죽음", patron: "끝을 기록하는 자", rarity: "rare", turns: 2,
    upright: "질질 끌던 문제가 끝나고 새로운 국면이 열린다",
    reversed: "지나간 일이 다시 돌아와 발목을 잡는다" },
  { id: "devil", num: "XV", name: "악마", patron: "계약서를 내미는 자", rarity: "rare", turns: 2,
    upright: "누군가 위험하지만 달콤한 거래를 제안해 온다",
    reversed: "유혹에 끌려 판단이 흐려지고 충동적으로 움직인다" },
  { id: "tower", num: "XVI", name: "탑", patron: "번개를 던지는 자", rarity: "rare", turns: 1,
    upright: "굳건하던 벽이 무너지며 돌파구가 생긴다",
    reversed: "쌓아 온 것이 한순간에 무너지는 사건이 일어난다" },
  { id: "star", num: "XVII", name: "별", patron: "길 잃은 자의 등대", rarity: "common", turns: 3,
    upright: "희망적인 소식이나 도움의 손길이 찾아온다",
    reversed: "의욕을 꺾는 나쁜 소식이 들려온다" },
  { id: "moon", num: "XVIII", name: "달", patron: "꿈을 엿보는 자", rarity: "common", turns: 2,
    upright: "어둠 속에서 들키지 않고 움직일 수 있다",
    reversed: "착각과 환영에 속아 무언가를 잘못 본다" },
  { id: "sun", num: "XIX", name: "태양", patron: "모두를 비추는 자", rarity: "common", turns: 3,
    upright: "모두가 당신을 반기고 분위기가 밝아진다",
    reversed: "지나치게 눈에 띄어 곤란한 시선을 받는다" },
  { id: "world", num: "XXI", name: "세계", patron: "이야기의 끝을 아는 자", rarity: "legendary", turns: 1,
    upright: "이번 장면에서 당신의 목표가 거의 이루어진다",
    reversed: "목표 바로 앞에서 마지막 장애물이 나타난다" },
];

// 숫자 규칙. 기본값이고, 확장 설정 화면(options.html)에서 바꾸면 그 값이 덮어쓴다. 면접에서 바꿔 보기 쉬운 곳.
// 저주(너프) 확률 = [덱이 켜져 있으면 남은 너프 장수 / 남은 카드 수, 꺼져 있으면 NERF_CHANCE]
//                  + 연속 보정 + 타이밍 보정 → NERF_MIN ~ NERF_MAX 사이로 자른다.
const DEFAULT_RULES = {
  START_CHARGES: 1,     // 처음 가진 뽑기 횟수
  TURNS_PER_CHARGE: 3,  // 메시지를 이만큼 보내면 뽑기 +1
  MAX_CHARGES: 3,       // 뽑기 횟수 최대치
  MAX_ACTIVE: 3,        // 동시에 걸려 있을 수 있는 카드 수(꽉 차면 뽑을 수 없음)
  WEIGHT: { common: 10, rare: 4, legendary: 1 }, // 희귀도별 뽑힐 비중

  NERF_CHANCE: 0.4,     // 덱을 끄면 쓰는 고정 저주 확률

  // ① 덱 소진형: 버프·너프 장수를 정해 두고 뽑은 건 버린다. 다 쓰면 다시 섞는다.
  DECK_ON: true,
  BUFF_COUNT: 9,
  NERF_COUNT: 6,

  // ② 연속 보정(천장): 같은 쪽이 연달아 나올 때마다 반대쪽 확률을 STREAK_STEP만큼 올린다.
  STREAK_ON: true,
  STREAK_STEP: 0.15,

  // ③ 타이밍 연동: 지난 뽑기 뒤 보낸 메시지 수로 판단. 서두르면 저주↑(욕심의 대가), 오래 참으면 저주↓(인내의 보상).
  TIMING_ON: true,
  GREEDY_TURNS: 1,      // 이 턴 수 이하로 다시 뽑으면
  GREEDY_BONUS: 0.15,   //   저주 확률 +
  PATIENT_TURNS: 6,     // 이 턴 수 이상 참았다 뽑으면
  PATIENT_BONUS: 0.15,  //   저주 확률 -

  NERF_MIN: 0.05,       // 보정 뒤 저주 확률 하한
  NERF_MAX: 0.9,        // 보정 뒤 저주 확률 상한
};
const RULES = { ...DEFAULT_RULES };
