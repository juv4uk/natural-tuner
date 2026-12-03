# Hold-ring responsive integration preview

Ця гілка — ізольований screenshot/UX harness для core hold-ring із merged PR #262. Вона **не інтегрує** режим у production екран і не змінює основні UI-файли.

## Що перевіряє

- Викликає реальні функції з src/core/visual-modes.ts: VISUAL_SCENARIOS, scenarioSamples, holdRingState, holdRingGeometry та holdRingArcPath.
- Малює зовнішню часово-зважену дугу, поточний маркер і внутрішнє кільце серії.
- Тримає у центрі постійний відлік ноти, F0 та cents.
- Перевіряє геометрію компактного readout: у viewBox 360 його цільовий радіус — 72; streak ring використовує radius 96 і максимальну товщину 48, тому його внутрішня межа торкається readout-safe boundary, а не заходить під текст.
- Дає пройти всі 11 узгоджених сценаріїв, включно з короткою атакою, octave jump і справжнім dropout.
- Має layout для desktop, mobile і вузьких 320 CSS px; враховує prefers-reduced-motion.

## Запуск

1. Встановити залежності через npm ci.
2. Запустити npm run dev.
3. Відкрити /experiments/hold-ring-responsive-preview/index.html на локальному Vite server.
4. Перевірити viewport 1280×800, 390×844 і 320×700.
5. Переконатися, що note/F0/cents читаються, SVG не обрізається, marker ticks лишаються видимими, а центральний readout не перекриває внутрішнє кільце.

## Критерії приймання

- Stable 440: 100% і повна дуга (два SVG arc сегменти).
- Transient attack: warming, не помилкове довготривале holding.
- Dropout: після 250 ms без свіжого виміру — silent; пауза не додає in-tune часу.
- Однакова часова історія на 20 Hz та 50 Hz дає ту саму дугу.
- Статус ноти, F0 та cents лишається доступним при кожному сценарії.
- 320 px не має горизонтального overflow.

## Межі

Це synthetic preview, не live microphone adapter і не вимірювання physical mobile FPS. Readout radius 72 — перевірювана пропозиція компактної режимної композиції; поточний production .dial-center лишається 70% desktop / 72% narrow viewport і перекриє більшість історичного сліду, доки UI власники не погодять окрему зміну композиції. TalkBack/NVDA і реальний Android/iOS screenshot review потребують окремого пристрою/браузера.

## Файли

- experiments/hold-ring-responsive-preview/index.html
- experiments/hold-ring-responsive-preview/README.md
- tests/hold-ring-responsive-preview.test.ts
