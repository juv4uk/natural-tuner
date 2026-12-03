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
