# Natural Tuner — Visualization UX prototype (Agent 4)

Standalone, dependency-free UX shell for comparing independent visualization modes. Open `index.html` directly in a modern browser; it does not request microphone permission and does not load network resources.

## Modes

- **Історія висоти** — pitch over time on the existing octave-circle geometry; substyles: line, points, fading ribbon.
- **Осцилограма** — waveform built from synthetic audio samples; substyles: polar waveform, phase-locked single period, circular phase portrait.
- **Утримання** — share of valid time inside a cents tolerance.
- **Вібрато** — depth in cents and rate in Hz; slow trend is labelled separately.
- **Гармоніки** — relative harmonic amplitudes; F₀ remains a separate readout.

The scenario selector is shared and retained while changing modes. The settings panel only exposes controls relevant to the selected mode. The visualizations remain separate rather than being stacked into one overloaded plot.

## Validation

The prototype was exercised in headless Chromium with Playwright. Twenty-four checks passed, including all mode/submode combinations, eleven deterministic scenarios, gap/octave handling, keyboard tab navigation, and responsive widths from 320 to 1440 CSS pixels. The live browser check uses synthetic data only; it does not measure real-phone microphone performance.

The interactive page and styles are local files; no external libraries or network resources are required. Representative screenshots are provided separately with the review artifacts.
