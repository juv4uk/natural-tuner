# Natural Tuner

**Natural Tuner — українська дослідницька платформа для вимірювання інтонації, вивчення музичних традицій і проєктування духових інструментів.** Це вже не лише тюнер: застосунок поєднує вимірювальні інструменти, музикологічні дані та акустично-конструкторські дослідження.

**Поточний стан:** прототип `0.4.0`. Референсна висота й система інтервалів незалежні: профіль можна розрахувати від `A4 = 415 / 432 / 440 / 442 Гц` або від довільного значення.

## Три шари проєкту

1. **Інструмент:** хроматичний тюнер, гармонічна панель, порівняння інтервалів і акордів, дрони, раґа-панель та Indian Ornament Lab для аналізу виміряних мелодичних прикрас.
2. **Музикологічні дані:** шруті, раґи, сарґам та профілі строю з джерелами. Розбіжності між школами й непевні твердження мають залишатися явними; опис традиції не підміняє вимірювання.
3. **Конструювання:** паспорт саксафона-бансурі, акустична методика та калькулятор отворів. Калькулятор наразі повертає акустичні координати моделі, а не готовий свердлильний шаблон для фізичного корпуса.

Ці шари пов'язані, але мають різний статус доказів: **вимір**, **джерельне твердження** та **модельна оцінка** не змішуються.

## Що реалізовано в 0.4.0

- Live microphone input in a modern browser.
- Fundamental-frequency estimate using YIN, with octave-error correction and median smoothing.
- Two independent cross-checks alongside YIN: MPM (NSDF) and normalized autocorrelation. Their deviations are shown against the YIN reading; neither silently replaces the primary stabilized estimate.
- Automatic nearest-degree detection (with an octave-aware match) or manual target selection.
- A warning when the played pitch is outside the active profile instead of a misleading cents value.
- Full 360° CarlTune-inspired octave dial: one revolution is C4 → C5, with note positions calculated from the active profile's actual frequencies rather than equal 12-TET spacing.
- Live radial pointer for the measured pitch; selected profile degree is highlighted independently.
- Alternative intonations remain separate markers (for example D4 10/9 and 9/8); octave-equivalent notes share a dial position.
- Click or keyboard-select an individual dial marker to lock its exact intonation; when a pitch class has octave duplicates, the nearest register is selected.
- Import custom tuning profiles from JSON v1 and export the active profile. Imported profiles remain in the current page session; export them to keep a portable copy.
- Target frequency in Hz, exact rational ratio, and cents deviation.
- Measured beat rate against the current target, and sustained reference tones (base note, target, or both).
- Two-note interval comparison: exact ratio B/A, signed cents, deviation from 12-TET, beat rate, and simultaneous playback.
- Three-voice chord harmonic convergence: exact lowest common overtone and the partial number contributed by each note; theoretical result is kept distinct from measured FFT amplitudes.
- Harmonic panel: measured partials against `n × f₀`, each with its own cents deviation and relative level.
- Frame-quality readout from the detector's periodicity.
- Deviation of every degree from twelve-tone equal temperament.
- Six profiles: 5-limit C major, C-based chromatic 5-limit, A-based chromatic 5-limit (from `docs/data/nat-tuning-table.csv`), Pythagorean C major, 5-limit A minor, 7-limit C major.
- Separate positions for alternative intonations (`10/9` vs `9/8`, `16/15` vs `25/24`, `45/32` vs `64/45`, `9/5` vs `16/9`).
- Installable PWA shell with offline caching for the app shell and local JS/CSS assets; first load requires network and GitHub Pages activation.
- A persistent local measurement history (up to 500 entries) with instrument, fingering, mouthpiece, reed, temperature, humidity, and notes.
- CSV export with exact target-ratio numerator/denominator, profile provenance, YIN/MPM/autocorrelation readings and periodicity, beat rate, and measurement conditions.
- A short in-session measurement log.
- Unit tests for ratios, cents, profiles, note naming, pitch detection, FFT partials, MPM/autocorrelation, CSV import, profile JSON round trips, measurement persistence/CSV serialization, full-circle dial geometry, exact interval comparison, chord harmonics, and UI contracts.

## PWA and GitHub Pages

See [PWA and offline mode](docs/PWA.md). The base-path build is checked by CI with `npm run build:pages`. The initial GitHub Pages publish needs the repository Pages source set to **GitHub Actions** once in Settings → Pages.

## PWA та GitHub Pages

PWA shell і service worker реалізовані; CI перевіряє звичайний production build і `npm run build:pages`. Перше відкриття потребує мережі, після успішного кешування оболонка доступна офлайн. Для першої публікації один раз встанови **Settings → Pages → Source → GitHub Actions**. Докладно: [docs/PWA.md](docs/PWA.md).

