# Готовність до релізу

Чекліст, який треба пройти перед кожним тегом. Нижче — результати для **0.6.0** (2026-12-04), зняті на `main` після останніх змін.

## 1. Версія

| Місце | Значення | Перевірено |
|---|---|---|
| `package.json` / `package-lock.json` | 0.6.0 | `verify-release-version.mjs` |
| `index.html` — шапка і футер | 0.6.0 | тест `release-version` |
| `android/app/build.gradle` — `versionName` | 0.6.0 | тест `android-tooling` |
| `android/app/build.gradle` — `versionCode` | 8 (було 7) | `verify-release-version.mjs` |
| `docs/ROADMAP.md`, `docs/COORDINATION.md` | 0.6.0 | вручну |

`node scripts/verify-release-version.mjs 0.6.0` → *«Android versionCode 8 > 7 (v0.5.5). Release version 0.6.0 is consistent across web and Android.»*

## 2. Код і збірка

| Перевірка | Результат |
|---|---|
| `npm test` | **1256 тестів, 131 файл** |
| `tsc --noEmit` | чисто |
| `npm run build` | 136,43 kB (gzip 43,14 kB) |
| `npm run build:pages` | у CI, зелено |

## 3. Прикладні перевірки (не юніт-тести)

| Перевірка | Що доводить | Результат |
|---|---|---|
| `offline:smoke` | застосунок відкривається без мережі на всіх сторінках | ✓ |
| `ui:smoke` | тюнер вантажиться, раґа відкривається, Sa рухає висоту, дрон і свара стартують, мобільне компонування вміщається | ✓ |
| `journey:smoke` | зіграний meend доходить до мікрофона, аналізатора й графіка | ✓ |
| `pitch:accuracy` | наскрізне коло «мікрофон → число на екрані» | ✓ 0,1 / 0,3 / 0,1 ¢ |
| `ui:bansax-analysis` | порівняння факторів у лабораторії Бансакса | ✓ |
| `sound-views:smoke` | усі три подання малюються на живому сигналі | ✓ |
| `spectrogram:smoke` | тон у правильному рядку | ✓ |
| `shots:verify` | циферблат приймається на кожному в'юпорті | ✓ |

## 4. Релізний конвеєр

Логіку `release.yml` перевірено локально, без публікації:

- `node scripts/verify-release-version.mjs 0.6.0` — приймає;
- `node scripts/verify-release-version.mjs 0.5.9` — **відхиляє** (так і має бути);
- витяг нотаток `awk` за заголовком `## 0.6.0 — …` дає 32 рядки, `test -s` проходить.

Тобто реліз не впаде на останньому кроці через порожні нотатки чи невідповідність версії.

## 5. CI на `main`

Одинадцять послідовних зелених прогонів `CI` (06:58 → 12:53). Джоби: `verify`, `ui-smoke`, `pitch-accuracy`, `journey-smoke`, `dial-acceptance`, `bansax-analysis-smoke`, `offline-smoke`.

## 6. Що лишається за людиною

1. **Тег `v0.6.0` і публікація Release** — не робилося. Версія й конвеєр готові.
2. **Приймання на реальному пристрої.** Усі перевірки вище йдуть через фальшивий мікрофон Chromium і headless-браузер. Вони доводять ланцюг, але не фізику: реальний мікрофон, акустика приміщення й Android-пристрій лишаються неперевіреними. Це той самий пункт, що записано в нотатках 0.5.5 і досі не закритий.
3. **Atlas лишається прототипом** (`prototypes/atlas.html`) і не є production-екраном — це рішення, а не недогляд.

## 7. Відома нестабільність

`ui:smoke` у моєму середовищі один раз із двох упав на захопленні мікрофона Бансакса («YIN 0/21 кадрів»), на повторі пройшов. У CI — 11 зелених прогонів поспіль, тобто це локальна особливість Chromium, а не дефект застосунку. Якщо колись повториться в CI — дивитися на час старту захоплення, як це було з `pitch:accuracy`.

## Як повторити

```bash
npm ci
npm test && npx tsc --noEmit && npm run build
npm run offline:smoke && npm run sound-views:smoke && npm run spectrogram:smoke
npm run pitch:accuracy && npm run journey:smoke && npm run ui:smoke
npm run ui:bansax-analysis && npm run shots:verify
node scripts/verify-release-version.mjs 0.6.0
```
