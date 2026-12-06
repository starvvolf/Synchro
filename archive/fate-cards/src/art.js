// 카드 그림: 고전 타로 판화 느낌의 선 그림. viewBox 0 0 100 100, 선 색은 카드 색(currentColor)을 따른다.
// 새 카드를 추가하면 여기에 같은 id로 그림을 하나 넣는다. 없으면 별 모양 기본 그림이 나온다.

const rays = (cx, cy, r1, r2, n, alt = 0) => Array.from({ length: n }, (_, i) => {
  const a = (i * 2 * Math.PI) / n, r = alt && i % 2 ? r2 - alt : r2;
  return `M${(cx + r1 * Math.cos(a)).toFixed(1)} ${(cy + r1 * Math.sin(a)).toFixed(1)}L${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
}).join("");
const star = (cx, cy, r, ri = r * .4, n = 5) => "M" + Array.from({ length: n * 2 }, (_, i) => {
  const a = (i * Math.PI) / n - Math.PI / 2, rr = i % 2 ? ri : r;
  return `${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
}).join("L") + "Z";
const dot = (x, y, r = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;

const ART = {
  fool: `<path d="M8 82 L44 82 L50 92 M44 82 Q60 78 92 80"/><path d="M30 80 L62 24"/><circle cx="64" cy="21" r="6"/>
    <path d="M58 26 q6 4 12 -2"/><circle cx="78" cy="18" r="7"/><path d="${rays(78, 18, 9, 13, 12)}"/>
    <path d="M18 80 q2 -10 8 -12 M24 70 q-6 -2 -10 2"/>${dot(36, 60)}${dot(48, 52, .8)}`,
  magician: `<path d="M38 18 c0 -8 12 -8 12 0 c0 8 12 8 12 0 c0 -8 -12 -8 -12 0 c0 8 -12 8 -12 0z"/>
    <path d="M12 66 H88 M18 66 V90 M82 66 V90"/><path d="M50 30 V60"/><circle cx="50" cy="30" r="2.5"/>
    <path d="M22 58 h10 l-2 8 h-6z"/><path d="M40 52 l4 14"/><circle cx="62" cy="61" r="5"/><path d="M76 66 l0 -14 M72 54 h8"/>`,
  priestess: `<path d="M20 90 V26 M14 26 H26 M14 90 H26 M80 90 V26 M74 26 H86 M74 90 H86"/>
    <path d="M30 30 Q50 22 70 30 V90 H30 Z"/><path d="M58 40 a10 10 0 1 1 0 16 a8 8 0 1 0 0 -16z"/>
    <path d="M38 66 h24 M38 72 h24 M38 78 h18"/>${dot(20, 20, 1.5)}${dot(80, 20, 1.5)}`,
  lovers: `<path d="M50 38 C40 24 20 30 26 46 C30 58 50 70 50 70 C50 70 70 58 74 46 C80 30 60 24 50 38Z"/>
    <path d="M50 38 v32"/><path d="${rays(50, 18, 4, 9, 12)}"/><circle cx="50" cy="18" r="3"/>
    <path d="M18 86 q16 -10 32 0 q16 10 32 0"/>`,
  chariot: `<path d="M24 40 H76 V66 H24 Z M20 40 H80"/><path d="M30 40 V28 H70 V40"/>${dot(40, 34, .9)}${dot(50, 33, .9)}${dot(60, 34, .9)}
    <circle cx="32" cy="76" r="10"/><circle cx="68" cy="76" r="10"/><path d="${rays(32, 76, 0, 10, 8)}${rays(68, 76, 0, 10, 8)}"/>
    <path d="M42 52 h16"/><path d="M8 90 H92"/>`,
  strength: `<path d="M38 16 c0 -6 12 -6 12 0 c0 6 12 6 12 0 c0 -6 -12 -6 -12 0 c0 6 -12 6 -12 0z"/>
    <circle cx="50" cy="56" r="16"/><path d="${rays(50, 56, 18, 28, 18, 5)}"/>
    <path d="M43 52 l3 2 M57 52 l-3 2 M46 64 q4 3 8 0 M50 58 v4"/>`,
  hermit: `<path d="M64 14 V92"/><path d="M36 40 H52 L54 46 V68 L50 72 H38 L34 68 V46 Z M38 40 L44 32 L50 40"/>
    <path d="${star(44, 56, 7)}"/><path d="${rays(44, 56, 13, 18, 8)}"/><path d="M18 92 Q50 84 82 92"/>`,
  wheel: `<circle cx="50" cy="52" r="32"/><circle cx="50" cy="52" r="26"/><circle cx="50" cy="52" r="6"/>
    <path d="${rays(50, 52, 6, 26, 8)}"/><path d="${rays(50, 52, 32, 38, 16)}"/>`,
  death: `<path d="M30 92 L66 16"/><path d="M66 16 Q86 22 88 44 Q78 30 62 26"/>
    <circle cx="34" cy="48" r="9"/><path d="${rays(34, 48, 3, 9, 6)}"/><path d="M34 57 q-4 14 2 30"/>
    <path d="M10 92 H90"/><path d="M60 86 q10 -12 26 -8"/>`,
  devil: `<path d="${star(50, 56, 26, 10.5)}" transform="rotate(180 50 56)"/><circle cx="50" cy="56" r="30"/>
    <path d="M30 20 Q34 32 42 30 M70 20 Q66 32 58 30"/>`,
  tower: `<path d="M36 92 V34 H64 V92 M32 34 H68 L66 26 H34 Z"/><path d="M34 26 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6"/>
    <path d="M44 48 h4 v8 h-4z M54 62 h4 v8 h-4z"/><path d="M84 8 L70 26 L78 28 L62 46" stroke-width="1.8"/>
    ${dot(24, 50)}${dot(20, 62)}${dot(78, 58)}${dot(82, 72)}<path d="M8 92 H92"/>`,
  star: `<path d="${star(50, 38, 22, 7, 8)}"/><path d="${star(20, 20, 5)}${star(80, 18, 5)}${star(16, 46, 4)}${star(84, 48, 4)}${star(30, 64, 3.5)}${star(70, 64, 3.5)}"/>
    <path d="M10 80 q10 -6 20 0 t20 0 t20 0 t20 0 M10 88 q10 -6 20 0 t20 0 t20 0 t20 0"/>`,
  moon: `<path d="M58 22 a24 24 0 1 0 0 44 a19 19 0 1 1 0 -44z"/><path d="M40 36 q3 -2 6 0 M38 52 q4 3 8 0"/>
    <path d="M14 90 V68 H24 V90 M76 90 V68 H86 V90"/>${dot(22, 20)}${dot(80, 26, 1.3)}${dot(84, 50)}
    <path d="M8 92 q14 -6 28 0 t28 0 t28 0"/>`,
  sun: `<circle cx="50" cy="48" r="16"/><circle cx="50" cy="48" r="22" stroke-dasharray="1 3"/><path d="${rays(50, 48, 26, 36, 16, 6)}"/>
    <path d="M44 46 q2 -2 4 0 M52 46 q2 -2 4 0 M45 54 q5 4 10 0"/><path d="M10 92 H90"/>`,
  world: `<ellipse cx="50" cy="52" rx="22" ry="32"/><ellipse cx="50" cy="52" rx="18" ry="28" stroke-dasharray="2 2"/>
    <path d="M50 34 v24 M44 44 L50 38 L56 44 M50 58 L44 70 M50 58 L56 70"/><circle cx="50" cy="30" r="3"/>
    <path d="${star(14, 14, 5)}${star(86, 14, 5)}${star(14, 90, 5)}${star(86, 90, 5)}"/>`,
};

function artSVG(id, reversed) {
  const body = ART[id] || `<path d="${star(50, 50, 30)}"/>`;
  return `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
    <g${reversed ? ' transform="rotate(180 50 50)"' : ""}>${body}</g></svg>`;
}
