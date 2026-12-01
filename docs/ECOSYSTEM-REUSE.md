# Міжрепозиторна координація та повторне використання

## Власність Natural Tuner

Natural Tuner самостійно володіє:
- музичним смислом профілів, тонікою, anchor та раціональними відношеннями;
- перетворенням Hz ↔ cents ↔ координатами октавного кола;
- браузерним захопленням аудіо, YIN/MPM, FFT, гармонічним аналізом і биттям;
- правилами того, як показувати альтернативні інтонації.

Інші репозиторії можуть надавати інструменти або окремі реалізації, але не стають джерелом музичного строю.

## Що застосовуємо вже зараз

### SENS

Використовуємо дисципліну SENS: чітка межа між даними, їхнім значенням та механізмом виконання; точні ідентичності не виводяться з випадкового числового payload; кожне твердження має мати джерело та перевірку.

Для профілів це означає:
- раціональне відношення зберігається як ціла пара `numerator/denominator`;
- частота у Hz є обчисленим значенням від опори й anchor, а не заміною ratio;
- джерело профілю обов'язкове;
- SENS D-домени, T5M пакування та мовний Contract не використовуються як музична семантика.

Канонічний SENS Contract залишається власністю `juv4uk/sens`; Natural Tuner не створює паралельну версію мовного контракту.

### CML

CML — власник спільного compiler/Compute IR у Lisp-екосистемі. Поточний браузерний DSP не потребує lowering через CML: Web Audio API вже є правильним runtime для мікрофона й realtime UI.

У CML треба розрізняти backend capabilities. Його C backend має upstream-driven exact-rational test path (`tests/exact_rational_upstream_authority_test.rs`), де очікувані відповіді читаються з pinned SENS/Lisp conformance corpus, а не дублюються локальними тестами. WASI adapter компілює через цей C backend, а `docs/wasi-backend.md` описує bounded `Rational` support: signed 64-bit numerator/denominator, compile-time rejection для denominator понад `INT64_MAX`, named runtime error при arithmetic overflow. Водночас CML README прямо обмежує exact rationals у freestanding x86 target representation; батьківська задача #105 лишається ширшою за один C backend witness. Тому попередня загальна фраза «CML не підтримує exact rationals» була надто широкою.

Natural Tuner JSON v1 задає numerator/denominator як positive reduced safe integers (до `Number.MAX_SAFE_INTEGER`), що чисельно вкладається в межі signed 64-bit WASI representation. Але поки не оголошуємо CML/WASI перевіряльником профілів: у переглянутому `tests/wasi_backend_test.rs` є SENS/COND/integer witnesses, але немає явного upstream-driven rational WASI end-to-end witness, який перевіряє наш формат. Наступний спільний крок — окремий fixture/bridge, де ratios з Natural Tuner перетворюються на bounded rational source, а expected values беруться з SENS-owned witness.

### wsm-os-lisp

Застосовуємо метод ADR-009: мову обираємо за межами компонента, повторним використанням і перевірюваними доказами, а не за загальною забороною. ADR-010 та WASI substrate witness лишаються орієнтиром для майбутнього переносного профільного валідатора.

Наразі `wsm-os-lisp` не є runtime вебтюнера й не бере участі в захопленні мікрофона. Не називаємо його WASI шлях готовою залежністю Natural Tuner: у нього окрема ABI, окремі gates і окремий статус доказів.

### wsm-lazarus

Перевірено дерево `juv4uk/wsm-lazarus` (2296 entries у main на момент перевірки). Важлива пастка назви: `gui/domain-spectrum.lpr` — це спектр точних двійкових доменів SENS з `.sens/.t5m`, не акустичний FFT або музичний спектроаналізатор. Його LCL GUI patterns можна використати як орієнтир окремого desktop frontend, але доменна логіка не переноситься. Окремого Pascal CSV/JSON/rational unit за назвами дерева не виявлено, тому цього циклу копіювати код не було звідки. `wasi/wasi-profile.snapshot.json` позначений proposal, `ratified: false`; це не затверджений runtime ABI.

## Спільний формат на майбутнє

Міжмовна межа має бути простим UTF-8 JSON/CSV:
- `ratio: { numerator: integer, denominator: integer }`;
- `anchor: { numerator: integer, denominator: integer }`;
- `referenceA4Hz: number` — абсолютна опора, незалежна від ratio;
- `source: string` — provenance;
- частоти в Hz — відтворювані похідні значення.

