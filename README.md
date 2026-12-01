# Natural Tuner

Browser-based tuner for just intonation, harmonic relationships, and custom natural tuning profiles.

**Current status:** prototype `0.1.0`. The first profile is the project's working five-limit C-major profile with `C4 = 259.2 Hz` and reference `A4 = 432 Hz`.

## What works in 0.1.0

- Live microphone input in a modern browser.
- Fundamental-frequency estimate using YIN.
- Target-frequency display in Hz, rational ratio, and cents deviation.
- A working C-major profile with separate D4 positions at `10/9` (288 Hz) and `9/8` (291.6 Hz).
- A short in-session measurement log.
- Unit tests for ratios, cents, and basic pitch detection.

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

## Working tuning profile

The current profile is explicitly a project choice, not a claim that there is one universal just-intonation scale:

| Degree | Ratio to C4 | Frequency |
|---|---:|---:|
| C4 | 1/1 | 259.2 Hz |
| D4 low | 10/9 | 288 Hz |
| D4 high (alternative) | 9/8 | 291.6 Hz |
| E4 | 5/4 | 324 Hz |
| F4 | 4/3 | 345.6 Hz |
| G4 | 3/2 | 388.8 Hz |
| A4 | 5/3 | 432 Hz |
| B4 | 15/8 | 486 Hz |
| C5 | 2/1 | 518.4 Hz |

See [the tuning model](docs/TUNING_MODEL.md), [architecture](docs/ARCHITECTURE.md), and [the FaaR video analysis](docs/FAAR_VIDEO_ANALYSIS.md).

## Planned

- MPM and autocorrelation cross-checks.
- Harmonic spectrum and register diagnostics.
- Interval / beat comparison mode.
- User-defined tuning profiles and harmonic-context alternatives.
- Instrument and fingering measurement metadata.
- CSV/JSON export and offline PWA support.

## License

This repository uses the project's **ВОЛЬНІСТЬ** license text. Read [LICENSE](LICENSE). It is a custom project license, not an SPDX-standard license identifier; automated license scanners may classify it as `Other`.
