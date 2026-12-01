# Natural Tuner

Browser-based tuner for just intonation, harmonic relationships, and custom natural tuning profiles.

**Current status:** prototype `0.2.0`. Reference pitch and interval system are independent: any profile can be resolved against `A4 = 415 / 432 / 440 / 442 Hz` or a custom value.

## What works in 0.2.0

- Live microphone input in a modern browser.
- Fundamental-frequency estimate using YIN, with octave-error correction and median smoothing.
- Automatic nearest-degree detection (with an octave-aware match) or manual target selection.
- Target frequency in Hz, exact rational ratio, and cents deviation.
- Deviation of every degree from twelve-tone equal temperament.
- Four profiles: 5-limit C major, Pythagorean C major, 5-limit A minor, 7-limit C major.
- Separate D4 positions at `10/9` (288 Hz) and `9/8` (291.6 Hz).
- Sustained reference tones: tonic, target, or both (to hear the beat rate).
- A short in-session measurement log.
- Unit tests for ratios, cents, profiles, note naming, and pitch detection.

## Run locally

Requirements: Node.js 26.13.1 and npm 11 (`nvm use` picks it up from `.nvmrc`).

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

## Tuning profiles

A profile stores ratios to its tonic plus an **anchor**: the ratio of `A4` to that tonic. The reference pitch therefore scales the whole profile without touching the intervals, and `A4` always lands exactly on the chosen reference.

| Profile | Tonic | Anchor `A4 : tonic` | Reference `A4` | Tonic frequency |
|---|---|---:|---:|---:|
| C-major · 5-limit | C4 | 5/3 | 432 Hz | 259.20 Hz |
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

See [the tuning model](docs/TUNING_MODEL.md), [architecture](docs/ARCHITECTURE.md), [the FaaR video analysis](docs/FAAR_VIDEO_ANALYSIS.md), and [the roadmap](docs/ROADMAP.md).

## Planned

- Harmonic spectrum panel: measured partials against `n × f0`.
- MPM and autocorrelation cross-checks.
- Interval / beat comparison mode and deviation tables.
- User-defined tuning profiles and harmonic-context alternatives.
- Instrument and fingering measurement metadata.
- CSV/JSON export and offline PWA support.

## License

This repository uses the project's **ВОЛЬНІСТЬ** license text. Read [LICENSE](LICENSE). It is a custom project license, not an SPDX-standard license identifier; automated license scanners may classify it as `Other`.