Жодна мова чи backend не має права непомітно округлити ratio до десяткового числа. Спільна схема та імпорт/експорт — окрема задача наступного блоку, після стабілізації формату й тестів parity.

## Докази й межі

- Пряме повторне використання дозволене лише після pin на конкретний commit, перевірки ліцензії/provenance, адаптації й локальних тестів.
- Для математичних переносів потрібні byte/value-exact fixtures на тих самих вхідних профілях.
- Не створювати міжрепозиторні залежності тільки заради формальної інтеграції.
- Успішний TypeScript test не доводить SENS, CML або WASI conformance; кожна лінія лишається у власній області доказів.

## Переглянуті джерела

- [SENS](https://github.com/juv4uk/sens) — мовний Contract та семантична влада.
- [CML](https://github.com/juv4uk/cml) — compiler/Compute IR та поточні межі exact-rational target representation.
- [wsm-os-lisp ADR-009](https://github.com/juv4uk/wsm-os-lisp/blob/main/docs/ADR-009-OPEN-LANGUAGE-AND-CODE-REUSE.md) — відкрита мовна політика й повторне використання.
- [wsm-os-lisp ADR-010](https://github.com/juv4uk/wsm-os-lisp/blob/main/docs/ADR-010-RUST-WASI-SUBSTRATE-WITNESS.md) — WASI substrate witness.
- [wsm-lazarus](https://github.com/juv4uk/wsm-lazarus) — перевірене дерево для пошуку повторно використовуваних GUI/audio/math компонентів.


## Поточні підтверджені межі повторного використання

| Джерело | Перевірене напрацювання | Як використовує Natural Tuner |
|---|---|---|
| SENS | Власні conformance fixtures та вимога не дублювати semantic answer keys | Орієнтир для перевірки даних та provenance; не переносити мовну семантику SENS у музику |
| CML | C backend exact-rational witness із upstream-owned expected values; bounded rational у WASI docs | Кандидат на окремий cross-backend fixture для JSON профілів; поки не production dependency |
| wsm-os-lisp | WASI substrate witness і відкритий вибір мови компонентів | Орієнтир для пакування майбутнього офлайн-валідатора; не browser runtime |
| wsm-lazarus | LCL GUI patterns; точна назва `domain-spectrum` перевірена за кодом | Можливий desktop frontend; не аудіо FFT бібліотека і не ратифікований WASI ABI |


## Історія вимірювань / CSV

Natural Tuner зберігає вимірювання в браузерному `localStorage` і експортує стабільний CSV із чисельником/знаменником ratio в окремих колонках. Для наступного cross-repo споживача: CML/WASI може бути кандидатом на офлайн-перевірку rational pairs у межах bounded i64; SENS-owned witness має залишатися семантичним джерелом expected values. У wsm-lazarus перевіреної CSV/JSON/rational бібліотеки не знайдено, тому поки не додаємо штучної залежності. Майбутній Lazarus GUI може імпортувати цей CSV як звичайний data file, незалежно від SENS `.sens/.t5m` GUI.


## Порівняння інтервалів та CML

Natural Tuner `src/core/interval.ts` дає приклад використання exact integer ratio arithmetic поза compiler stack: відношення між двома ступенями формується добутком чисельників/знаменників із `BigInt` та скорочується НСД; частоти й cents лишаються похідними. Контрольні пари з профілів для можливого CML/WASI witness: `3/2` (C4→G4), `81/80` (D4-low→D4-high), `25/24`, `10/9`, `15/8`. У CML очікувані відповіді мають і далі надходити зі SENS-owned conformance witness, а не з Natural Tuner.


## Акордовий harmonic-convergence модуль

Natural Tuner додав `src/core/chord.ts`: найнижчий спільний обертон обчислюється через точний `BigInt` LCM/GCD. Наприклад, 5-limit C4:E4:G4 = 1:5/4:3/2 має часткові номери 15:12:10; A3:C4:E4 = 1:6/5:3/2 має 6:5:4. Ця логіка придатна для незалежного CML/FPC/WASI port як integer-rational utility, але не має підміняти аудіо FFT amplitude measurements. SENS remains authority for any language-level semantic conformance fixture.
