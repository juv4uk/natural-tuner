# Live audio visualisations

The live panel reuses the tuner's existing microphone capture and pitch tracker. It does not
create another `AudioContext`, `AnalyserNode`, or pitch detector.

## Circular oscillogram

The selector exposes three distinct views of the same PCM snapshot:

- **Polar waveform** wraps the captured time window around a circle; sample amplitude changes the radius.
- **Phase-locked waveform** uses the current confident tracked fundamental and monotonic AudioContext time to keep a stable note stationary across adjacent PCM windows. It is unavailable while the tracker is unlocked.
- **Phase portrait** plots the current sample against a quarter-period-delayed sample.

DC removal and peak normalisation are display-only operations used to make shape visible at ordinary microphone levels. They do not change the tuner frequency estimate, tuning error, or harmonic-level readouts.

## Spectrogram

The waterfall removes the PCM frame mean before the existing Hann-window FFT, so a constant DC offset is not mistaken for low-frequency content. Its horizontal axis is time (newest at the right); its vertical axis is logarithmic frequency from 65 to 2,000 Hz. Colour represents signal level in dBFS, with a -100 dBFS display floor. The history is bounded to 144 frames; it is cleared when microphone analysis is reset.

The existing **Harmonics** table remains a separate per-frame partial analysis. A spectrogram is a time-frequency history, not another harmonic peak table.

## Limits

This is a live visual aid, not a calibrated sound-level meter or a replacement for listening tests.
The circular phase-locked modes depend on a confident tracked fundamental; they do not fall back
to A4=440 Hz or to the selected tuning target. Browser fake-microphone checks are not physical
microphone acceptance, and mobile frame-rate/latency still need measurement on devices.
