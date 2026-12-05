# Live audio visualisations

The live panel reuses the tuner's existing microphone capture and pitch tracker. It does not
create another `AudioContext`, `AnalyserNode`, or pitch detector.

## Pitch history on the dial

The dial overlays the canonical `RadialPitchHistory` trace on the same octave map as the live
needle. Angle represents measured pitch, radius represents age within a five-second window, and
segment colour records the target-relative deviation captured at that moment. A later target
change does not recolour earlier samples. Gaps over 180 ms and octave-index changes break the
path rather than drawing a misleading continuous line. The in-memory buffer is bounded and is
cleared when the microphone session resets or the dial origin changes. No samples are accepted
while the active profile has no valid C4 dial origin.

This view shows note movement and short-term stability; the circular PCM modes below show signal
shape. The two must not be interpreted as interchangeable measurements.

## Circular oscillogram

The selector exposes three distinct views of the same PCM snapshot:

- **Polar waveform** wraps the captured time window around a circle; sample amplitude changes the radius.
- **Phase-locked waveform** uses the current confident tracked fundamental and monotonic AudioContext time to keep a stable note stationary across adjacent PCM windows. It is unavailable while the tracker is unlocked.
- **Phase portrait** plots the current sample against a quarter-period-delayed sample.

DC removal and peak normalisation are display-only operations used to make shape visible at ordinary microphone levels. They do not change the tuner frequency estimate, tuning error, or harmonic-level readouts.

## Live spectrum analyzer

The production panel now renders the current frequency spectrum in the style of a studio analyser. The capture loop removes the PCM frame mean before one Hann-window FFT on each 30 ms analysis frame. That same `Spectrum` result feeds both the **Harmonics** table and the live graph; there is no second FFT or parallel spectral engine. For each 100 ms redraw, the live path keeps the **maximum magnitude per bin** across the analysed frames in that interval, preserving short attacks.

The horizontal axis is logarithmic from **20 Hz to 20 kHz**. The vertical axis is amplitude in **dBFS**, from 0 dBFS down to −100 dBFS. The curve is peak-picked into display-pixel buckets and filled translucently so narrow partials remain visible without averaging away their peaks. The gold 0 dBFS line is a digital full-scale reference; it is not a calibrated dB SPL reading. Vertical guides show the active tuning profile, while the confidently tracked fundamental and nearby partial peaks receive restrained markers. The graph clears when microphone analysis is reset.

The existing **Harmonics** table remains a separate per-frame partial analysis. The production graph is a live frequency snapshot, not a time-frequency waterfall and not another harmonic peak table. The canonical `src/core/spectrogram.ts` history renderer remains available to the experimental sound-view pages.

## Limits

This is a live visual aid, not a calibrated sound-level meter or a replacement for listening tests.
The circular phase-locked modes depend on a confident tracked fundamental; they do not fall back
to A4=440 Hz or to the selected tuning target. Browser fake-microphone checks are not physical
microphone acceptance, and mobile frame-rate/latency still need measurement on devices.

## Automated evidence

The dedicated `Live audio visualizations` workflow runs two complementary checks:

- `scripts/live-audio-visualizations-smoke.mjs` drives the existing capture path with Chromium's fake microphone tuned to the project's A4 = 432 Hz reference (with an 864 Hz second harmonic), checks that the measured fundamental is actually 432 Hz, then verifies the 20 Hz–20 kHz / dBFS live trace, silence handling, the three oscillogram modes, responsive layouts and Stop/reset behaviour.
- `npm run spectrogram:smoke` continues to test the canonical `computeSpectrum → pushSpectrum → renderSpectrogram` time-frequency renderer used by the experimental sound-view pages; it is not the production live spectrum graph.

Both checks are deterministic CI evidence. They are not a substitute for a physical instrument, desktop microphone or Android handset acceptance.

The live loop separates browser paint cadence from audio-analysis cadence: `requestAnimationFrame` reads PCM continuously, while the pitch/FFT analysis is throttled to a monotonic 30 ms gate. `analysisFrameCounter` advances only inside that gate; autocorrelation uses every second analysed frame and the live spectrum flushes its per-bin peak bucket on an independent 100 ms redraw clock. This preserves short attacks and keeps the graph advancing through silence without coupling it to pitch confidence or display refresh. `tests/ui-contract.test.ts` pins this contract.

## Reading the circular views

- **Polar waveform** unwraps the complete PCM window around the circle. It can show a signal without a pitch lock, but it does not identify the note.
- **Phase-locked waveform** folds the samples onto one period using the current confident tracker estimate and absolute capture time. A steady note should hold its shape and orientation across adjacent windows.
- **Phase portrait** plots a sample against a quarter-period-delayed sample. The delay is calculated from the actual capture sample rate, not an assumed 48 kHz.

All three circular views are peak-normalised for shape comparison. They intentionally do not distinguish octave: a 220 Hz and a 440 Hz tone can have the same one-period shape. Use the measured-pitch readout or the live pitch-history trace for note and octave information. With no confident pitch reading, phase-locked modes show no trace rather than inventing A4.

## Capture cadence and bounded work

The shared microphone path reads PCM once per animation frame. Pitch analysis is throttled to its existing analysis cadence; the live spectrum uses a 100 ms display clock that independently plots the most recent 100 ms peak bucket. Its geometry is bounded to the canvas width, with one point per display column. The experimental time-frequency history retains its own bounded 144-column raster in `src/core/spectrogram.ts`.

These are deterministic design limits, not device performance claims. A physical instrument, desktop microphone and Android handset still need manual acceptance for phase stability, audio-route lifecycle, latency and frame rate.

## Manual device acceptance before release

The automated checks above do not close these device gates. Record the device, browser/WebView version, capture sample rate, and result for each run:

1. Desktop microphone: test a steady 220 Hz tone, 440 Hz tone, a harmonic-rich instrument tone, silence, and a short note attack/release. Confirm the phase-locked trace remains stationary for a steady note and changes for a frequency drift.
2. Capture rates: repeat at the actual 44.1 kHz and 48 kHz paths where available. The phase portrait must use the active context sample rate.
3. Lifecycle: start, stop, deny permission, unplug/reconnect an input, switch audio device, background/foreground the page, and confirm that no stale trace or microphone track remains.
4. Android handset: repeat with a physical instrument and the built APK/WebView. Record sustained frame rate, visible latency, audio route and recovery after screen lock/unlock.
5. Interpretation: confirm the player understands that circular one-period views do not distinguish octaves and that the spectrogram brightness is frame-relative, not dBFS/SPL.

Release gate: keep this PR in Draft until the physical desktop and Android checks have recorded results. A successful fake-microphone run is necessary but not sufficient.
