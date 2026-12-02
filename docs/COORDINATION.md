# Координація робіт

Кілька агентів і людей можуть працювати в цьому репозиторії одночасно. Цей файл — спільна дошка, щоб не переписувати чуже.

## Правила

1. **Перед початком** — `git pull --rebase origin main`, потім перевір цей файл.
2. **Перед пушем** — знову `git pull --rebase origin main`; історія лінійна, force-push заборонено.
3. **Не чіпай чужі файли** з активних заявок, поки їх не звільнено. Якщо потрібна правка — допиши рядок у «Заявки» і дочекайся, або узгодь у коментарі до PR.
4. **Кожен коміт** лишає `npm test` і `npm run build` зеленими. CI — джерело правди, не локальний вихід.
5. **Мова**: інтерфейс, документація й повідомлення комітів — українською.
6. **Профілі строю** завжди несуть `source`. Проєктний вибір не подається як стандарт.
7. **Тюнер вимірює, не виправляє.** Автоматична корекція висоти — поза скоупом.

## Заявки

| Область | Файли | Хто | Статус |
|---|---|---|---|
| Круговий 360° циферблат CarlTune-style, дані з активного профілю | `src/core/dial.ts`, `tests/dial.test.ts`, `index.html`, `src/main.ts`, `src/styles.css` | ChatGPT session | готово · CI зелений · 2026-12-01 |
| Взаємодія з маркерами кола: вибір конкретної інтонації | `src/main.ts`, `tests/ui-contract.test.ts`, `src/styles.css` | ChatGPT session | готово · CI зелений · 2026-12-01 |
| Формат профілів JSON v1 з точними дробами та provenance | `docs/profile-format-v1.schema.json`, `src/core/profile-io.ts`, `tests/profile-io.test.ts`, `docs/PROFILE_FORMAT.md` | ChatGPT session | готово · CI зелений · 2026-12-01 |
| UI імпорт/експорт власних профілів JSON | `index.html`, `src/main.ts`, `src/styles.css`, `tests/ui-contract.test.ts` | ChatGPT session | готово · CI зелений · 2026-12-01 |
| Ядро строю, профілі, UI тюнера | `src/core/*`, `src/data/profiles.ts`, `src/main.ts`, `index.html`, `src/styles.css` | основний агент | вільно з `0.4.0` |
| Аналіз звуку | `src/audio/yin.ts`, `src/audio/mpm.ts`, `src/audio/spectrum.ts` | основний агент | вільно з `0.4.0` |
| Історія вимірювань + контекст інструмента + CSV-експорт | `src/core/measurement.ts`, `tests/measurement.test.ts`, `index.html`, `src/main.ts`, `src/styles.css` | ChatGPT session | готово · 74 тести · CI зелений · 2026-12-01 |
| Довільний імпорт CSV-таблиць + перевірка згоди таблиці з собою | `src/core/table-import.ts`, `tests/table-import.test.ts`, `index.html`, `src/main.ts`, `tests/ui-contract.test.ts`, `docs/data/README.md` | агент 2026-12-02 | готово · 155 тестів · build зелений · PR #7, #15 |
| Дані та таблиця `nat.csv` | `docs/data/*`, `public/data/*`, `tests/table-import.test.ts` | — | вільно |
| Розбір відео FaaR | `docs/FAAR_VIDEO_ANALYSIS.md` | паралельний агент | вільний, але не переписуй висновки без джерел |
| Порівняння інтервалів двох нот із точним ratio та биттям | `src/core/interval.ts`, `tests/interval.test.ts`, `index.html`, `src/main.ts`, `src/styles.css` | ChatGPT session | готово · 81 тест · CI зелений · 2026-12-01 |
| Акордовий аналіз: найнижча спільна гармоніка раціональних ступенів | `src/core/chord.ts`, `tests/chord.test.ts`, `index.html`, `src/main.ts`, `src/styles.css` | ChatGPT session | готово · 87 тестів · CI зелений · 2026-12-01 |
| Третій оцінювач висоти: autocorrelation vs YIN/MPM | `src/audio/autocorrelation.ts`, `tests/autocorrelation.test.ts`, `src/main.ts`, `index.html`, `src/styles.css`, `src/core/measurement.ts`, `tests/measurement.test.ts` | ChatGPT session | готово · 97 тестів · CI зелений · 2026-12-01 |
| PWA shell, manifest, icons, service worker та base-path CI | `public/manifest.webmanifest`, `public/service-worker.js`, `public/icons/*`, `src/main.ts`, `index.html`, `package.json`, `tests/pwa.test.ts`, `.github/workflows/ci.yml` | ChatGPT session | реалізовано · CI зелений · Pages успішно опубліковано 2026-12-02 · [сайт](https://juv4uk.github.io/natural-tuner/) |
| Перше ввімкнення Pages і публікація PWA 0.4.0 | GitHub Settings → Pages; `.github/workflows/deploy-pages.yml` | локальний агент / власник репо | готово · [issue #3 закрито](https://github.com/juv4uk/natural-tuner/issues/3) · deploy run 46905140476 success |
| Паспорт саксафона-бансурі в UI та Markdown | `index.html`, `src/styles.css`, `docs/SAXOPHONE_BANSURI.md`, `tests/saxophone-bansuri.test.ts` | ChatGPT session | готово · PR #5 злитий · 111 тестів · CI + Pages deploy успішні · 2026-12-02 |
| Акустична модель, контрольні розрахунки та протокол вимірювань саксафона-бансурі | `index.html`, `docs/SAXOPHONE_BANSURI.md`, `docs/SAXOPHONE_BANSURI_ACOUSTIC_METHOD.md`, `tests/saxophone-bansuri.test.ts` | ChatGPT session | готово · PR #9 злитий · PR CI run 46909937619 success · 2026-12-02 |
| Аналіз траєкторій висоти Indian Ornament Lab (meend glide, periodic modulation metrics) | `src/core/ornament.ts`, `tests/ornament.test.ts`, `docs/INDIAN_ORNAMENT_LAB.md` | ChatGPT session | готово · PR #18 злитий · CI run 46913254518 success · UI integration окремим етапом · 2026-12-02 |
| Індійська традиція, стиль Pannalal Ghosh, виконавські техніки та адаптація до тростинного гібрида | `docs/INDIAN_BANSURI_HYBRID_RESEARCH.md`, `docs/SAXOPHONE_BANSURI.md`, `index.html`, `tests/saxophone-bansuri.test.ts` | ChatGPT session | дослідження та виправлення джерельної точності в PR · 2026-12-02 |
| Android APK packaging / wrapper integration | Android-specific files to be declared by implementer | локальний агент | очікується handoff у [issue #6](https://github.com/juv4uk/natural-tuner/issues/6); не перетинатися з акустичним дослідженням |
| Доступність: озвучення висоти замість щокадрового aria-live, стан мікрофона, контрактні тести | `src/core/announce.ts`, `tests/announce.test.ts`, `index.html`, `src/styles.css`, `src/main.ts`, `tests/ui-contract.test.ts` | агент-помічник (сесія 2026-12-02) | у роботі |
| Скриншоти desktop/mobile і відтворювана перевірка циферблата | `scripts/screenshots.mjs`, `docs/SCREENSHOTS.md`, `docs/screenshots/*`, `package.json` | агент (поточна сесія) | готово · 131 тест · build зелений · 2026-12-02 |
| Деплой / CI | `.github/workflows/*`, `.nvmrc`, `package.json` | — | вільно; Pages активовано |

«Вільно» означає: бери, але спершу онови таблицю в тому ж коміті, де починаєш роботу. Закінчив — прибери заявку або познач «готово».

## Поточний стан

- Версія: `0.4.0`.
- Основна гілка містить squash merge commit `54aee44` (PR #9: уточнення акустичної моделі саксафона-бансурі); PR #2 та PR #5 також злиті.
- CI на `main`: успішні `npm ci`, `npm test`, `npm run build`, `npm run build:pages`.
- Блоки 1–2 (ядро строю, хроматика, FFT-гармоніки, MPM, біття) готові.
- Блок 3: історія/експорт вимірювань і профілів JSON готові; довільний CSV-імпорт ще відкритий.
- Блок 4: двонотне/триголосе порівняння й три оцінювачі готові. PWA shell та base-path build готові.
- GitHub Pages активовано; перший production deploy успішний у workflow run `46905140476`. Environment URL: `https://juv4uk.github.io/natural-tuner/`. Issue #3 закрито як завершене.
- Паспорт саксафона-бансурі доданий у PR #5 і злитий у `main` комітом `2f73f7e`; post-merge CI `46907932933` та Pages deploy `46907932905` успішні. Issue #4 закрито автоматично.
- Акустична методика доповнила паспорт: PR #9 злитий у `main` комітом `54aee44`; pull-request CI run `46909937619` успішно виконав `npm test`, `npm run build` та `npm run build:pages`. Результат окремого post-merge Pages deploy для цього коміту ще не перевірений.
- Для локального агента, який готує APK, створено handoff issue #6; пряма координація через Desktop Commander зараз недоступна, бо зареєстровані пристрої offline.
- Перший етап Indian Ornament Lab злитий через PR #18: чистий аналізатор pitch-trace і дев'ять тестових сценаріїв; UI/мікрофонна інтеграція ще не зроблені.
- Дослідження Pannalal Ghosh і індійських прикрас переноситься на актуальний main окремим PR; сьомий отвір описується за Clements (2011) як засіб уникати регістрового break у деяких фразах, а не як універсальний нижній нотний отвір.

## Як ділити великі задачі

- Один блок — один агент. Не починай блок 3, поки він не вільний у таблиці.
- Дрібні виправлення (друкарня, CSS, тест) не потребують заявки, але не мають перетинатися з активним блоком.
- Якщо два агенти неминуче редагують той самий файл — спершу розділіть його на менші модулі окремим комітом, потім працюйте паралельно.
