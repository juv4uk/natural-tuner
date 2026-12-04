/**
 * Control cases for the three prime limits, and the exactness boundary.
 *
 *   npx vite-node scripts/atlas-prime-limits.ts
 *
 * Plan item A1 asks for 3-, 5- and 7-limit control examples, and for exactness never to be
 * lost silently when integers outgrow `Number.MAX_SAFE_INTEGER`. Both are checked here and
 * the script exits non-zero if any expectation fails, so it can be run as a gate rather
 * than read as a table.
 */

const MAX_SAFE = Number.MAX_SAFE_INTEGER;

interface Ratio {
  num: number;
  den: number;
}

const cents = (r: Ratio): number => 1200 * Math.log2(r.num / r.den);

/** Largest prime dividing the numerator or the denominator. */
function primeLimit(r: Ratio): number {
  let limit = 1;
  for (const value of [r.num, r.den]) {
    let n = value;
    for (let d = 2; d * d <= n; d += 1) {
      while (n % d === 0) {
        limit = Math.max(limit, d);
        n /= d;
      }
    }
    limit = Math.max(limit, n);
  }
  return limit;
}

const COMMAS: { name: string; ratio: Ratio; limit: number }[] = [
  { name: 'піфагорійська', ratio: { num: 531441, den: 524288 }, limit: 3 },
  { name: 'синтонічна', ratio: { num: 81, den: 80 }, limit: 5 },
  { name: 'схизма', ratio: { num: 32805, den: 32768 }, limit: 5 },
  { name: 'септімальна 64/63', ratio: { num: 64, den: 63 }, limit: 7 },
  { name: 'септімальна дієса 49/48', ratio: { num: 49, den: 48 }, limit: 7 },
  { name: '36/35', ratio: { num: 36, den: 35 }, limit: 7 },
];

const OPENERS: { name: string; ratio: Ratio; limit: number }[] = [
  { name: 'чиста квінта', ratio: { num: 3, den: 2 }, limit: 3 },
  { name: 'чиста велика терція', ratio: { num: 5, den: 4 }, limit: 5 },
  { name: 'гармонічна септима', ratio: { num: 7, den: 4 }, limit: 7 },
];

const failures: string[] = [];
const check = (ok: boolean, message: string): void => {
  if (!ok) failures.push(message);
};

console.log('== Коми за межами простих множників ==');
for (const comma of COMMAS) {
  const measured = primeLimit(comma.ratio);
  console.log(
    `  ${comma.name.padEnd(26)} ${`${comma.ratio.num}/${comma.ratio.den}`.padStart(14)} ` +
      `${cents(comma.ratio).toFixed(3).padStart(9)} ¢  межа ${measured}`,
  );
  check(measured === comma.limit, `${comma.name}: межа ${measured}, очікували ${comma.limit}`);
}

console.log('\n== Інтервали, що відкривають кожну межу ==');
for (const opener of OPENERS) {
  const measured = primeLimit(opener.ratio);
  console.log(
    `  ${opener.name.padEnd(26)} ${`${opener.ratio.num}/${opener.ratio.den}`.padStart(14)} ` +
      `${cents(opener.ratio).toFixed(3).padStart(9)} ¢  межа ${measured}`,
  );
  check(measured === opener.limit, `${opener.name}: межа ${measured}, очікували ${opener.limit}`);
}

// Every new prime must open a new dimension, and each dimension brings its own comma.
check(primeLimit({ num: 3, den: 2 }) === 3, 'квінта мусить бути 3-limit');
check(primeLimit({ num: 5, den: 4 }) === 5, 'велика терція мусить бути 5-limit');
check(primeLimit({ num: 7, den: 4 }) === 7, 'септима мусить бути 7-limit');

console.log('\n== Межа точності: квінтовий цикл ==');
let num = 1;
let den = 1;
let bigNum = 1n;
let bigDen = 1n;
let lastSafe = 0;
let firstWrong = 0;
for (let step = 1; step <= 40; step += 1) {
  num *= 3;
  den *= 2;
  bigNum *= 3n;
  bigDen *= 2n;
  const safe = num <= MAX_SAFE && den <= MAX_SAFE;
  if (safe) lastSafe = step;
  // Once the integer is past the safe range, the double is not merely rounded for
  // display — it is a different integer. Compare against exact BigInt arithmetic and
  // record the first step where they disagree.
  const agrees = BigInt(num) === bigNum && BigInt(den) === bigDen;
  if (!agrees && firstWrong === 0) firstWrong = step;
  if (step === 12 || step === 33 || step === 34) {
    console.log(
      `  ${String(step).padStart(2)} квінт: ${num}/${den}  безпечно=${safe}  збіг із точним=${agrees}` +
        (agrees ? '' : `  (точно ${bigNum})`),
    );
  }
}

// The boundary is a fact worth pinning: 33 fifths fit in a double, 34 do not — and at 34
// the double is not a rounded display of the right integer, it is a different integer.
check(lastSafe === 33, `останній безпечний крок ${lastSafe}, очікували 33`);
check(firstWrong === 34, `перша розбіжність із точним на кроці ${firstWrong}, очікували 34`);
console.log(`  останній безпечний крок: ${lastSafe}; далі потрібен BigInt, інакше точність губиться мовчки`);

if (failures.length > 0) {
  console.error('\nПРОВАЛ:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log('\nOK: межі простих множників і межа точності збігаються з очікуваними');