Очікувана адреса після успішного deploy: `https://juv4uk.github.io/natural-tuner/`.

## Run locally

Requirements: Node.js >=26. Development pins 26.13.1 in `.nvmrc`; npm 11 ships with that Node release and is not separately pinned. CI uses `node-version-file: .nvmrc` and `npm ci`.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite, allow microphone access, and select a target note. Microphone access requires `localhost` or HTTPS.

## Validate

```sh
npm test
npm run build
```

## Portable profile format

Tuning profiles can be exported/imported as exact-rational JSON v1. The format keeps numerator and denominator as positive reduced safe integers, stores provenance, and leaves the reference A4 frequency separate from interval ratios.

- [Format specification](docs/PROFILE_FORMAT.md)
- [JSON Schema](docs/profile-format-v1.schema.json)
- [Validated serializer/parser](src/core/profile-io.ts)

## Tuning profiles

A profile stores ratios to a **base note** (the ratio origin) plus an **anchor**: the ratio of `A4` to that base note. For a named scale the base note may be its tonic; for a reference table it can simply be the chosen starting point. The base note alone does not declare a musical key. Changing the reference pitch scales the whole profile without changing its interval ratios.

| Profile | Base note / ratio origin | Anchor `A4 : base` | Reference `A4` | Base frequency |
|---|---|---:|---:|---:|
| C-major · 5-limit | C4 | 5/3 | 432 Hz | 259.20 Hz |
| C-major · 5-limit, 12 degrees (chromatic) | C4 | 5/3 | 432 Hz | 259.20 Hz |
| A-starting chromatic · 5-limit, 12 positions (`nat.csv`) | A3 (table start) | 2/1 | 432 Hz | 216.00 Hz |
| C-major · 3-limit (Pythagorean) | C4 | 27/16 | 432 Hz | 256.00 Hz |
| A-minor · 5-limit | A3 | 2/1 | 432 Hz | 216.00 Hz |
| C-major · 7-limit | C4 | 5/3 | 432 Hz | 259.20 Hz |

### 5-limit C major at `A4 = 432 Hz`

| Degree | Ratio to C4 | Frequency | vs 12-TET |
|---|---:|---:|---:|
| C4 | 1/1 | 259.2 Hz | 0¢ |
| D4 · lower | 10/9 | 288 Hz | −17.60¢ |
| D4 · upper (alternative) | 9/8 | 291.6 Hz | +3.91¢ |
| E4 | 5/4 | 324 Hz | −13.69¢ |
| F4 | 4/3 | 345.6 Hz | −1.96¢ |
| G4 | 3/2 | 388.8 Hz | +1.96¢ |
| A4 | 5/3 | 432 Hz | −15.64¢ |
| B4 | 15/8 | 486 Hz | −11.73¢ |
| C5 | 2/1 | 518.4 Hz | 0¢ |

These are project profiles, not claims that one universal just-intonation scale exists. The last column shows the size of each pure interval compared with an equal-tempered semitone count; it is not the absolute deviation of a played note from `A4 = 432 Hz`.

### Chromatic 5-limit profile at `A4 = 432 Hz`

| Position | Ratio to C4 | Frequency | vs 12-TET |
|---|---:|---:|---:|
| C4 | 1/1 | 259.20 Hz | 0¢ |
| C♯4 | 16/15 | 276.48 Hz | +11.73¢ |
| C♯4 · alternative | 25/24 | 270.00 Hz | −29.33¢ |
| D4 · lower | 10/9 | 288.00 Hz | −17.60¢ |
| D4 · upper | 9/8 | 291.60 Hz | +3.91¢ |
| E♭4 | 6/5 | 311.04 Hz | +15.64¢ |
| E4 | 5/4 | 324.00 Hz | −13.69¢ |
| F4 | 4/3 | 345.60 Hz | −1.96¢ |
| F♯4 | 45/32 | 364.50 Hz | −9.78¢ |
| F♯4 · alternative | 64/45 | 368.64 Hz | +9.78¢ |
| G4 | 3/2 | 388.80 Hz | +1.96¢ |
| A♭4 | 8/5 | 414.72 Hz | +13.69¢ |
| A4 | 5/3 | 432.00 Hz | −15.64¢ |
| B♭4 | 9/5 | 466.56 Hz | +17.60¢ |
| B♭4 · alternative | 16/9 | 460.80 Hz | −3.91¢ |
| B4 | 15/8 | 486.00 Hz | −11.73¢ |
| C5 | 2/1 | 518.40 Hz | 0¢ |

With this profile every semitone has an exact rational position, so a chromatic passage is measured against a real interval rather than the nearest white key.

### A-starting chromatic table (`docs/data/nat-tuning-table.csv`)

The table is committed as data, not only embedded in code:

