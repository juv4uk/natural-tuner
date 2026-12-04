/**
 * One list of every visualisation mode, so a shell can offer them without knowing
 * which module each one lives in.
 *
 * The list is data, but it must not be able to lie: a test imports each module and
 * checks that the named export really is a function. A registry that drifts from
 * the code is worse than no registry, because it looks authoritative.
 */

export type VisualFamily = 'pitch' | 'waveform' | 'timbre';

/** What a renderer needs before it can draw anything. */
export type VisualInput = 'pitch-samples' | 'pcm' | 'spectrum' | 'harmonics';

export interface VisualModeEntry {
  /** Stable id, used by the shell and by saved settings. */
  id: string;
  family: VisualFamily;
  /** Human label in Ukrainian, as shown in the mode picker. */
  label: string;
  input: VisualInput;
  /** Module that implements it, relative to the repository root. */
  module: string;
  /** Exported function the shell calls. */
  entry: string;
  /** `ready` ships; `prototype` is kept for comparison and needs a decision. */
  status: 'ready' | 'prototype';
  /** What the mode answers, in one line. */
  question: string;
}

export const VISUAL_MODES: VisualModeEntry[] = [
  {
    id: 'pitch-history',
    family: 'pitch',
    label: 'Історія висоти',
    input: 'pitch-samples',
    module: 'src/core/radial-pitch-history.ts',
    entry: 'RadialPitchHistory',
    status: 'ready',
    question: 'Де була висота останні секунди',
  },
  {
    id: 'hold-ring',
    family: 'pitch',
    label: 'Кільце утримання',
    input: 'pitch-samples',
    module: 'src/core/visual-modes.ts',
    entry: 'holdRingState',
    status: 'ready',
    question: 'Чи тримаю я ноту',
  },
  {
    id: 'vibrato-compass',
    family: 'pitch',
    label: 'Компас вібрато',
    input: 'pitch-samples',
    module: 'src/core/visual-modes.ts',
    entry: 'vibratoEstimate',
    status: 'ready',
    question: 'Це вібрато, дрейф чи я хитаюся',
  },
  {
    id: 'harmonic-ring',
    family: 'timbre',
    label: 'Гармонійне кільце',
    input: 'harmonics',
    module: 'src/core/visual-modes.ts',
    entry: 'harmonicRingState',
    status: 'ready',
    question: 'Чи змінився тембр при тій самій висоті',
  },
  {
    id: 'spectrogram',
    family: 'timbre',
    label: 'Спектрограма',
    input: 'spectrum',
    module: 'src/core/spectrogram.ts',
    entry: 'pushSpectrum',
    status: 'ready',
    question: 'Що робить звук у часі: атака, гармоніки, шум',
  },
  {
    id: 'polar-waveform',
    family: 'waveform',
    label: 'Полярна осцилограма',
    input: 'pcm',
    module: 'src/prototypes/circular-waveform.ts',
    entry: 'polarWaveform',
    status: 'prototype',
    question: 'Як виглядає сигнал, розкладений по колу',
  },
  {
    id: 'phase-locked',
    family: 'waveform',
    label: 'Осцилограма, прив’язана до фази',
    input: 'pcm',
    module: 'src/prototypes/circular-waveform.ts',
    entry: 'phaseLockedWaveform',
    status: 'prototype',
    question: 'Яка форма одного періоду ноти',
  },
  {
    id: 'phase-portrait',
    family: 'waveform',
    label: 'Фазовий портрет',
    input: 'pcm',
    module: 'src/prototypes/circular-waveform.ts',
    entry: 'phasePortrait',
    status: 'prototype',
    question: 'Як співвідносяться сусідні семпли',
  },
];

export function modesForFamily(family: VisualFamily): VisualModeEntry[] {
  return VISUAL_MODES.filter((mode) => mode.family === family);
}

export function readyModes(): VisualModeEntry[] {
  return VISUAL_MODES.filter((mode) => mode.status === 'ready');
}

export function findVisualMode(id: string): VisualModeEntry | undefined {
  return VISUAL_MODES.find((mode) => mode.id === id);
}
