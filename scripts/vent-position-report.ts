/**
 * How much a side hole damps each mode, depending on where it sits.
 *
 *   npx vite-node scripts/vent-position-report.ts
 *
 * Pressure along a closed-open tube is cos(nπx/2L) for odd n. A hole at x lets
 * pressure escape in proportion to that value, so the loss of mode n scales with
 * cos²(nπx/2L). The ratio of the two losses decides whether a hole can act as a
 * register vent: it must hurt the fundamental much more than the mode it keeps.
 */
const positions = [0.2, 0.25, 1 / 3, 0.4, 0.5];
const modes = [1, 3, 5];

console.log('x/L   ' + modes.map((n) => `мода ${n}`).join('   ') + '   |  втрата 1 / втрата 3');
for (const ratio of positions) {
  const losses = modes.map((n) => Math.cos((n * Math.PI * ratio) / 2) ** 2);
  const verdict = losses[1] < 1e-6 ? '∞ (3-тя недоторкана)' : (losses[0] / losses[1]).toFixed(2);
  console.log(
    `${ratio.toFixed(3)}  ` +
      losses.map((l) => l.toFixed(3).padStart(6)).join('   ') +
      `  |  ${verdict}`,
  );
}

console.log('\nСтеля: чим більше відношення, тим чистіше отвір перемикає на 3-тю моду.');
console.log('На половині відношення рівно 1.00 — обидві моди губляться однаково,');
console.log('і це не залежить від діаметра: більший отвір множить обидві втрати на одне число.');
