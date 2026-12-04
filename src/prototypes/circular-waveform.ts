/**
 * Backwards-compatible import path for older scripts and standalone prototypes.
 *
 * The maintained implementation lives in `src/core/circular-waveform.ts`.
 * Keep this file as a re-export only so there is one geometry implementation,
 * while older reports and research pages continue to compile.
 */
export * from '../core/circular-waveform';
