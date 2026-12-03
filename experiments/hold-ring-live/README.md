# Live hold-ring integration slice

Цей ізольований стенд перевіряє перший інтеграційний крок із #262 без редагування головного екрана.

## Що підключено

- Це **ізольований мікрофонний YIN spike**, не підключення до production pitch tracker: сторінка створює окремий `AudioContext`/`AnalyserNode` і викликає наявну функцію `detectPitchYin` із src/audio/yin.ts; другого алгоритму детекції не реалізує.
- Сирі YIN-оцінки згладжуються медіаною п'яти кадрів; окреме octave-folding навмисно не застосовується, щоб не приховувати реальний стрибок на октаву. Назва ноти береться через nearestEqualTemperedPitch із src/core/notes.ts **з фіксованим лабораторним reference A4=440 Hz (12-TET)**. Це лише демонстраційний note label, не active tuning profile й не production octave-stabilization.
- HoldRingSession перетворює прийняті виміри frequencyHz + targetFrequencyHz + confidence + performance.now() у PitchSample. Він не аналізує PCM і не оцінює висоту.
- holdRingState, holdRingGeometry та holdRingArcPath повторно використовуються з src/core/visual-modes.ts (#262).
- Дуга малюється першою, нотові точки й підписи — поверх неї. У центрі лишаються нота, частота й центи.
- При відсутності впевненого YIN-кадру нові точки не додаються; після 250 мс кільце переходить у silent. Коротка історія має явний warming.

## Запуск

    npm install
    npm run dev

Відкрити http://localhost:5173/experiments/hold-ring-live/, дозволити мікрофон і програти стабільну ноту. Для перевірки без музичного інструмента можна подати чистий тестовий тон через системний loopback/audio routing.

## Acceptance для ручної перевірки

1. При 320 CSS px сторінка не має горизонтального прокручування; мітки, дуга і центральний readout не обрізаються.
2. На desktop і вузькому mobile дуга лишається за note markers, мітки читаються.
3. Одна свіжа точка не створює повного кільця; під час накопичення перших 3 секунд показується warming.
4. За стабільної ноти дуга заповнюється; при відхиленні понад обраний tolerance зменшується.
5. Після зупинки/втрати сигналу не пізніше ніж за 250 мс стан переходить у silent; старе значення не подається як поточне.
6. Зміна target очищає попередню історію; зміна tolerance переоцінює наявну історію.

## Межі доказу

Unit tests перевіряють адаптер часу/частоти та відмовостійкість. Сам HTML є Vite browser prototype; цей PR не змінює index.html, src/main.ts, src/styles.css і не переносить UI в production. Фізичний Android/iOS FPS, мікрофонний тракт конкретного пристрою та TalkBack/VoiceOver потребують окремої перевірки.

## Координація після злиття layout preview

Станом на 2026-12-03 responsive layout/screenshot harness із #282 уже злитий у `main` комітом `51b97b918cd5559599c1d02157b8b9c78b5e28b0`. Отже зовнішня геометрія, доступний текстовий статус, cadence regression і шість responsive viewport тепер доступні в основній гілці.

Цей PR лишається **окремим mic/YIN лабораторним spike**. Його незалежний `AudioContext`/`AnalyserNode` потрібен тільки для експерименту з реальним входом у цій лабораторній сторінці; цей шлях не слід переносити в production. Майбутній production renderer має споживати вже прийнятий та octave-stabilized результат чинного tracker із `main.ts`, ціль активного профілю, confidence і monotonic timestamp, передаючи їх у `HoldRingSession`. Не створювати другий YIN/median/octave pipeline.

Злиття #282 не звільняє автоматично production ownership для `index.html`, `src/main.ts`, `src/styles.css`. До production PR потрібна окрема узгоджена передача цих файлів і ручне microphone/device acceptance.


## Автоматична перевірка synthetic microphone

Окремий GitHub Actions workflow `.github/workflows/hold-ring-live-mic-smoke.yml` подає детермінований 440 Hz PCM/WAV у Chromium через fake-capture device. Він перевіряє відкриття `getUserMedia`, появу впевненої YIN-оцінки, A4 readout, target change (від'ємні cents відносно 445 Hz), stop/silent state та керування мікрофоном на desktop і 320 CSS px. PNG зберігаються в Actions artifact.

Це автоматична перевірка **синтетичного browser input**, не реальний інструмент/мікрофон і не фізичний Android acceptance. Для production readiness усе ще потрібні ручні desktop/device тести з реальним сигналом, перевірка octave transition та TalkBack/VoiceOver.
