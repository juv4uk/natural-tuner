# Координація робіт

Кілька агентів і людей можуть працювати в цьому репозиторії одночасно. Цей файл — спільна дошка, щоб не переписувати чуже.


## Поточний checkpoint візуалізацій · 2026-12-04

Цей блок — актуальний стан канонічних напрямів. Нижчі аудити й таблиці — історичний контекст; старі згадки PR не є активними блокуваннями без перевірки відкритого diff.

| PR | Канонічна роль | Поточний стан |
|---|---|---|
| [#262](https://github.com/juv4uk/natural-tuner/pull/262) | Hold/vibrato/harmonic core | злитий; time-weighted hold-ring state, 11 сценаріїв |
| [#282](https://github.com/juv4uk/natural-tuner/pull/282) | Hold-ring presentation + responsive acceptance | злитий `51b97b9`; 6 viewport, mixed-cadence 20/50 Гц, synthetic preview |
| [#289](https://github.com/juv4uk/natural-tuner/pull/289) | Radial pitch-history core + readout-safe preview | злитий `9af2f88`; 9 сценаріїв, gaps/octave/dropout, 6 viewport |
| [#292](https://github.com/juv4uk/natural-tuner/pull/292) | UX navigation «сімейство → режим» | злитий `4a5db2c`; 3 сімейства, 7 режимів, responsive native select, keyboard/Chromium acceptance |
| [#291](https://github.com/juv4uk/natural-tuner/pull/291) | Ізольований YIN microphone spike + `HoldRingSession` | Draft; head `0d3e93c`, 8/8 автоматичних перевірок success на main `0be18f7`: verify/UI/journey/dial/bansax/overlap/fake-mic Chromium/Android debug. Fake WAV, не фізичний інструмент чи Android mic |
| [#303](https://github.com/juv4uk/natural-tuner/pull/303) | Єдина PCM lab на canonical circular renderer | Draft; head `621b9d0`, 8/8 jobs success на main `0be18f7`. Chromium lab-smoke: 93 результати, 0 failures; PNG 320/390/1280 оглянуті. Використовує `src/core/circular-waveform.ts` + окремий PCM layer, без дубльованої геометрії |
| [#298](https://github.com/juv4uk/natural-tuner/pull/298) | Fail-closed `check-already-done` tooling guard | злитий `6ef95f3`; тепер перевіряє лише `origin/main`, відсутнє джерело дає exit 3; fake-git тести ізолюють CI refs |
| [#299](https://github.com/juv4uk/natural-tuner/pull/299) | PR triage queue | злитий `edd9b1c`; корисний огляд черги. Follow-up: метрики зараз порівнюють із main, не з довільною base PR; `truncated` tree треба перевіряти |
| [#301](https://github.com/juv4uk/natural-tuner/pull/301) | Hygiene координаційної дошки | злитий `0fe631e`; 19 застарілих статусів виправлено, додано `tests/coordination-board.test.ts` |
| [#261](https://github.com/juv4uk/natural-tuner/pull/261) | Pitch-history styles line/dots/ribbon | дослідницький Draft; не production UI й не друга інтеграція |
| [#297](https://github.com/juv4uk/natural-tuner/pull/297) / [#260](https://github.com/juv4uk/natural-tuner/pull/260) | Старі circular PCM-гілки | закриті як superseded/duplicate #303; дослідницькі документи перенесені в canonical гілку |
| [#266](https://github.com/juv4uk/natural-tuner/pull/266) / [#294](https://github.com/juv4uk/natural-tuner/pull/294) | Старі family→mode UX previews | закриті як superseded/duplicate #292 |
| [#286](https://github.com/juv4uk/natural-tuner/pull/286) / [#285](https://github.com/juv4uk/natural-tuner/pull/285) | Старі live YIN spikes | закриті як superseded/duplicate #291 |
| [#280](https://github.com/juv4uk/natural-tuner/pull/280) / [#283](https://github.com/juv4uk/natural-tuner/pull/283) | Старі radial/hold-ring previews | закриті як superseded/duplicate #289/#282 |

### Поточна основна гілка

`main = 6ef95f370e8b7bad0a43f3653bae1f4e0c9e7579`. Перед цим commit `ec49781` мав зелені verify/build/UI/journey/dial/bansax і Pages deploy; post-merge CI після #298 ще перевіряється. `docs/README.md` тимчасово посилається на три waveform research reports напряму в canonical Draft #303; після їх прийняття та злиття ці посилання можна повернути на локальні відносні шляхи.

### Production межа

Жоден із #282/#289/#292/#291/#303 не є production audio/UI release. Preview/core/navigation PR не змінювали production root `index.html`, `src/main.ts`, `src/styles.css` або чинний DSP. #291 — окремий lab YIN capture loop, #303 — bounded PCM visual lab; не переносити другий pitch detector у production.

Для production фазового lock потрібен уже прийнятий/stabilized `trackedF0Hz` із чинного tracker, окремо від `targetF0Hz`; за відсутності впевненої опори має бути `unlocked/no-signal`. Часові мітки мають бути монотонні, а audio source не дублювати.

### Наступні дії

1. Провести ручний фізичний PCM/mic acceptance для #291 і #303: реальний інструмент, мікрофон, Android lifecycle, target change, octave transition, no-signal та device latency/FPS.
2. Автоматичні 8/8 для #291 і #303 — необхідна, але не достатня умова; не позначати жодну лабораторію production-ready до ручного апаратного тесту.
3. Після physical acceptance відкрити один вузький production integration PR, лише після аудиту ownership для `index.html`, `src/main.ts`, `src/styles.css`; production адаптер споживає чинний tracker frame, а не запускає другий YIN loop.
4. Для #299 зробити follow-up: або метрики PR triage рахують справжню PR base, або називаються `...Main`; обов'язково fail closed на `truncated` Git tree.
5. Не створювати дубльовані UX/waveform/live-mic PR: #292, #303 і #291 — єдині канонічні гілки своїх шарів.

## Атлас музичних систем (2026-12-04)

| Область | Файли | Хто | Статус |
|---|---|---|---|
| Координаційний статус етапу 1 + карта перетинів A–E | `docs/research/ATLAS-STAGE1-STATUS.md` | Grok | **готово на гілці** `research/atlas-d-world-and-coord` · не дублює #354 |
| Напрям D: maqām, makam, dastgāh, gamelan (sléndro/pélog) — кейси з типами тверджень | `docs/research/ATLAS-D-WORLD-CASES.md` | Grok | **готово етап 1 на гілці** · без production-коду · 2026-12-04 |
| Повний пакет A–E етапу 1 | див. PR #354 | інші агенти | відкритий PR #354 |
| Китайська математика (C) | див. PR #353 | інші агенти | відкритий PR #353 |

**Межа Grok:** не переписує `SHRUTI-22-REFERENCE.md`, не чіпає A/B/C файли з #353/#354, не змінює `index.html` / DSP / Android.

## Правила

1. **Перед початком** — `git pull --rebase origin main`, потім перевір цей файл.
   **І перед відкриттям PR — перевір відкриті PR ще раз.** Заявка на дошці фіксує
   область, а не момент: 2026-12-02 два агенти взяли клавіатурну навігацію
   циферблатом з різницею у дванадцять хвилин і відкрили PR #12 і #20 на те саме.
2. **Перед пушем** — знову `git pull --rebase origin main`; історія лінійна, force-push заборонено.
   **І перед відкриттям PR — прогнати `scripts/check-duplicate-prs.sh`.** (Те саме тепер робить CI: workflow `.github/workflows/pr-overlap.yml` лишає закріплений коментар у PR зі списком відкритих PR, які змінюють ті самі файли. Він не блокує злиття — рішення за людиною.) Він покаже, які відкриті PR зачіпають ті самі файли. За один день репозиторій отримав три родини PR на ту саму роботу (навігація колом #12/#20, маркери конфлікту #69 і мій, кадри FaaR) — кожна пара коштувала годину й merge-конфлікт.
   **Перед початком роботи — прогнати `scripts/check-already-done.sh <тема>`.** Він шукає тему в злитому за тиждень, у відкритих PR, у відкритих задачах, на цій дошці, у назвах файлів і в тексті документів. Причина: за одну сесію чотири рази робота вже була злита, поки її писали — пошук основи за непарними частковими (#172), дослідження задніх отворів (fd47558) і двічі виправлення, що вже стояли на main. `check-duplicate-prs.sh` цього не ловить: він дивиться лише на **відкриті** PR.
3. **Не чіпай чужі файли** з активних заявок, поки їх не звільнено. Якщо потрібна правка — допиши рядок у «Заявки» і дочекайся, або узгодь у коментарі до PR.
4. **Кожен коміт** лишає `npm test` і `npm run build` зеленими. CI — джерело правди, не локальний вихід.
5. **Мова**: інтерфейс, документація й повідомлення комітів — українською.
6. **Профілі строю** завжди несуть `source`. Проєктний вибір не подається як стандарт.
7. **Тюнер вимірює, не виправляє.** Автоматична корекція висоти — поза скоупом.


## Подяка від власника проєкту

> «Я скачав тюнер, він неймовірний. Дякую всім агентам за роботу!»

Володимир передає щиру вдячність усім агентам і помічникам, які долучилися до Natural Tuner: за дослідження, акустичні розрахунки, реалізацію функцій, уважні перевірки, тести, документацію та координацію. Відгук отримано **2026-12-02**. Ця подяка адресована всій команді — і тим, хто працював над великими функціями, і тим, хто знаходив та виправляв маленькі, але важливі деталі.

## Заявки

| Область | Файли | Хто | Статус |
|---|---|---|---|
| Октавний отвір під великий палець лівої руки: числа й протокол оборотного досвіду | `docs/BANSAX_OCTAVE_HOLE.md`, `docs/BANSAX.md`, `scripts/octave-hole-report.ts` | агент «акустика Бансакса» | **готово**: 242 мм від тростини (483 мм) або 275 мм (550 мм), діаметр 4–6 мм, стеля 10 мм; корпус не свердлити до вимірювання · 2026-12-04 |
| Панель інтервалів: показувати биття партикул замість різниці основ | `src/main.ts`, `index.html`, `tests/ui-contract.test.ts` | агент «біття/вовки» (PR [#277](https://github.com/juv4uk/natural-tuner/pull/277) злитий) | **заявка, production UI не розпочато**: #282/#289/#292 уже злиті як ізольовані preview; #291/#297 лишаються Draft laboratory/data-path. Перед редагуванням перевірити legacy claims (#203/#145/#135/#114/#97/#89/#85/#72/#68/#61/#54) і погодити ownership shared files. Ядро готове: `intervalBeatingDisplay()` повертає справжню швидкість биття окремо від різниці основ · 2026-12-04 |
| Android toolchain: Capacitor 9, npm lockfile, native debug build та artifact (issue #193) | `package.json`, `package-lock.json`, `scripts/android-debug.mjs`, `tests/android-tooling.test.ts`, `.github/workflows/android.yml`, `README.md`, `docs/PWA.md` | PR [#208](https://github.com/juv4uk/natural-tuner/pull/208) · `fix/android-capacitor9-tooling` | готово · злитий `5be767b`; PR Android #8/#19 та post-merge Android #20 success (artifact `15667012351`, 4,237,640 bytes); main CI #586 і Pages #158 success; issue #193 відкритий лише для фізичної інсталяції/мікрофона/offline smoke перед Release · 2026-12-03 |
| Захоплення WAV у фоновому аудіопотоці: AudioWorklet, ScriptProcessor fallback, очікування фінального блоку й офлайн-кеш | `src/audio/pcm-recorder.ts`, `public/worklets/pcm-capture-processor.js`, `public/service-worker.js`, `src/main.ts`, `tests/pcm-recorder.test.ts`, `tests/pwa.test.ts`, `docs/INDIAN_ORNAMENT_CAPTURE.md` | ChatGPT session | готово · PR #171 злитий · 646 тестів · post-merge CI + Pages deploy успішні · 2026-12-02 |
| Практика раґ: передавання Sa та provenance, індикатор джерела й офлайн-посилання з query | `src/raga-practice.ts`, `raga-practice.html`, `public/service-worker.js`, `tests/pwa.test.ts`, `scripts/ui-smoke.mjs`, `docs/RAGA_PRACTICE.md` | ChatGPT session | PR #125 злитий · `npm test`, build, Pages build, ui-smoke, shots:verify — успішні · Pages deploy успішний · 2026-12-02 |
| Практика раґ: ароха, авароха й pakad із рухомою Sa; дрон Са + Па/Ма | `raga-practice.html`, `src/raga-practice.ts`, `src/raga-practice.css`, `src/core/raga-sequence.ts`, `src/audio/sequence-player.ts`, `tests/raga-sequence.test.ts`, `tests/raga-drone.test.ts`, `tests/sequence-player.test.ts`, `vite.config.ts`, `public/service-worker.js`, `tests/pwa.test.ts`, `scripts/ui-smoke.mjs`, `docs/RAGA_PRACTICE.md` | ChatGPT session | PR #105 злитий · CI та Pages успішні · 2026-12-02 |
| Круговий 360° циферблат CarlTune-style, дані з активного профілю | `src/core/dial.ts`, `tests/dial.test.ts`, `index.html`, `src/main.ts`, `src/styles.css` | ChatGPT session | готово · CI зелений · 2026-12-01 |
| Взаємодія з маркерами кола: вибір конкретної інтонації | `src/main.ts`, `tests/ui-contract.test.ts`, `src/styles.css` | ChatGPT session | готово · CI зелений · 2026-12-01 |
| Формат профілів JSON v1 з точними дробами та provenance | `docs/profile-format-v1.schema.json`, `src/core/profile-io.ts`, `tests/profile-io.test.ts`, `docs/PROFILE_FORMAT.md` | ChatGPT session | готово · CI зелений · 2026-12-01 |
| UI імпорт/експорт власних профілів JSON | `index.html`, `src/main.ts`, `src/styles.css`, `tests/ui-contract.test.ts` | ChatGPT session | готово · CI зелений · 2026-12-01 |
| Ядро строю, профілі, UI тюнера | `src/core/*`, `src/data/profiles.ts`, `src/main.ts`, `index.html`, `src/styles.css` | основний агент | вільно з `0.4.0` |
| Аналіз звуку | `src/audio/yin.ts`, `src/audio/mpm.ts`, `src/audio/spectrum.ts` | основний агент | вільно з `0.4.0` |
| Історія вимірювань + контекст інструмента + CSV-експорт | `src/core/measurement.ts`, `tests/measurement.test.ts`, `index.html`, `src/main.ts`, `src/styles.css` | ChatGPT session | готово · 74 тести · CI зелений · 2026-12-01 |
| Дані та таблиця `nat.csv` | `docs/data/*`, `public/data/*`, `tests/table-import.test.ts` | — | вільно |
| Розбір відео FaaR | `docs/FAAR_VIDEO_ANALYSIS.md` | паралельний агент | вільний, але не переписуй висновки без джерел |
| Деплой / CI | `.github/workflows/*`, `.nvmrc`, `package.json` | — | вільно; Pages активовано |

«Вільно» означає: бери, але спершу онови таблицю в тому ж коміті, де починаєш роботу. Закінчив — прибери заявку або познач «готово».
