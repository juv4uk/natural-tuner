/**
 * Fifth chains longer than `Number` can hold, computed exactly with BigInt.
 *
 *   npx vite-node scripts/atlas-bigint-cycles.ts
 *
 * Why this exists. The atlas needs the 53-step chain: it is the basis of the Turkish
 * Arel–Ezgi–Uzdilek theory (53 commas to the octave), and 41 and 53 also come up as
 * closing counts elsewhere. The `Number` implementation in `atlas-cycles` refuses at 34
 * steps, because 3^34 already exceeds Number.MAX_SAFE_INTEGER — so the counts the atlas
 * actually needs are the ones it cannot reach.
 *
 * Folding into one octave at every step keeps the integers small enough for Number in
 * principle, but the intermediate product 3^k is what overflows, so exact arithmetic has
 * to start at the type level, not at the loop.
 */

interface BigRatio {
  num: bigint;
  den: bigint;
}

const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));

function reduce(num: bigint, den: bigint): BigRatio {
  if (num <= 0n || den <= 0n) throw new RangeError('Відношення мусить бути додатним.');
  const divisor = gcd(num, den);
  return { num: num / divisor, den: den / divisor };
}

/** Fold into [1, 2) by doubling the smaller side, exactly. */
function foldToOctave(r: BigRatio): BigRatio {
  let { num, den } = r;
  while (num < den) num *= 2n;
  while (num >= den * 2n) den *= 2n;
  return reduce(num, den);
}

/** Chain of `count` fifths, each folded into one octave, in generation order. */
function fifthCycle(count: number): BigRatio[] {
  if (!Number.isInteger(count) || count < 1) throw new RangeError('Кількість мусить бути додатним цілим.');
  const out: BigRatio[] = [];
  let current: BigRatio = { num: 1n, den: 1n };
  for (let step = 0; step < count; step += 1) {
    out.push(foldToOctave(current));
    current = reduce(current.num * 3n, current.den * 2n);
  }
  return out;
}

const cents = (r: BigRatio): number => 1200 * Math.log2(Number(r.num) / Number(r.den));

/** Wrap into (−600, +600], so a residual reads as the comma it is and not as 1043 ¢. */
const wrap = (value: number): number => {
  let v = value % 1200;
  if (v > 600) v -= 1200;
  if (v <= -600) v += 1200;
  return v;
};
const key = (r: BigRatio): string => `${r.num}/${r.den}`;

const failures: string[] = [];
const check = (ok: boolean, message: string): void => {
  if (!ok) failures.push(message);
};

console.log('== Довгі квінтові цикли, точно ==');
console.log('  кроків  унікальних  залишок після замикання');
for (const count of [12, 22, 41, 53]) {
  const cycle = fifthCycle(count);
  const distinct = new Set(cycle.map(key)).size;
  // Residual: one more fifth, folded, measured against the starting degree.
  const next = foldToOctave(reduce(cycle[count - 1]!.num * 3n, cycle[count - 1]!.den * 2n));
  const residual = wrap(cents(next));
  console.log(
    `  ${String(count).padStart(6)}  ${String(distinct).padStart(10)}  ${residual.toFixed(3).padStart(9)} ¢`,
  );
  if (count === 12) check(Math.abs(residual - 23.46) < 0.01, `12 квінт: залишок ${residual}, очікували 23.46`);
  if (count === 41) check(Math.abs(residual + 19.845) < 0.01, `41 квінт: залишок ${residual}, очікували -19.845`);
  if (count === 53) check(Math.abs(residual - 3.615) < 0.01, `53 квінти: залишок ${residual}, очікували 3.615`);
  check(distinct === count, `${count} квінт: ${distinct} унікальних ступенів, очікували ${count}`);
}

// The 53-step chain closes to 3.6 cents — that is why 53-EDO is the Turkish framework.
const chain53 = fifthCycle(53);
check(new Set(chain53.map(key)).size === 53, '53 квінти мусять дати 53 різні ступені');

console.log('\n== Чому Number тут не працює ==');
console.log(`  Number.MAX_SAFE_INTEGER = ${Number.MAX_SAFE_INTEGER}`);
console.log(`  3^34 = ${(3n ** 34n).toString()} — уже більше`);
console.log(`  3^53 = ${(3n ** 53n).toString()}`);
check(3n ** 34n > BigInt(Number.MAX_SAFE_INTEGER), '3^34 мусить перевищувати межу Number');

console.log('\n== Крайні ступені 53-циклу ==');
for (const index of [0, 1, 25, 52]) {
  const r = chain53[index]!;
  console.log(`  крок ${String(index).padStart(2)}: ${key(r).padEnd(24)} ${cents(r).toFixed(3).padStart(9)} ¢`);
}

if (failures.length > 0) {
  console.error('\nПРОВАЛ:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log('\nOK: 12, 22, 41 і 53 квінти дають рівно стільки різних ступенів, скільки кроків');
