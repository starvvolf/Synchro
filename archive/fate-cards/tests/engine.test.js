// node --test tests/engine.test.js  (브라우저 없이 뽑기·턴 규칙만 검사)
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const vm = require("node:vm");

// 확장 프로그램처럼 전역에 올려서 불러온다
vm.runInThisContext(fs.readFileSync(__dirname + "/../src/cards.js", "utf8"));
vm.runInThisContext(fs.readFileSync(__dirname + "/../src/engine.js", "utf8"));

// 정해진 순서로 값을 내는 가짜 난수
const seq = (...xs) => () => xs.shift();

test("뽑으면 뽑기 횟수가 줄고 카드가 턴 수와 함께 걸린다", () => {
  const s = newState();
  const r = draw(s, seq(0, 0.9));        // 첫 카드, 정방향
  assert.strictEqual(r.card.id, CARDS[0].id);
  assert.strictEqual(r.reversed, false);
  assert.strictEqual(s.charges, RULES.START_CHARGES - 1);
  assert.deepStrictEqual(s.active, [{ id: CARDS[0].id, reversed: false, left: CARDS[0].turns }]);
});

test("역방향 확률보다 낮은 값이면 저주(역방향)", () => {
  const s = newState();
  const r = draw(s, seq(0, 0.1));
  assert.strictEqual(r.reversed, true);
  assert.match(effectText(s), /역방향/);
  assert.match(effectText(s), new RegExp(CARDS[0].reversed));
});

test("뽑기 횟수가 없으면 뽑을 수 없다", () => {
  const s = newState();
  s.charges = 0;
  assert.strictEqual(draw(s), null);
});

test("메시지를 보낼 때마다 남은 턴이 줄고, 0이 되면 효과가 사라진다", () => {
  const s = newState();
  draw(s, seq(0, 0.9));
  for (let i = 0; i < CARDS[0].turns; i++) {
    assert.strictEqual(s.active.length, 1);
    afterSend(s);
  }
  assert.strictEqual(s.active.length, 0);
  assert.doesNotMatch(effectText(s), /규칙/);   // 남은 건 '효과 끝' 알림뿐
});

test("정해진 턴마다 뽑기가 충전되고 최대치를 넘지 않는다", () => {
  const s = newState();
  for (let i = 0; i < RULES.TURNS_PER_CHARGE * 10; i++) afterSend(s);
  assert.strictEqual(s.charges, RULES.MAX_CHARGES);
});

test("같은 카드가 또 나오면 겹치지 않고 새로 걸린다", () => {
  const s = newState();
  s.charges = 2;
  draw(s, seq(0, 0.9));
  afterSend(s);
  draw(s, seq(0, 0.1));
  assert.strictEqual(s.active.length, 1);
  assert.deepStrictEqual(s.active[0], { id: CARDS[0].id, reversed: true, left: CARDS[0].turns });
});

test("입력창에 효과를 다시 붙여도 중복되지 않는다", () => {
  const s = newState();
  draw(s, seq(0, 0.9));
  const once = "문을 연다" + effectText(s);
  assert.strictEqual(stripEffect(once) + effectText(s), once);
  assert.strictEqual(stripEffect(once), "문을 연다");
});

test("막 뽑은 카드는 '반드시 일어난다', 이어지는 턴은 '계속 영향', 저주면 불리하게 쓰라는 줄", () => {
  const s = newState();
  draw(s, seq(0, 0.1));                    // 역방향
  assert.match(effectText(s), /반드시 일어난다/);
  assert.match(effectText(s), /실제로 불리하게/);
  afterSend(s);
  assert.match(effectText(s), /계속 영향을 준다\(남은 \d턴\)/);
});

test("후원만 걸려 있으면 저주 줄은 붙지 않는다", () => {
  const s = newState();
  draw(s, seq(0, 0.9));
  assert.doesNotMatch(effectText(s), /불리하게/);
});

// ---- 변동확률 ----
const withRules = (over, fn) => () => {
  const saved = { ...RULES };
  Object.assign(RULES, over);
  try { fn(); } finally { Object.assign(RULES, saved); }
};
const OFF = { STREAK_ON: false, TIMING_ON: false };

test("① 덱 소진형: 정한 장수만큼 나오고, 다 쓰면 다시 섞는다", withRules({ ...OFF, BUFF_COUNT: 2, NERF_COUNT: 1, MAX_ACTIVE: 99 }, () => {
  const s = newState();
  s.charges = 99;
  const dirs = [0, 0, 0].map(() => draw(s).reversed);
  assert.deepStrictEqual(dirs.sort(), [false, false, true]);   // 버프 2, 너프 1 그대로
  assert.deepStrictEqual([s.deck.buff, s.deck.nerf], [0, 0]);
  assert.strictEqual(nerfChance(s), 1 / 3);                     // 다시 섞임
}));

