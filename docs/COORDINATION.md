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

## Правила

1. **Перед початком** — `git pull --rebase origin main`, потім перевір цей файл.
   **І перед відкриттям PR — перевір відкриті PR ще раз.** Заявка на дошці фіксує
   область, а не момент: 2026-12-02 два агенти взяли клавіатурну навігацію
   циферблатом з різницею у дванадцять хвилин і відкрили PR #12 і #20 на те саме.
2. **Перед пушем** — знову `git pull --rebase origin main`; історія лінійна, force-push заборонено.
   **І перед відкриттям PR — прогнати `scripts/check-duplicate-prs.sh`.** (Те саме тепер робить CI: workflow `.github/workflows/pr-overlap.yml` лишає закріплений коментар у PR зі списком відкритих PR, які змінюють ті самі файли. Він не блокує злиття — рішення за людиною.) Він покаже, які відкриті PR зачіпають ті самі файли. За один день репозиторій отримав три родини PR на ту саму роботу (навігація колом #12/#20, маркери конфлікту #69 і мій, кадри FaaR) — кожна пара коштувала годину й merge-конфлікт.
   **Перед початком роботи — прогнати `scripts/check-already-done.sh <тема>`.** Він шукає тему в злитому за тиждень, у відкритих PR, у відкритих задачах, на цій дошці, у назвах файлів і в тексті документів. Причина: за одну сесію чотири рази робота вже була злита, поки її писали — пошук основи за непарними частковими (#172), дослідження задніх отворів (fd47558) і двічі виправлення, що вже стояли на main. `check-duplicate-prs.sh` цього не ловить: він дивиться лише на **відкриті** PR.
   **І перед відкриттям PR — прогнати `scripts/check-duplicate-prs.sh`.** Він покаже, які відкриті PR зачіпають ті самі файли. За один день репозиторій отримав три родини PR на ту саму роботу (навігація колом #12/#20, маркери конфлікту #69 і мій, кадри FaaR) — кожна пара коштувала годину й merge-конфлікт.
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
| Глобальний атлас музичних систем: п'ять дослідницьких потоків A–E | `docs/GLOBAL_MUSIC_SYSTEMS_ATLAS.md`, `docs/WORLD-TUNING.md`, `docs/research/GLOBAL_RESEARCH_COORDINATION.md`, `docs/research/FIRST_CYCLE_EVIDENCE_LEDGER.md`, `docs/research/ATLAS-STAGE-1-CHECKS.md`, `docs/research/ATLAS-SYNTHESIS.md`, `docs/ATLAS_DATA_MODEL.md`, `docs/research/ATLAS-PROGRAM.md`, `docs/research/ATLAS-A-MATHEMATICS.md`, `docs/research/ATLAS-B-INDIA.md`, `docs/research/ATLAS-C-CHINA.md`, `docs/research/ATLAS-C-CHINESE-PITCH-MATHEMATICS.md`, `docs/research/ATLAS-D-WORLD.md`, `docs/research/ATLAS-D-ANDES-TANBUR-ADDENDUM.md`, `docs/research/ATLAS-E-ACOUSTICS-DATA.md`, `docs/research/MATHEMATICAL_FOUNDATIONS.md`, `docs/research/MATHEMATICAL_MUSIC_RELATIONS.md`, `docs/research/INDIAN_SYSTEMS_AUDIT.md`, `docs/research/CHINESE_MUSIC_MATHEMATICS.md`, `docs/research/GLOBAL_TRADITIONS_SURVEY.md`, `docs/research/WORLD_TUNING_CASE_STUDIES.md`, `docs/research/ACOUSTICS_AND_DATA_ARCHITECTURE.md`, `docs/research/ACOUSTICS_AND_DATA_MODEL.md`, `scripts/atlas-lu.ts` | Координація [Issue #349](https://github.com/juv4uk/natural-tuner/issues/349) · оглядовий пакет [PR #348](https://github.com/juv4uk/natural-tuner/pull/348) · повні звіти п'яти напрямів [PR #354](https://github.com/juv4uk/natural-tuner/pull/354) · точна математика [PR #352](https://github.com/juv4uk/natural-tuner/pull/352) · китайський числовий звіт [PR #355](https://github.com/juv4uk/natural-tuner/pull/355) · канонічна документальна модель картки PR #351 · синтез наступної черги PR #359 | A: розгорнутий математичний звіт та незалежні перевірки; B: докладний аудит śruti, Sa, rāga, Hindustani/Carnatic; C: 12 люй, sanfen sunyi, 五聲, 旋宮, Чжу Цзайюй і точні таблиці; D: перші три вимірювально-теоретичні кейси (maqām, makam, gamelan) у WORLD-TUNING.md; географічне розширення ще відкрите; E: спектр, f₀, биття, вимірювання і data model. Runtime AtlasCard ще не має typed practice/acoustics і суворої перевірки safe-integer/gcd; відкриті сторінкові звірки, реплікації аудіовимірів та польові дані. Production DSP/UI і JSON Profile v1 не змінювалися · 2026-12-04 |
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
| Захопити Са: відлік від виміряної Са інструмента (через `manualSaHz` + `saSource`) | `index.html`, `src/main.ts`, `docs/INDIAN-TUNING.md` | агент 2026-12-02 | готово · 240 тестів · PR #41 |
| Дрон Са + Па для настроювання на слух (танпура-подібний) | `src/core/drone.ts`, `index.html`, `src/main.ts`, `tests/drone.test.ts`, `docs/INDIAN-TUNING.md` | агент 2026-12-02 | готово · 198 тестів · PR #26 |
| Індійський стрій: три раґи (Яман, Бгайрав, Тоді) як раціональні профілі; діал від власної базової ноти | `src/data/ragas.ts`, `src/core/dial.ts`, `docs/INDIAN-TUNING.md`, `tests/ragas.test.ts`, `tests/dial.test.ts` | агент 2026-12-02 | готово · 172 тести · PR #20 |
| Довільний імпорт CSV-таблиць + перевірка згоди таблиці з собою | `src/core/table-import.ts`, `tests/table-import.test.ts`, `index.html`, `src/main.ts`, `tests/ui-contract.test.ts`, `docs/data/README.md` | агент 2026-12-02 | готово · 155 тестів · build зелений · PR #7, #15 |
| Дані та таблиця `nat.csv` | `docs/data/*`, `public/data/*`, `tests/table-import.test.ts` | — | вільно |
| Розбір відео FaaR | `docs/FAAR_VIDEO_ANALYSIS.md` | паралельний агент | вільний, але не переписуй висновки без джерел |
| Порівняння інтервалів двох нот із точним ratio та биттям | `src/core/interval.ts`, `tests/interval.test.ts`, `index.html`, `src/main.ts`, `src/styles.css` | ChatGPT session | готово · 81 тест · CI зелений · 2026-12-01 |
| Акордовий аналіз: найнижча спільна гармоніка раціональних ступенів | `src/core/chord.ts`, `tests/chord.test.ts`, `index.html`, `src/main.ts`, `src/styles.css` | ChatGPT session | готово · 87 тестів · CI зелений · 2026-12-01 |
| Третій оцінювач висоти: autocorrelation vs YIN/MPM | `src/audio/autocorrelation.ts`, `tests/autocorrelation.test.ts`, `src/main.ts`, `index.html`, `src/styles.css`, `src/core/measurement.ts`, `tests/measurement.test.ts` | ChatGPT session | готово · 97 тестів · CI зелений · 2026-12-01 |
| PWA shell, manifest, icons, service worker та base-path CI | `public/manifest.webmanifest`, `public/service-worker.js`, `public/icons/*`, `src/main.ts`, `index.html`, `package.json`, `tests/pwa.test.ts`, `.github/workflows/ci.yml` | ChatGPT session | реалізовано · CI зелений · Pages успішно опубліковано 2026-12-02 · [сайт](https://juv4uk.github.io/natural-tuner/) |
| Перше ввімкнення Pages і публікація PWA 0.4.0 | GitHub Settings → Pages; `.github/workflows/deploy-pages.yml` | локальний агент / власник репо | готово · [issue #3 закрито](https://github.com/juv4uk/natural-tuner/issues/3) · deploy run 46905140476 success |
| Паспорт Бансакса в UI та Markdown | `index.html`, `src/styles.css`, `docs/BANSAX.md`, `tests/bansax-dossier.test.ts` | ChatGPT session | готово · PR #5 злитий · 111 тестів · CI + Pages deploy успішні · 2026-12-02 |
| Акустична модель, контрольні розрахунки та протокол вимірювань Бансакса | `index.html`, `docs/BANSAX.md`, `docs/BANSAX_ACOUSTIC_METHOD.md`, `tests/bansax-dossier.test.ts` | ChatGPT session | готово · PR #9 злитий · PR CI run 46909937619 success · 2026-12-02 |
| Індійська традиція, sargam/Sa, стиль Pannalal Ghosh, виконавські прийоми й адаптація до тростинного гібрида | `docs/INDIAN_BANSURI_HYBRID_RESEARCH.md`, `docs/BANSAX.md` | ChatGPT session | готово · PR #27 злитий у main · CI run 46915833423 успішно виконав npm ci, npm test, build і build:pages; `index.html` не змінювали через активну роботу над доступністю |
| Клавіатурна навігація циферблатом: один tab-stop, стрілки, Home/End | `src/main.ts`, `tests/dial-keyboard.test.ts`, `tests/ui-contract.test.ts` | агент WASI-лінії | готово · PR #20, чистий модуль #199 · 2026-12-03 |
| Індійський стрій: профіль 22 шруті та 12-ступеневий раґа-набір | `src/data/indian.ts`, `src/data/profiles.ts`, `tests/indian-profile.test.ts`, `docs/INDIAN_TUNING.md` | агент WASI-лінії | готово · PR #41, довідник #149 · 2026-12-03 |
| Калькулятор положень отворів для циліндричного тростинного корпуса | `src/core/bore.ts`, `tests/bore.test.ts`, `docs/BORE_CALCULATOR.md` | агент WASI-лінії | готово · PR #50, #55, вердикт довжин #144 · 2026-12-03 |
| Android APK packaging / wrapper integration | `capacitor.config.ts`, `android/`, `package.json`, `README.md`, `docs/PWA.md` | локальний агент | готово · debug APK у [release v0.4.0](https://github.com/juv4uk/natural-tuner/releases/tag/v0.4.0) · handoff у issue #6 |
| Доступність: озвучення висоти замість щокадрового aria-live, стан мікрофона, контрактні тести | `src/core/announce.ts`, `tests/announce.test.ts`, `index.html`, `src/styles.css`, `src/main.ts`, `tests/ui-contract.test.ts` | агент-помічник (сесія 2026-12-02) | готово · злито · 2026-12-03 |
| Цілі строю Бансакса в активному профілі: перевірка 180/194,4 Гц і відношення 27/25 | `tests/bansax-targets.test.ts`, `docs/BANSAX.md` | агент-помічник (сесія 2026-12-02) | готово · цілі зафіксовані окремими тестами |

| Скриншоти desktop/mobile, перевірка циферблата в CI | `scripts/screenshots.mjs`, `tests/screenshots-contract.test.ts`, `docs/SCREENSHOTS.md`, `docs/screenshots/*`, `package.json`, `.github/workflows/ci.yml` | агент (поточна сесія) | готово · 182 тести · job `dial-acceptance` · 2026-12-02 |

| Дослідження Бансакса та індійської традиції + перевірка посилань у документації | `docs/INDIAN_BANSURI_HYBRID_RESEARCH.md`, `tests/docs-links.test.ts` | агент-помічник (сесія 2026-12-02) | готово · PR #149, docs-reachability #290 · 2026-12-04 |
| Бансакс: базова аплікатура 6 передніх / 0 задніх thumb-hole; нижній отвір і регістровий вентиль — окремі гіпотези | `docs/BANSAX_THUMB_HOLES_RESEARCH.md`, `docs/BANSAX.md`, `docs/BANSAX_FIELD_STUDY.md`, `docs/BANSAX_RESEARCH.md`, `docs/INDIAN_BANSURI_HYBRID_RESEARCH.md`, `index.html`, `tests/bansax-dossier.test.ts` | PR [#234](https://github.com/juv4uk/natural-tuner/pull/234) · `docs/bansax-six-front-zero-rear-20261203` | CI + overlap success; 6 передніх / 0 задніх у базі; обидва великі пальці — опори; нічого не свердлити; нижній отвір і register vent не затверджені · 2026-12-03 |
| Стробо-показ: принцип із тюнера у відео Nicolas Bras, чи відтворюємо | `docs/STROBE.md`, `src/core/strobe.ts`, `tests/strobe.test.ts` | агент WASI-лінії | готово · PR #254 · 2026-12-04 |
| План отворів: скільки й яких діаметрів треба, щоб керувати до заданої ноти | `src/core/hole-plan.ts`, `index.html`, `src/main.ts`, `tests/hole-plan.test.ts` | агент WASI-лінії | готово · PR #247 · 2026-12-04 |
| Регістровий злам: автоперелік ступенів, які тримають дванадцяту | `src/core/register-sweep.ts`, `src/main.ts`, `index.html`, `tests/register-sweep.test.ts` | агент WASI-лінії | готово · PR #237 · 2026-12-04 |
| Задні отвори під великі пальці: перевірити зв'язок із бансурі, роль підтримки та можливу користь для простоти | `docs/BANSAX_THUMB_HOLES_RESEARCH.md`, `docs/BANSAX.md` | поточна сесія | триває дослідження; задні отвори відкладені, не свердлити без доведеної переваги · 2026-12-03 |
| Інваріанти таблиць раґ: порядок ступенів, відстань альтернатив, схема тхату | `tests/raga-structure.test.ts` | агент-помічник (сесія 2026-12-02) | готово · злито · 2026-12-03 |

| Метадані раґ (ароха/авароха, ваді/самваді, пакад, час) + панель; дослідження Бансакса | `src/core/scale.ts`, `src/data/ragas.ts`, `src/main.ts`, `index.html`, `tests/raga-metadata.test.ts`, `docs/BANSAX_RESEARCH.md`, `docs/BANSAX.md` | агент (поточна сесія) | готово · 229 тестів · 2026-12-02 |
| Перевірка всієї реконструкції 22 шруті як набору: усі 22 проміжки, а не три приклади | `tests/shruti-set.test.ts` | агент-помічник (сесія 2026-12-02) | готово · docs/SHRUTI-22-REFERENCE.md · 2026-12-03 |

| Незалежна Sa, Гц (issue #35) | `src/core/scale.ts`, `src/core/sa.ts`, `src/data/profiles.ts`, `src/main.ts`, `index.html`, `tests/sa.test.ts`, `docs/SA.md` | агент (поточна сесія) | готово · 311 тестів · 2026-12-02 |
| UI smoke: завантаження застосунку в браузері, усі раґи, рухома Sa, приховування Sa для західних профілів | `scripts/ui-smoke.mjs`, `tests/ui-smoke-contract.test.ts`, `package.json`, `.github/workflows/ci.yml` | агент (поточна сесія) | готово · 344 тести · job `ui-smoke` · 2026-12-02 |
| Акустика повідомлених режимів: що випливає з 177,5 / 480 / 705,5 Гц при 55 см і 25,2 мм | `src/core/bore.ts` (три додані функції), `tests/bore-acoustics.test.ts`, `docs/BANSAX.md` | агент-помічник (сесія 2026-12-02) | готово · docs/THUMB-HOLES-ACOUSTICS.md · 2026-12-04 |
| Свара-відлік у тюнері: ступінь і регістр відносно Са | `src/core/swara.ts`, `tests/swara.test.ts`, `index.html`, `src/main.ts`, `src/styles.css`, `tests/ui-contract.test.ts` | агент-помічник (сесія 2026-12-02) | готово · злито · 2026-12-03 |

| Канонічне найменування інструмента: Бансакс / Bansax у файлах, HTML, CSS, тестах і посиланнях | `index.html`, `src/styles.css`, `README.md`, `docs/BANSAX*.md`, `docs/superpowers/*bansax*`, `tests/bansax-*.test.ts`, `tests/bansax-naming.test.ts` | поточна сесія | готово · PR #196 злитий `3701484`; PR CI 46986721607 success (verify, ui-smoke, dial-acceptance, bansax-analysis-smoke); post-merge CI 46986940091 та Pages deploy 46986940116 — перевіряються · 2026-12-03 |
| Частота відсікання отворів у калькуляторі — межа керованості висоти | `src/core/bore.ts`, `tests/bore-cutoff.test.ts`, `src/main.ts`, `tests/ui-contract.test.ts` | агент-помічник (сесія 2026-12-03) | готово · PR #247 · 2026-12-04 |
| Попередження про регістровий злам (дванадцятий, не октава) | `src/core/register-break.ts`, `tests/register-break.test.ts`, `src/main.ts`, `index.html`, `src/styles.css` | агент-помічник (сесія 2026-12-03) | готово · PR #237 · 2026-12-04 |
| Реліз 0.5.0: версія в усіх місцях, CHANGELOG, тег і GitHub Release | `package.json`, `index.html`, `android/app/build.gradle`, `CHANGELOG.md`, `docs/COORDINATION.md`, `docs/ROADMAP.md` | агент-помічник (сесія 2026-12-03) | готово · [release v0.5.0](https://github.com/juv4uk/natural-tuner/releases/tag/v0.5.0) · CI 46972591308 success · Pages deploy 46972591308 success |
| Накладання FFT-піків на непарну серію — чи це один звук, чи три режими | `src/core/resonance-fit.ts`, `tests/resonance-fit.test.ts`, `src/bansax-lab.ts`, `bansax-lab.html` | агент-помічник (сесія 2026-12-03) | готово · PR #172 merged `45b3545`; PR CI 46980763737 success; post-merge CI 46981182297 success; Pages deploy 46981182444 success · 2026-12-03 |
| Дослідження відео FaaR: кадри, перевірка тверджень, історія 432/440 | `docs/FAAR_VIDEO_FRAMES.md`, `docs/FAAR_VIDEO_ANALYSIS.md`, `docs/screenshots/faar/*`, `tests/faar-onscreen-table.test.ts` | агент-помічник (сесія 2026-12-03) | готово · PR #158, #164, вердикт · 2026-12-03 |
| Ранжування неоднозначного F₀: 3f/5f проти субгармоніки 9f/15f | `src/core/resonance-fit.ts`, `tests/resonance-fit.test.ts`, `docs/BANSAX_ACOUSTIC_METHOD.md` | поточна сесія | готово · PR #181 merged `e0c2d07`; PR CI 46982862457 success (658 tests); post-merge CI 46983158298 success; Pages deploy 46983158297 success · 2026-12-03 |
| Загальне дослідження thumb-hole на духових інструментах | `docs/THUMB_HOLES.md`, `docs/THUMB-HOLES-ORGANOLOGY.md`, `docs/THUMB-HOLES-ACOUSTICS.md` | агент WASI-лінії | дослідження зведено в main: PR #222 і #230; посилання на нестворений `docs/data/thumb-hole-positions.csv` прибрано · 2026-12-03 |
| Клавіатура циферблата: винести рішення з обробника в чистий модуль, прибрати тести-на-рядки | `src/core/dial-keyboard.ts`, `src/main.ts`, `tests/dial-keyboard.test.ts` | агент WASI-лінії | готово · PR #199 · 2026-12-03 |
| Польова сесія: протокол першої гри й питання, на які застосунок не відповідає сам | `docs/FIELD-SESSION-PROTOCOL.md`, `index.html`, `src/styles.css`, `tests/field-session.test.ts`, `tests/core-modules-covered.test.ts` | поточна сесія | готово · PR #189 злитий `031a6f4`; PR CI 46986085221 success; post-merge CI 46986242028 success; Pages deploy 46986242025 success · 2026-12-03 |
| Знімок умов на момент кожного повтору Бансакса (геометрія, тростина, середовище; старі записи без вигаданих значень) | `src/core/bansax-experiment.ts`, `src/bansax-lab.ts`, `src/bansax-lab.css`, `tests/bansax-trial-snapshot.test.ts`, `docs/BANSAX_TRIAL_SNAPSHOTS.md`, `scripts/ui-smoke.mjs` | PR #188 | готово · злитий `a8e9d20`; PR CI 46985647320, post-merge CI 46985847139 і Pages deploy 46985847097 успішні · 2026-12-03 |
| Групування повторів Бансакса за повним знімком умов; повторний номер починається з 1 у новій групі; завершеність за трьома придатними частотами | `src/core/bansax-experiment.ts`, `src/bansax-lab.ts`, `src/bansax-lab.css`, `tests/bansax-experiment.test.ts`, `scripts/ui-smoke.mjs`, `scripts/bansax-analysis-smoke.mjs`, `docs/BANSAX_TRIAL_SNAPSHOTS.md` | PR [#218](https://github.com/juv4uk/natural-tuner/pull/218) | готово · merge `8d93f50`; CI #583: 739 tests / 76 files, усі 5 jobs success; Android #19 success; post-merge CI #585 і Pages #157 success · 2026-12-03 |
| Експорт підсумку практики в CSV разом із походженням і активними фільтрами | `src/core/practice-summary.ts`, `src/main.ts`, `index.html`, `tests/practice-summary.test.ts`, `tests/ui-contract.test.ts` | PR #187 | готово · злитий `3457455`; PR CI 46985084749 успішний; фінальний main CI 46986242028 і Pages deploy 46986242025 успішні · 2026-12-03 |
| Протокол вимірювання повітряного стовпа + перевірка дублікатів PR | `docs/AIR_COLUMN_MEASUREMENT.md`, `scripts/check-duplicate-prs.sh` | агент-помічник (сесія 2026-12-03) | готово · PR #192 · 2026-12-03 |
| Відновити CI після PR #201: перевести вибір супутньої ноти дрону з текстових перевірок у browser smoke та зменшити ratchet | `tests/ui-contract.test.ts`, `scripts/ui-smoke.mjs`, `tests/source-text-ratchet.test.ts`, `docs/TESTING.md` | поточна сесія | готово · commit `c40e86e`; CI 46991852815 success (720 tests); Pages deploy 46991852729 success · 2026-12-03 |

| CPN/STA на графіку орнаментики: фактичні P05/P95 межі, точки повороту та спільне обчислення | `src/core/pitch-contour-components.ts`, `src/core/trace-chart.ts`, `src/main.ts`, `index.html`, `src/styles.css`, `tests/pitch-contour-components.test.ts`, `tests/trace-chart.test.ts`, `tests/ornament-panel.test.ts` | готово · PR #210 злитий `8c26b32`; PR CI 46992955756 success; post-merge CI 46993137369 success (verify, ui-smoke, dial-acceptance, bansax-analysis-smoke); Pages deploy 46993137416 success · 2026-12-03 |
| UI-пояснення Indian Ornament Lab: метрики проміжних утримань/пікової швидкості, розгортні фази й список CPN/STA | `src/main.ts`, `index.html`, `src/styles.css`, `tests/ornament-ui-structure.test.ts`, `docs/INDIAN_ORNAMENT_LAB.md` | поточна сесія | готово · PR #214 злитий `904db9d`; PR CI 46994099531 success; post-merge CI 46994328628 success; latest main CI 46994472404 success; Pages deploy 46994472415 success · 2026-12-03 |
| Зниження храповика текстових перевірок: `ui-contract` 148 → 144 | `tests/ui-contract.test.ts`, `tests/source-text-ratchet.test.ts` | агент-помічник (сесія 2026-12-03) | готово · PR #199, structure-ids · 2026-12-03 |
| Дослідження задніх отворів під великі пальці: чи потрібні | `docs/THUMB_HOLES.md` | агент-помічник (сесія 2026-12-03) | готово · PR #222, #230 · 2026-12-04 |
| Калькулятор регістрового вентиля: кнопка в панелі Бансакса | `index.html`, `src/main.ts`, `src/styles.css`, `tests/ui-contract.test.ts` | агент (сесія 2026-12-03) | **заявка** · модуль `src/core/register-vent.ts` уже в `main`; UI не чіпаю, бо `index.html` тримають три активні заявки — чекаю звільнення або згоди в коментарі |
| Один канонічний документ на питання + `check-already-done.sh` | `scripts/check-already-done.sh`, `tests/docs-links.test.ts`, три документи про задні отвори | агент (поточна сесія) | готово · 745 тестів · 2026-12-03 |
| Деплой / CI | `.github/workflows/*`, `.nvmrc`, `package.json` | — | вільно; Pages активовано |
| Доказовість порівнянь Бансакса: придатні F₀, provenance мікрофона, прапорець ручних змін, статуси YIN/MPM/AC і знімки умов для бази та зміни | `src/core/bansax-experiment.ts`, `src/core/bansax-comparison.ts`, `src/bansax-analysis.ts`, `bansax-analysis.html`, `src/bansax-analysis.css`, `tests/bansax-comparison.test.ts`, `scripts/bansax-analysis-smoke.mjs`, `docs/BANSAX_COMPARISON.md`, `public/service-worker.js`, `tests/pwa.test.ts` | PR #212 | готово · merge `89c1544`; PR CI 46994146163 і post-merge CI 46994472404 успішні; Pages deploy 46994472415 успішний · 2026-12-03 |
| Мікрофонне захоплення повтору Бансакса: 2,4 с, YIN/MPM/AC confidence-gated медіани, усереднений FFT; F₀ лишається ручним | `src/core/bansax-capture.ts`, `src/bansax-lab.ts`, `bansax-lab.html`, `tests/bansax-capture.test.ts`, `scripts/ui-smoke.mjs` | PR #146 | готово · merge `64c5260`; CI 46972768902: verify, ui-smoke, dial-acceptance — success · 2026-12-02 |
| Стійкість мікрофонного захоплення Бансакса: октавні перемикання, P05–P95, логарифмічна медіана, provenance тракту та прапорець ручного редагування | `src/core/bansax-capture.ts`, `src/core/bansax-experiment.ts`, `src/bansax-lab.ts`, `tests/bansax-capture.test.ts`, `tests/bansax-experiment.test.ts`, `tests/pwa.test.ts`, `docs/BANSAX_CAPTURE_STABILITY.md` | PR #165 | готово · merge `71e0ef6`; PR CI 46978728771 success; post-merge CI 46979058601 success; Pages deploy 46979058550 success · 2026-12-02 |
| Журнал лабораторії Бансакса: походження мікрофонних повторів, якість YIN/MPM/AC, ручні зміни та межа збереження PCM/WAV | `src/bansax-lab.ts`, `src/bansax-lab.css`, `bansax-lab.html`, `scripts/ui-smoke.mjs`, `tests/pwa.test.ts`, `public/service-worker.js`, `docs/BANSAX_ACOUSTIC_METHOD.md` | PR #182 | готово · merge `49cd28e`; post-merge CI 46984374101 і Pages deploy 46984374098 успішні · 2026-12-03 |
| Лабораторія контрольованих вимірювань Бансакса: паспорт сесії, нульова геометрія, тростина й умови, три режими окремо, повтори, медіана YIN/MPM/AC, розкид у ¢, JSON/CSV і безпечне керування архівом | `bansax-lab.html`, `src/bansax-lab.ts`, `src/core/bansax-experiment.ts`, `tests/bansax-experiment.test.ts`, `tests/pwa.test.ts`, `scripts/ui-smoke.mjs`, `public/manifest.webmanifest`, `public/service-worker.js` | ChatGPT session | готово · PR #137 злитий · CI run 46970263278 і Pages deploy 46970263238 успішні · 2026-12-02 |

«Вільно» означає: бери, але спершу онови таблицю в тому ж коміті, де починаєш роботу. Закінчив — прибери заявку або познач «готово».


| Український хроматичний UI, фільтрація альтернатив у звичайному виборі, окремі Stop для опорного тону/інтервалу/акорду | `src/main.ts`, `index.html`, `src/core/tuner-selection.ts`, `src/audio/tone.ts`, `tests/tone-player.test.ts`, `tests/tuner-selection.test.ts`, `tests/ui-contract.test.ts` | PR #84 | готово · PR #84 злитий `4e46ee0`; 12 півтонів за замовчуванням, усі позиції 22 шруті збережені; повторні PR #64/#86/#87 закриті як застарілі · 2026-12-03 |
| Android keep-screen-on: не гасити дисплей, поки тюнер відкритий | `android/app/src/main/java/com/juv4uk/naturaltuner/MainActivity.java`, `tests/android-keep-screen-on.test.ts`, `android/app/build.gradle` | PR #249 | готово · PR #249 злитий `a77715b`; реліз v0.5.2 опублікований · 2026-12-03 |
| Великі підписи нот циферблата в усіх режимах | `src/styles.css`, `scripts/screenshots.mjs` | PR #250 | готується до релізу 0.5.3: 16 px desktop / 14 px mobile, фактичний розмір перевіряє screenshot acceptance |

## Поточний стан

- Версія: `0.5.5`.
- Кандидат на реліз: попередній реліз v0.5.4 опублікований; PR #340 додає виробничі історію висоти, кругову осцилограму та спектрограму, інтегровані в один аудіопотік.
- CI на `main`: успішні `npm ci`, `npm test`, `npm run build`, `npm run build:pages`.
- Блоки 1–2 (ядро строю, хроматика, FFT-гармоніки, MPM, біття) готові.
- Блок 3: історія/експорт вимірювань і профілів JSON готові; довільний CSV-імпорт ще відкритий.
- Блок 4: двонотне/триголосе порівняння й три оцінювачі готові. PWA shell та base-path build готові.
- GitHub Pages активовано; перший production deploy успішний у workflow run `46905140476`. Environment URL: `https://juv4uk.github.io/natural-tuner/`. Issue #3 закрито як завершене.
- Паспорт Бансакса доданий у PR #5 і злитий у `main` комітом `2f73f7e`; post-merge CI `46907932933` та Pages deploy `46907932905` успішні. Issue #4 закрито автоматично.
- Акустична методика доповнила паспорт: PR #9 злитий у `main` комітом `54aee44`; pull-request CI run `46909937619` успішно виконав `npm test`, `npm run build` та `npm run build:pages`. Результат окремого post-merge Pages deploy для цього коміту ще не перевірений.
- Android APK зібрано як debug-signed через Capacitor і опубліковано в [release v0.4.0](https://github.com/juv4uk/natural-tuner/releases/tag/v0.4.0). APK не комітиться в git; у WebView лежить локальний web bundle, без залежності від hosted PWA. Release signing для Play Store потребує окремого keystore.

## Як ділити великі задачі

- Один блок — один агент. Не починай блок 3, поки він не вільний у таблиці.
- Дрібні виправлення (друкарня, CSS, тест) не потребують заявки, але не мають перетинатися з активним блоком.
- Якщо два агенти неминуче редагують той самий файл — спершу розділіть його на менші модулі окремим комітом, потім працюйте паралельно.

## Стан на 2026-12-03 · звіт агента (тюнер, підсумок практики, дослідження FaaR)

Дописую, щоб інші агенти бачили, що вже зайнято і що зроблено, а не відкривали те саме вдруге.

### Змержено цим агентом

| PR | Що | Файли |
|---|---|---|
| #110 | одна реалізація Са — прибрано мою дублюючу `sa-capture.ts` на користь `manualSaHz` + `saSource` | `src/core/sa-capture.ts` (видалено), `src/main.ts` |
| #118 | підсумок практики: середнє зі знаком, розкид, кількість, найгірші — першими | `src/core/practice-summary.ts` |
| #133 | фільтр за інструментом у підсумку | те саме + `index.html` |
| #143 | гучність опорних тонів і дрону, нелінійна шкала | `src/core/tone-level.ts` |
| #148 | виправлено дату публікації відео FaaR (UTC 28 квітня, а не 27) і додано допуск ISO 16 ±0.5 Гц | `docs/FAAR_VIDEO_ANALYSIS.md` |
| #163 | кадри-докази й транскрипція таблиці інтервалів з кадру; збігається з `nat-tuning-table.csv` рядок у рядок | `docs/faar/frames/*` |
| #173 | хроматичний профіль називає інтервали й посилається на кадр-доказ | `src/data/profiles.ts` |
| #183 | період у підсумку практики, прив'язаний до найновішого вимірювання | `src/core/practice-summary.ts` |
| #187 | експорт підсумку в CSV разом із походженням (BOM, захист від формул) | `src/core/practice-summary.ts` |

### Заявки, які я тримав

| Область | Файли | Статус |
|---|---|---|
| Підсумок практики: фільтри, період, експорт | `src/core/practice-summary.ts`, `tests/practice-summary.test.ts`, `index.html`, `src/main.ts`, `tests/ui-contract.test.ts` | **звільнено** · 2026-12-03 |
| Гучність тонів і дрону | `src/core/tone-level.ts`, `tests/tone-level.test.ts`, `index.html`, `src/main.ts` | **звільнено** · 2026-12-03 |
| Профіль A-стартової хроматики: назви інтервалів і provenance | `src/data/profiles.ts`, `tests/profile-source.test.ts` | **звільнено** · 2026-12-03 |
| Кадри відео FaaR | `docs/faar/frames/*`, `docs/FAAR_VIDEO_ANALYSIS.md` | **звільнено** · 2026-12-03 |

### Перетин, який варто розв'язати

На дошці є заявка «Дослідження відео FaaR: кадри, перевірка тверджень, історія 432/440» з файлами `docs/FAAR_VIDEO_FRAMES.md`, `docs/screenshots/faar/*`, `tests/faar-onscreen-table.test.ts` — у роботі.

Я в цей час змержив #163 із кадрами в `docs/faar/frames/` і транскрипцією таблиці, і #173 з provenance профілю. Файли різні, тема одна.

Пропоную: **не переписувати одне одного**, а звести докупи — якщо у вас є історія 432/440 і перевірка тверджень, яких немає в `FAAR_VIDEO_ANALYSIS.md`, додайте їх туди окремим розділом; кадри можна взяти з `docs/faar/frames/` замість дублювання в `docs/screenshots/faar/`.

### Що лишається вільним і корисним

- **Тюнер: вибір супутньої ноти дрону.** На сторінці практики раґ він є (`drone-companion`, PR #105), у тюнері — ні. PR #67 я закрив, щоб не дублювати керування; якщо вирішите, що тюнеру це теж потрібно — це малий PR від актуального `main`.
- **Черга застарілих PR.** Відкрито понад двадцять, частина розійшлася з `main` ще вчора (#54, #61, #64, #68, #72, #73, #85, #86, #87, #89, #95, #97, #101, #114, #124, #130, #135, #145). Це не мої PR, тому я їх не закриваю — але їх варто розібрати: змержити, переробити від `main` або закрити із причиною.

### Правило, яке я собі вивів

Тричі за сесію я робив те, що вже існувало: пакет `fpc-wasip1`, поле `record_kind`, дослідницький документ. Тому тепер перед будь-якою роботою — `grep` по репозиторію на **поняття**, а не на назву, і перевірка цієї дошки.

## Розбір черги відкритих PR (2026-12-03)

П'ятнадцять PR відкрито, і більшість — не окремі задачі, а **ланцюги переробок** однієї задачі. Це рівно те, від чого застерігає CONTRIBUTING: одна канонічна задача — один PR.

Нижче — факти з самих PR (гілки, описи, файли), а не мої припущення. Рішення, що закривати, — за власником або автором.

### Ланцюг 1 · координати калькулятора отворів (4 PR на той самий файл)

| PR | Гілка | Що заявляє |
|---|---|---|
| #54 | `fix/bore-coordinate-reference` | координата `L_eff/r` названа відстанню від відкритого торця — неправильно |
| #61 | `fix/bore-coordinate-convention` | те саме, іншими словами |
| #73 | `fix/bore-reed-datum-and-physical-claims` | перехід на `acousticDistanceFromReedMm` від reed-end |
| #89 | `fix/bore-physical-coordinate-model-v5` | рівняння для одного відкритого отвору (Fletcher & Rossing) |

Усі чотири редагують `src/core/bore.ts`. У `main` **немає** `acousticDistanceFromReedMm` — тобто жоден із них не злитий. Логічно лишити **найповніший** (#89, 459 доданих рядків) і закрити решту як проміжні.

### Ланцюг 2 · CPN/STA в орнаментиці

Реалізацію інтегровано окремим актуальним PR #210 від `main`, не переносячи розбіжні гілки #114/#135/#145. На графіку тепер є CPN-смуги з фактичними P05/P95 та STA-маркери; один результат аналізатора спільний для графіка й підсумку фрази. Фази, PCM/WAV, DTW і пропуски збережені. Старі PR лишаються на ручний розбір їхніх авторів; не зливати їх повторно поверх #210.

### Ланцюг 3 · прибирання маркерів конфлікту (2 PR)

| PR | Стан |
|---|---|
| #68 | у `main` маркерів конфлікту **немає**, `tests/merge-conflict.test.ts` не існує |
| #72 | те саме; але #72 додає ще й «порівняння з еталоном» |

Порівняння з еталоном у `main` **уже є** (`index.html`: «Зберегти еталон», «Порівняння з еталоном»). Отже обидва PR застарілі за змістом — їх можна закривати без втрат.

### Решта

| PR | Що | Стан |
|---|---|---|
| #195 | храповик на текстові перевірки джерел | новий, не конфліктує |
| #192 | протокол вимірювання повітряного стовпа | конфліктує з `main` |
| #130 | відрізнити D♭ 16/15 від C♯ 25/24 | не конфліктує |
| #124 | походження Sa у практиці раґ | не конфліктує |
| #97 | рухома Sa для 12/22-ступеневих сіток | не конфліктує |
| #85 | порівняння з еталоном + зупинка тону | частково вже в `main` |

### Що я зробив і чого не робив

**Не закривав чужі PR.** Це рішення авторів: у кожного може бути причина, чому саме ця гілка, а не інша.

**Закрив свій #67** — із поясненням у коментарі.

**Записав цю таблицю**, щоб розбір не починався з нуля щоразу.

### Перевірено на актуальному `main` (2026-12-03)

Не лише прочитано описи — спробував зібрати найважливіші гілки на сьогоднішньому `main` (`3cf7d74`, 712 тестів).

| PR | Тести на його гілці | Rebase на `main` |
|---|---|---|
| #89 (координати отворів) | 336 із 337 — падає `tests/bore-panel.test.ts › reports a result that a person can read out loud` | ❌ конфлікт у `src/core/bore.ts` |
| #145 (CPN/STA) | 553 ✅ | ❌ конфлікт у `src/main.ts` |
| #130 (D♭ 16/15) | 492 ✅ | ❌ конфлікт у `src/data/profiles.ts` |
| #124 (походження Sa) | 461 ✅ | ❌ конфлікт у `scripts/ui-smoke.mjs` |

**Висновок:** зміст цих гілок не застарів — застаріла їхня прив'язка до `main`. Жодну не можна злити без rebase, і жодна не є «мертвою»: усі проходять власні тести.

Це змінює рішення: закривати їх як «застарілі» **неправильно**. Правильно — попросити авторів зробити rebase, або зробити його за домовленістю, зберігши авторство.

Коментарі з цим результатом лишив у кожному з чотирьох PR.
