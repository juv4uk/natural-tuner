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

## Spectrogram

The capture loop removes the PCM frame mean before one Hann-window FFT on each 30 ms analysis frame. That single `Spectrum` result is shared by the Harmonics table and the canonical `src/core/spectrogram.ts` history; no second FFT or parallel spectral engine is started. For each 100 ms display column, the live path keeps the **maximum magnitude per bin** across the analysed frames in that interval. This preserves short attacks instead of letting a later quiet frame average them away. If every frame in the interval is silent/unavailable, the history writes an empty column so time continues to move. The horizontal axis is time (newest at the right); the vertical axis is logarithmic frequency from 65 to 2,000 Hz. Colour represents level relative to the strongest in-range bin in each frame (0 dB at that peak), not absolute dBFS or dB SPL. The history is bounded to 144 frames and is cleared when microphone analysis is reset.

The existing **Harmonics** table remains a separate per-frame partial analysis. A spectrogram is a time-frequency history, not another harmonic peak table.

## Limits

This is a live visual aid, not a calibrated sound-level meter or a replacement for listening tests.
The circular phase-locked modes depend on a confident tracked fundamental; they do not fall back
to A4=440 Hz or to the selected tuning target. Browser fake-microphone checks are not physical
microphone acceptance, and mobile frame-rate/latency still need measurement on devices.

## Automated evidence

The dedicated `Live audio visualizations` workflow runs two complementary checks:

- `scripts/live-audio-visualizations-smoke.mjs` drives the existing capture path with Chromium's fake microphone tuned to the project's A4 = 432 Hz reference (with an 864 Hz second harmonic), checks that the measured fundamental is actually 432 Hz, then verifies silence handling, the three oscillogram modes, visible spectrogram history, responsive layouts and Stop/reset behaviour.
- `npm run spectrogram:smoke` feeds synthetic 432/864 Hz spectra through the canonical `computeSpectrum → pushSpectrum → renderSpectrogram` path and writes a PNG proof alongside the browser screenshots.

Both checks are deterministic CI evidence. They are not a substitute for a physical instrument, desktop microphone or Android handset acceptance.

The live loop separates browser paint cadence from audio-analysis cadence: `requestAnimationFrame` reads PCM continuously, while the pitch/FFT analysis is throttled to a monotonic 30 ms gate. `analysisFrameCounter` advances only inside that gate; autocorrelation uses every second analysed frame and the spectrogram flushes its per-bin peak bucket on an independent 100 ms clock. This preserves short attacks and advances through silence without coupling the waterfall to pitch confidence or display refresh. `tests/ui-contract.test.ts` pins this contract.

## Reading the circular views

- **Polar waveform** unwraps the complete PCM window around the circle. It can show a signal without a pitch lock, but it does not identify the note.
- **Phase-locked waveform** folds the samples onto one period using the current confident tracker estimate and absolute capture time. A steady note should hold its shape and orientation across adjacent windows.
- **Phase portrait** plots a sample against a quarter-period-delayed sample. The delay is calculated from the actual capture sample rate, not an assumed 48 kHz.

All three circular views are peak-normalised for shape comparison. They intentionally do not distinguish octave: a 220 Hz and a 440 Hz tone can have the same one-period shape. Use the measured-pitch readout or the live pitch-history trace for note and octave information. With no confident pitch reading, phase-locked modes show no trace rather than inventing A4.

## Capture cadence and bounded work

The shared microphone path reads PCM once per animation frame. Pitch analysis is throttled to its existing analysis cadence; the time-frequency history is sampled on its own 100 ms clock so it continues to advance independently of pitch-detector confidence. The spectrogram retains at most 144 columns and the canvas adapter scales a low-resolution raster instead of allocating a full display-sized pixel buffer on every update.

These are deterministic design limits, not device performance claims. A physical instrument, desktop microphone and Android handset still need manual acceptance for phase stability, audio-route lifecycle, latency and frame rate.

## Manual device acceptance before release

The automated checks above do not close these device gates. Record the device, browser/WebView version, capture sample rate, and result for each run:

1. Desktop microphone: test a steady 220 Hz tone, 440 Hz tone, a harmonic-rich instrument tone, silence, and a short note attack/release. Confirm the phase-locked trace remains stationary for a steady note and changes for a frequency drift.
2. Capture rates: repeat at the actual 44.1 kHz and 48 kHz paths where available. The phase portrait must use the active context sample rate.
3. Lifecycle: start, stop, deny permission, unplug/reconnect an input, switch audio device, background/foreground the page, and confirm that no stale trace or microphone track remains.
4. Android handset: repeat with a physical instrument and the built APK/WebView. Record sustained frame rate, visible latency, audio route and recovery after screen lock/unlock.
5. Interpretation: confirm the player understands that circular one-period views do not distinguish octaves and that the spectrogram brightness is frame-relative, not dBFS/SPL.

Release gate: keep this PR in Draft until the physical desktop and Android checks have recorded results. A successful fake-microphone run is necessary but not sufficient.