- canonical file: [`docs/data/nat-tuning-table.csv`](docs/data/nat-tuning-table.csv)
- served copy: [`public/data/nat-tuning-table.csv`](public/data/nat-tuning-table.csv) → `/data/nat-tuning-table.csv` in a build
- format and access notes: [`docs/data/README.md`](docs/data/README.md)
- raw URL for agents: `https://raw.githubusercontent.com/juv4uk/natural-tuner/main/docs/data/nat-tuning-table.csv`

The shipped table defines 12 chromatic positions over 10 octaves from `A0 = 27 Hz`, with `A4 = 432 Hz`. A is simply the first row and ratio origin chosen for this table; this does **not** make the table an A-minor scale. The same pitch collection could be re-expressed from C or another starting note by recalculating every ratio against that new base.

| Position | Ratio to A3 | Frequency (A3 octave) |
|---|---:|---:|
| A3 | 1/1 | 216.00 Hz |
| A♯3 | 25/24 | 225.00 Hz |
| B3 | 9/8 | 243.00 Hz |
| C4 | 6/5 | 259.20 Hz |
| C♯4 | 5/4 | 270.00 Hz |
| D4 | 4/3 | 288.00 Hz |
| D♯4 | 45/32 | 303.75 Hz |
| E4 | 3/2 | 324.00 Hz |
| F4 | 8/5 | 345.60 Hz |
| F♯4 | 5/3 | 360.00 Hz |
| G4 | 9/5 | 388.80 Hz |
| G♯4 | 15/8 | 405.00 Hz |
| A4 | 2/1 | 432.00 Hz |

This is a different enharmonic spelling from the C-starting chromatic profile, not a correction of it: here a sharp is usually `25/24` above its natural (`C♯4 = 270 Hz`), while the C-starting profile uses `16/15` (`C♯4 = 276.48 Hz`). The natural notes agree in both (`C4`, `D4`, `E4`, `F4`, `G4`, `A4`), so the difference is the chosen accidental. A is the table's coordinate origin, not a tonal-centre claim. The separate `A-minor · 5-limit` profile is the one that explicitly represents A minor. A test reads the CSV and checks every cell against the built profile.

## Індійська практика та саксафон-бансурі

- [Дослідження Hindustani bansuri та тростинного гібрида](docs/INDIAN_BANSURI_HYBRID_RESEARCH.md).
- [Indian Ornament Lab](docs/INDIAN_ORNAMENT_LAB.md): аналіз виміряної траєкторії висоти.
- [Захоплення траєкторій і CSV](docs/INDIAN_ORNAMENT_CAPTURE.md): межі буфера, пропуски даних, експорт і протокол запису.
- [Паспорт інструмента](docs/SAXOPHONE_BANSURI.md) та [акустична методика](docs/SAXOPHONE_BANSURI_ACOUSTIC_METHOD.md).
## Indian pitch-contour research

- [Indian Ornament Lab](docs/INDIAN_ORNAMENT_LAB.md): analysis of measured glides, holds and modulation.
- [DTW contour comparison](docs/INDIAN_CONTOUR_DTW.md): compare repeated meend/gamaka pitch curves while allowing bounded tempo variation.
- [Pitch-contour components](docs/INDIAN_CONTOUR_COMPONENTS.md): CPN/STA measurements for stable note regions and contour turning points.
- [Field study for the saxophone-bansuri](docs/SAXOPHONE_BANSURI_FIELD_STUDY.md): repeatable tests and Hindustani/Carnatic practice context.
See [the tuning model](docs/TUNING_MODEL.md), [architecture](docs/ARCHITECTURE.md), [the FaaR video analysis](docs/FAAR_VIDEO_ANALYSIS.md), [the roadmap](docs/ROADMAP.md), and [coordination notes](docs/COORDINATION.md).

## Planned

- Instrument-specific profiles with documented historical practice (for example, quarter-comma meantone for keyboard).
- A visible frame-quality threshold with an explicit “play more confidently” state instead of cents from an unstable frame.
- A recommended beat-rate workflow using headphones for the reference tone, to avoid speaker feedback and microphone mixing.
- Fingering metadata beyond the current reed/mouthpiece/temperature/humidity log.
- End-to-end Indian Ornament Lab capture and review: live pitch trace, source audio, raga context, and export.

## License

This repository uses the project's **ВОЛЬНІСТЬ** license text. Read [LICENSE](LICENSE). It is a custom project license, not an SPDX-standard license identifier; automated license scanners may classify it as `Other`.


## Android APK (Capacitor)

An Android wrapper was added at the owner's confirmed request. It packages the locally built web bundle in a Capacitor WebView; it does not depend on the hosted PWA at runtime. The debug build requires JDK 17+ and Android SDK:

```sh
npm run android:debug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`. Details: [docs/PWA.md](docs/PWA.md). The APK is debug-signed for sideloading only; a Play Store release needs a separate signing setup.
