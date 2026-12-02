# Компоненти pitch contour для індійської орнаментики

## Навіщо ще один аналізатор

`analyzeOrnamentTrace()` вже оцінює загальний напрям, локальні фази glide/hold, зміни напряму та кандидата на періодичну модуляцію. Новий `analyzePitchContourComponents()` додає інший рівень опису: стабільні ділянки висоти (constant-pitch notes, CPN) та локальні точки зміни напряму (stationary points, STA).

Це корисно для дослідження Carnatic gamaka: мелодична одиниця може залишатися одним swara, хоча її pitch contour проходить через кілька проміжних висот. Тому кожна локальна точка повороту не означає нову ноту в записаній мелодії.

## Що повертається

- **constantPitchNotes** — довгі ділянки, де локальна швидкість висоти перебуває нижче налаштованого порога; для кожної рахується медіанна частота, окремі offsets P05/P95 від медіани та їхня ширина `pitchSpreadCents`.
- **stationaryPoints** — локальні максимуми й мінімуми, де рух змінює напрям і має достатню prominence з обох боків.
- **gaps** — великі розриви між валідними вимірюваннями. Кожен такий розрив розділяє запис на сегменти; алгоритм не інтерполює через нього.
- **segmentIndex** — дозволяє не з'єднувати компоненти, отримані до та після пропуску даних.

CPN і STA — описові назви компонентів кривої, а не автоматична класифікація gamaka, meend, andolan чи конкретної раги.

## Наукова основа та межі перенесення

Venkatasubramanian et al. (2020), *Data-driven measurement of precision of components of pitch curves in Carnatic music*, запропонували розрізняти constant-pitch notes (CPNs) і stationary points (STAs), де pitch curve змінює напрям поза CPN. Їхня модель показала, що довгі CPN, короткі CPN та STA мають різний розподіл похибок інтонаційної точності. Ми запозичуємо саме ідею розділення компонентів, а не статистичні нормативи цієї роботи.

Narasimhan et al. (2023), *A continuous time model for Karnatic flute music synthesis*, окремо моделюють pitch contour, ваги гармонік та амплітудну огинаючу. Вони показують приклади, де одна записана swara містить складну траєкторію з кількома проміжними нотними висотами. Це важливе застереження: pitch-only аналіз не охоплює всю орнаментику. Для повнішої оцінки треба зберігати аудіо, спектральні ваги й амплітудний профіль.

Індійські музичні традиції не слід зводити до одного стилю. У Hindustani bansuri Pannalal Ghosh — важливий приклад вокально орієнтованого meend, ālāp і фразування. У Carnatic-практиці gamaka є центральною частиною виконання, з іншим набором технік і контекстом. Наш теноровий мундштук з одинарною тростиною не є ані бансурі, ані клапанним саксофоном; ці описи формують музичні питання, які ми перевіряємо на власному корпусі.

## Як працює реалізація в Natural Tuner

Початкові параметри є інженерними значеннями для першого тестування, а не універсальними межами індійської музики:

| Параметр | Початкове значення | Навіщо |
|---|---:|---|
| maxGapMs | 100 мс у UI | спільна абсолютна межа з фазовим аналізом; не дозволяє ізольованим кадрам маскувати пропуски |
| maxGapFactor | 3 | запасний відносний поріг, коли абсолютну межу не задано |
| medianFilterWindowSamples | 3 | прибрати одиничний стрибок pitch tracker |
| velocityWindowMs | 90 | оцінити локальну швидкість без щокадрової похідної |
| stationaryThresholdCentsPerSecond | 18 | поріг для кандидата CPN |
| minConstantPitchDurationMs | 120 | відкинути короткі випадкові уповільнення |
| minTurningPointProminenceCents | 12 | відкинути малі зворотні рухи, схожі на шум |
| turningPointWindowMs | 450 | оцінити висоту підходу/відходу біля повороту |

Параметри треба калібрувати на реальних записах Бансакса. Поточний Natural Tuner дістає pitch estimate приблизно раз на 30 мс у головному циклі, тому швидка форма жесту вже обмежена частотою та якістю цих оцінок. Для швидких gamaka потрібно окремо перевірити частоту оновлення та порівняти YIN, MPM і autocorrelation.

Важливе правило: алгоритм не має домальовувати дані між довгими пропусками. Якщо тростина зірвалася або pitch tracker втратив фундамент, це частина вимірювання, а не проміжок, який можна «виправити» інтерполяцією.

## Графік CPN/STA в застосунку

Панель «Орнаментика» накладає CPN-смуги та STA-маркери на той самий графік часу й центів, де показано виміряну траєкторію. Межі CPN не симетризуються: `pitchP05OffsetCents` та `pitchP95OffsetCents` проєктуються окремо від медіанної висоти. `pitchSpreadCents` залишається лише числовою шириною P95−P05. Це важливо для асиметричних розподілів стабільної ділянки.

CPN/STA та `analyzeOrnamentTrace()` отримують спільну абсолютну межу пропуску `DEFAULT_MAX_INTERPOLATION_GAP_MS = 100` мс. Жодна з ліній чи смуг не домальовує шлях крізь пропуск. Поряд із графіком є розгортний список CPN/STA: для CPN він показує медіанну частоту та незалежні P05/P95 offsets, для STA — час, частоту й prominence. Окремий розгортний список фаз показує часові межі glide/hold/gap та не приписує пропуску невідомий інтервал або швидкість.

## Технічний виклик

```ts
import { analyzePitchContourComponents } from './core/pitch-contour-components';
import { analyzeOrnamentTrace } from './core/ornament';

const trace = [
  { timeMs: 0, frequencyHz: 440 },
  { timeMs: 20, frequencyHz: 441 },
  { timeMs: 40, frequencyHz: 443 },
  { timeMs: 60, frequencyHz: 445 },
];

const shape = analyzePitchContourComponents(trace);
const motion = analyzeOrnamentTrace(trace);
console.log(shape.constantPitchNotes, shape.stationaryPoints, motion.phases);
```

У цій парі аналізаторів немає автоматичного висновку «це gamaka». Назву й музичну доречність визначають рага, фраза, виконавець і слухове оцінювання.

## Джерела

- V. Venkatasubramanian et al. (2020), [Data-driven measurement of precision of components of pitch curves in Carnatic music](https://doi.org/10.1121/10.0001313), *The Journal of the Acoustical Society of America*, 147, 3657–3666.
- R. Narasimhan et al. (2023), [A continuous time model for Karnatic flute music synthesis](https://doi.org/10.1080/23311916.2023.2251755), *Cogent Engineering*. Моделювання pitch contour, ваг гармонік та амплітудної огинаючої; джерело саме про крайову флейту, не тростинний корпус.
- Carl Clements (2011), [Tradition and Innovation in the Bānsurī Performance Style of Pannalal Ghosh](https://journal.iftawm.org/previous/vol1no2/clements/), *Analytical Approaches to World Music*.
- [Польовий протокол Бансакса](BANSAX_FIELD_STUDY.md) та [Indian Ornament Lab](INDIAN_ORNAMENT_LAB.md) у цьому репозиторії.

**Висновок:** вимірюємо компоненти pitch contour окремо від музичної назви жесту; не плутаємо довгі стабільні свара, короткі зупинки та точки зміни напряму.
