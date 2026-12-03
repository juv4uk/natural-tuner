# Агент 2 — технічний аудит єдиної PCM-осцилограми

Дата: 2026-12-03  
Координація: [Issue #253](https://github.com/juv4uk/natural-tuner/issues/253)

## Єдине джерело геометрії

У `main` уже існує `src/prototypes/circular-waveform.ts`. Цей модуль є **єдиним canonical renderer API** для трьох подань:

- `polarWaveform` — багатоперіодне часове PCM-вікно;
- `phaseLockedWaveform` — відображення за переданою опорною F0;
- `phasePortrait` — затриманий портрет `x[n]` проти `x[n+L]`.

У цьому PR не створюється друга реалізація цих трьох renderer-ів. Їхні вихідні точки й метрики (`traceMotion`, `radiusSpread`, `traceDistance`) залишаються в цьому canonical модулі.

## PCM та signal-processing шар

Новий `src/prototypes/circular-waveform-signals.ts` має іншу відповідальність і не повертає геометричні точки:

- детерміновані synthetic PCM сценарії;
- математично інтегрована фаза `φ(t)=2π∫f(τ)dτ`;
- reusable `Float32Array` frame generation;
- raw RMS, DC removal, AC RMS та peak normalisation;
- display-only rising-zero-crossing cycle extraction;
- DC-safe `foldConsistency`, `foldSmearCycles`, `maxWindowSecondsForSmear`.

Отже сигнал/conditioner і геометричний renderer мають окремі, однозначні контракти.

## Що робить лабораторія

`docs/prototypes/circular-waveform-lab.html` використовує один PCM snapshot для трьох режимів і викликає геометрію з canonical `src/prototypes/circular-waveform.ts`. Signal helpers беруться з `circular-waveform-signals.ts`.

Мікрофонний шлях — один bounded `AnalyserNode.getFloatTimeDomainData()` buffer. У лабораторії ручна опорна частота для phase-lock явно позначена як laboratory reference, а не як виміряний `trackedF0Hz`. Немає другого pitch detector. Для production майбутній frame contract розділяє `trackedF0Hz` і `targetF0Hz`; перша синхронізує реальну форму, друга служить лише для окремого відхилення від цілі.

Silence/low AC gate відпрацьовує перед малюванням: no-signal не перетворюється на «ідеальну ноту». Ненадійна або відсутня опора для locked/portrait дає unlocked, без fallback на A4=440.

## Технічні межі

- Нормалізований цикл не показує абсолютну ноту чи октаву; числовий readout та Mode A залишаються потрібними.
- `foldConsistency` — повторюваність PCM після згортки за наданою F0, не tuning verdict і не pitch detector.
- `traceDistance` є set-wise мірою для замкнених контурів; index-wise `traceMotion` не слід трактувати як загальну стабільність форми.
- Усі сценарні/Chromium перевірки синтетичні. Вони не є фізичним інструментальним записом, Android/iOS FPS/latency або accessibility acceptance.
- PR не змінює `index.html`, `src/main.ts`, `src/styles.css`, загальний `ci.yml`, YIN/MPM/AC чи production audio pipeline.

## Перевірки

На попередньому single-source predecessor #297 усі перевірки проходили: CI 5/5, browser lab smoke, PR overlap і Android debug APK. Цей consolidation PR повторно запускає ті самі перевірки після переходу на canonical renderer API; до їх завершення PR залишається Draft.