test("① 덱에 남은 장수로 확률이 바뀐다", withRules({ ...OFF, BUFF_COUNT: 3, NERF_COUNT: 1 }, () => {
  const s = newState();
  assert.strictEqual(nerfChance(s), 0.25);
  s.deck.buff = 1;
  assert.strictEqual(nerfChance(s), 0.5);
}));

test("① 너프 0장이면 보정이 있어도 저주는 나오지 않는다", withRules({ BUFF_COUNT: 5, NERF_COUNT: 0, MAX_ACTIVE: 99 }, () => {
  const s = newState();
  s.charges = 99;
  s.streak = { dir: "buff", n: 3 };
  assert.strictEqual(nerfChance(s), 0);    // 패널에도 0%로 보인다
  for (let i = 0; i < 5; i++) assert.strictEqual(draw(s, () => 0).reversed, false);
}));

test("② 연속 보정: 저주가 이어지면 다음 저주 확률이 내려간다", withRules({ DECK_ON: false, TIMING_ON: false, NERF_CHANCE: 0.4, STREAK_STEP: 0.15 }, () => {
  const s = newState();
  s.streak = { dir: "nerf", n: 2 };
  assert.ok(Math.abs(nerfChance(s) - 0.1) < 1e-9);
  s.streak = { dir: "buff", n: 1 };
  assert.ok(Math.abs(nerfChance(s) - 0.55) < 1e-9);
}));

test("③ 타이밍: 서두르면 저주↑, 오래 참으면 저주↓, 첫 뽑기는 보정 없음", withRules({ DECK_ON: false, STREAK_ON: false, NERF_CHANCE: 0.4 }, () => {
  const s = newState();
  assert.strictEqual(nerfChance(s), 0.4);
  s.lastDrawTurn = 0; s.turn = 1;
  assert.ok(Math.abs(nerfChance(s) - 0.55) < 1e-9);
  s.turn = 6;
  assert.ok(Math.abs(nerfChance(s) - 0.25) < 1e-9);
}));

test("보정 뒤 확률은 하한·상한 안으로 잘린다", withRules({ DECK_ON: false, TIMING_ON: false, NERF_CHANCE: 0.4, NERF_MIN: 0.1, NERF_MAX: 0.6 }, () => {
  const s = newState();
  s.streak = { dir: "nerf", n: 10 };
  assert.strictEqual(nerfChance(s), 0.1);
  s.streak = { dir: "buff", n: 10 };
  assert.strictEqual(nerfChance(s), 0.6);
}));

test("설정에서 장수를 바꾸면 덱을 새로 섞는다", () => {
  const s = newState();
  nerfChance(s);
  withRules({ BUFF_COUNT: 1, NERF_COUNT: 1 }, () => {
    nerfChance(s);
    assert.deepStrictEqual([s.deck.buff, s.deck.nerf], [1, 1]);
  })();
});

test("시뮬레이션: 덱만 켜면 저주 비율이 덱 비율과 같다", withRules({ ...OFF, BUFF_COUNT: 3, NERF_COUNT: 2 }, () => {
  assert.strictEqual(simulate(500).nerfRate, 0.4);
}));

test("효과가 끝나면 다음 메시지에 한 번만 '효과 끝' 알림이 붙는다", () => {
  const s = newState();
  draw(s, seq(0, 0.9));
  for (let i = 0; i < CARDS[0].turns; i++) afterSend(s);
  assert.match(effectText(s), /「바보」의 효과는 끝났다/);
  assert.strictEqual(stripEffect("앞으로 간다" + effectText(s)), "앞으로 간다");
  afterSend(s);                              // 알림이 실린 메시지를 보냄
  assert.strictEqual(effectText(s), "");
});

test("다른 카드가 걸려 있으면 '효과 끝' 알림이 같은 블록에 들어간다", () => {
  const s = newState();
  s.charges = 2;
  draw(s, seq(0, 0.9));                       // 바보(3턴)
  afterSend(s); afterSend(s);
  draw(s, seq(0.999, 0.9));                   // 마지막 카드(세계, 1턴)
  afterSend(s);                               // 바보·세계 둘 다 끝
  const t = effectText(s);
  assert.match(t, /알림/);
  assert.match(t, /「바보」「세계」의 효과는 끝났다/);
});
