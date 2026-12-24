import './styles.css';
import { centsBetween, formatCents } from './core/cents';
import { pitchAnnouncement, type PitchAnnouncementState } from './core/announce';
import { formatSwaraReadout, swaraReadout } from './core/swara';
import { correctOctaveError, nearestEqualTemperedPitch } from './core/notes';
import { selectableNotes } from './core/tuner-selection';
import { beatRateHz, buildProfile, nearestDegree } from './core/scale';
import type { ProfileDefinition, TuningNote, TuningProfile } from './core/scale';
import { parseProfileDefinition, serializeProfileDefinition } from './core/profile-io';
import { practiceInstruments, serializePracticeSummaryCsv, summarisePractice } from './core/practice-summary';
import { DEFAULT_TONE_LEVEL, toneLevelToGain } from './core/tone-level';
import { microphoneStartErrorMessage } from './core/microphone-error';
import {
  IMPORTED_PROFILES_STORAGE_KEY,
  parseImportedProfiles,
  serializeImportedProfiles,
} from './core/profile-store';
import { findTableDrift, importTuningTable, parseTuningTableCsv } from './core/table-import';
import { formatRatio } from './core/ratios';
import { compareNotes } from './core/interval';
import { analyzeChordHarmonicConvergence } from './core/chord';
import {
  checkLengthConsistency,
  cutoffFrequencyHz,
  TWELVE_DEGREE_5_LIMIT,
  effectiveLengthFromFundamental,
  firstOpenHolePositions,
  speedOfSound,
} from './core/bore';
import { analyzeOrnamentTrace } from './core/ornament';
import { registerCrossing } from './core/register-break';
import { summariseRegisterSweep, type RegisterObservation } from './core/register-sweep';
import { planHoles } from './core/hole-plan';
import { comparePitchContoursDtw } from './core/contour-dtw';
import { buildTraceChart, segmentPath } from './core/trace-chart';
import { describeReferencePitch } from './core/reference-pitch';
import { resolveDialKey } from './core/dial-keyboard';
import { summariseTrend } from './core/practice-trend';
import { analyzePitchContourComponents, type PitchContourComponents } from './core/pitch-contour-components';
import { summarizePhrase } from './core/phrase-summary';
import { PitchTraceRecorder, serializePitchTraceCsv } from './core/trace-recorder';
import { buildDialPositions, findDialOriginFrequency, frequencyToDialAngle } from './core/dial';
import { RadialPitchHistory } from './core/radial-pitch-history';
import { buildDrone } from './core/drone';
import { buildRagaPracticeLink } from './core/raga-practice-link';
import { measureSa, type MeasuredSa, type SaFrame } from './core/sa';
import { SA_STORAGE_KEY, parseSaSetting, serializeSaSetting, type StoredSaSetting } from './core/sa-store';
import {
  DEFAULT_PROFILE_ID,
  DEFAULT_REFERENCE_A4_HZ,
  REFERENCE_PITCH_PRESETS,
  buildProfiles,
  profileDefinitions,
} from './data/profiles';
import { detectPitchYin } from './audio/yin';
import { detectPitchMpm } from './audio/mpm';
import { detectPitchAutocorrelation } from './audio/autocorrelation';
import { computeSpectrum, findHarmonics, mergeSpectrumMaximum, type Spectrum } from './audio/spectrum';
import {
  drawCircularOscillogram,
  drawSpectrumAnalyzer,
  removePcmDcOffset,
  type OscillogramMode,
} from './ui/live-audio-visualizations';
import { TonePlayer } from './audio/tone';
import { PcmAudioRecorder } from './audio/pcm-recorder';
import {
  MAX_MEASUREMENT_RECORDS,
  MEASUREMENT_STORAGE_KEY,
  measurementSaSnapshot,
  parseMeasurementRecords,
  serializeMeasurementCsv,
  serializeMeasurementRecords,
  type MeasurementContext,
  type MeasurementRecord,
} from './core/measurement';

const byId = <T extends Element>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing UI element: #${id}`);
  return element as unknown as T;
};

const profileSelect = byId<HTMLSelectElement>('profile-select');
const ornamentRecordButton = byId<HTMLButtonElement>('ornament-record');
const ornamentSaveReferenceButton = byId<HTMLButtonElement>('ornament-save-reference');
const ornamentPhrase = byId<HTMLElement>('ornament-phrase');
const ornamentPhraseSentence = byId<HTMLElement>('ornament-phrase-sentence');
const ornamentNoteRows = byId<HTMLElement>('ornament-note-rows');
const ornamentTurningRows = byId<HTMLElement>('ornament-turning-rows');
const ornamentPhaseDetails = byId<HTMLDetailsElement>('ornament-phase-details');
const ornamentPhases = byId<HTMLOListElement>('ornament-phases');
const pitchContourResults = byId<HTMLDetailsElement>('pitch-contour-results');
const pitchContourStatus = byId<HTMLElement>('pitch-contour-status');
const pitchContourComponents = byId<HTMLDivElement>('pitch-contour-components');
const ornamentChartWrap = byId<HTMLElement>('ornament-chart-wrap');
const ornamentChartGrid = byId<SVGGElement>('ornament-chart-grid');
const ornamentChartTraces = byId<SVGGElement>('ornament-chart-traces');
const ornamentChartComponents = byId<SVGGElement>('ornament-chart-components');
const ornamentCompare = byId<HTMLElement>('ornament-compare');
const ornamentCompareMean = byId<HTMLElement>('ornament-compare-mean');
const ornamentCompareRms = byId<HTMLElement>('ornament-compare-rms');
const ornamentCompareMax = byId<HTMLElement>('ornament-compare-max');
const ornamentCompareDuration = byId<HTMLElement>('ornament-compare-duration');
const ornamentCompareOffset = byId<HTMLElement>('ornament-compare-offset');
const ornamentCompareNote = byId<HTMLElement>('ornament-compare-note');
const ornamentExportButton = byId<HTMLButtonElement>('ornament-export');
const ornamentAudioExportButton = byId<HTMLButtonElement>('ornament-audio-export');
const ornamentAudioStatus = byId<HTMLElement>('ornament-audio-status');
const ornamentStatus = byId<HTMLElement>('ornament-status');
const ornamentResults = byId<HTMLElement>('ornament-results');
const ornamentDuration = byId<HTMLElement>('ornament-duration');
const ornamentSamples = byId<HTMLElement>('ornament-samples');
const ornamentInterval = byId<HTMLElement>('ornament-interval');
const ornamentRegisterBreak = byId<HTMLElement>('ornament-register-break');
const registerSweepRows = byId<HTMLElement>('register-sweep-rows');
const registerSweepSummary = byId<HTMLElement>('register-sweep-summary');
const ornamentGlide = byId<HTMLElement>('ornament-glide');
const ornamentMonotonicity = byId<HTMLElement>('ornament-monotonicity');
const ornamentTurns = byId<HTMLElement>('ornament-turns');
const ornamentModulation = byId<HTMLElement>('ornament-modulation');
const ornamentGaps = byId<HTMLElement>('ornament-gaps');
const ornamentPauses = byId<HTMLElement>('ornament-pauses');
const ornamentPauseDuration = byId<HTMLElement>('ornament-pause-duration');
const ornamentPeakGlide = byId<HTMLElement>('ornament-peak-glide');
const ornamentPhaseCount = byId<HTMLElement>('ornament-phase-count');
const ornamentNote = byId<HTMLElement>('ornament-note');
const boreFundamentalInput = byId<HTMLInputElement>('bore-fundamental');
const borePhysicalLengthInput = byId<HTMLInputElement>('bore-physical-length');
const boreDiameterInput = byId<HTMLInputElement>('bore-diameter');
const boreHoleDiameterInput = byId<HTMLInputElement>('bore-hole-diameter');
const boreWallInput = byId<HTMLInputElement>('bore-wall');
const boreTemperatureInput = byId<HTMLInputElement>('bore-temperature');
const boreRows = byId<HTMLElement>('bore-rows');
const boreSummary = byId<HTMLElement>('bore-summary');
const boreConsistency = byId<HTMLElement>('bore-consistency');
const borePlan = byId<HTMLElement>('bore-plan');
const profileTitle = byId<HTMLElement>('profile-title');
const profileTag = byId<HTMLElement>('profile-tag');
const profileSource = byId<HTMLElement>('profile-source');
const ragaPanel = byId<HTMLElement>('raga-panel');
const ragaThaat = byId<HTMLElement>('raga-thaat');
const ragaAroha = byId<HTMLElement>('raga-aroha');
const ragaAvaroha = byId<HTMLElement>('raga-avaroha');
const ragaVaadi = byId<HTMLElement>('raga-vaadi');
const ragaSamvadi = byId<HTMLElement>('raga-samvadi');
const ragaPakad = byId<HTMLElement>('raga-pakad');
const ragaTime = byId<HTMLElement>('raga-time');
const ragaConfidence = byId<HTMLElement>('raga-confidence');
const ragaPracticeLink = byId<HTMLAnchorElement>('raga-practice-link');
const ragaPracticeHint = byId<HTMLElement>('raga-practice-hint');
const exportProfileButton = byId<HTMLButtonElement>('export-profile');
const importProfileButton = byId<HTMLButtonElement>('import-profile');
const importTableButton = byId<HTMLButtonElement>('import-table');
const tableFileInput = byId<HTMLInputElement>('table-file');
const profileFileInput = byId<HTMLInputElement>('profile-file');
const profileIoStatus = byId<HTMLElement>('profile-io-status');
const targetSelect = byId<HTMLSelectElement>('target-select');
const targetMode = byId<HTMLElement>('target-mode');
const intervalFirstSelect = byId<HTMLSelectElement>('interval-first');
const intervalSecondSelect = byId<HTMLSelectElement>('interval-second');
const intervalRatio = byId<HTMLElement>('interval-ratio');
const intervalCents = byId<HTMLElement>('interval-cents');
const intervalDeviation = byId<HTMLElement>('interval-deviation');
const intervalBeat = byId<HTMLElement>('interval-beat');
const intervalFrequencies = byId<HTMLElement>('interval-frequencies');
const intervalDirection = byId<HTMLElement>('interval-direction');
const intervalDescription = byId<HTMLElement>('interval-description');
const playIntervalButton = byId<HTMLButtonElement>('play-interval');
const stopIntervalButton = byId<HTMLButtonElement>('stop-interval');
const intervalPlaybackStatus = byId<HTMLElement>('interval-playback-status');
const chordFirstSelect = byId<HTMLSelectElement>('chord-first');
const chordSecondSelect = byId<HTMLSelectElement>('chord-second');
const chordThirdSelect = byId<HTMLSelectElement>('chord-third');
const chordCommonRatio = byId<HTMLElement>('chord-common-ratio');
const chordCommonFrequency = byId<HTMLElement>('chord-common-frequency');
const chordPartials = byId<HTMLDivElement>('chord-partials');
const chordStatus = byId<HTMLElement>('chord-status');
const playChordButton = byId<HTMLButtonElement>('play-chord');
const stopChordButton = byId<HTMLButtonElement>('stop-chord');
const chordPlaybackStatus = byId<HTMLElement>('chord-playback-status');
const referenceSelect = byId<HTMLSelectElement>('reference-select');
const referenceExplainer = byId<HTMLElement>('reference-explainer');
const referenceCustom = byId<HTMLInputElement>('reference-custom');
const saField = byId<HTMLElement>('sa-field');
const saCustom = byId<HTMLInputElement>('sa-custom');
const saSourceBadge = byId<HTMLElement>('sa-source');
const autoTargetInput = byId<HTMLInputElement>('auto-target');
const startButton = byId<HTMLButtonElement>('start-button');
const stopButton = byId<HTMLButtonElement>('stop-button');
const audioStatus = byId<HTMLSpanElement>('audio-status');
const connectionStatus = byId<HTMLElement>('connection-status');
const measuredFrequency = byId<SVGTextElement>('measured-frequency');
const measuredNote = byId<HTMLDivElement>('measured-note');
const detectedNote = byId<HTMLDivElement>('detected-note');
const swaraLine = byId<HTMLDivElement>('swara-readout');
const centsValue = byId<SVGTextElement>('cents-value');
const pitchAnnouncementRegion = byId<HTMLParagraphElement>('pitch-announcement');
let lastAnnouncedPitch: PitchAnnouncementState | null = null;
const targetFrequency = byId<HTMLElement>('target-frequency');
const targetRatio = byId<HTMLElement>('target-ratio');
const tonicFrequency = byId<HTMLElement>('tonic-frequency');
const referenceFrequency = byId<HTMLElement>('reference-frequency');
const dialTicks = byId<SVGGElement>('dial-ticks');
const dialMarkers = byId<SVGGElement>('dial-note-markers');
const dialNeedle = byId<SVGGElement>('dial-needle');
const dialOctave = byId<SVGTextElement>('dial-octave');
const dialDescription = byId<SVGDescElement>('dial-description');
const pitchHistoryLayer = byId<SVGGElement>('pitch-history-layer');
const pitchHistoryInTune = byId<SVGPathElement>('pitch-history-in-tune');
const pitchHistoryNear = byId<SVGPathElement>('pitch-history-near');
const pitchHistoryOff = byId<SVGPathElement>('pitch-history-off');
const pitchHistoryLatest = byId<SVGCircleElement>('pitch-history-latest');
const pitchHistoryLatestTitle = byId<SVGTitleElement>('pitch-history-latest-title');
const pitchHistory = new RadialPitchHistory({ innerRadius: 104, outerRadius: 131 });
const errorMessage = byId<HTMLParagraphElement>('error-message');
const log = byId<HTMLDivElement>('measurement-log');
const measurementCount = byId<HTMLElement>('measurement-count');
const practiceSummary = byId<HTMLDivElement>('practice-summary');
const practiceSummaryRows = byId<HTMLDivElement>('practice-summary-rows');
const practiceTrend = byId<HTMLElement>('practice-trend');
const practiceInstrumentSelect = byId<HTMLSelectElement>('practice-instrument');
const practiceWindowSelect = byId<HTMLSelectElement>('practice-window');
const exportPracticeButton = byId<HTMLButtonElement>('export-practice');
const toneLevelInput = byId<HTMLInputElement>('tone-level');
const measurementStorageStatus = byId<HTMLElement>('measurement-storage-status');
const exportMeasurementsButton = byId<HTMLButtonElement>('export-measurements');
const instrumentInput = byId<HTMLInputElement>('context-instrument');
const fingeringInput = byId<HTMLInputElement>('context-fingering');
const mouthpieceInput = byId<HTMLInputElement>('context-mouthpiece');
const reedInput = byId<HTMLInputElement>('context-reed');
const reedStrengthInput = byId<HTMLInputElement>('context-reed-strength');
const temperatureInput = byId<HTMLInputElement>('context-temperature');
const humidityInput = byId<HTMLInputElement>('context-humidity');
const measurementNotesInput = byId<HTMLInputElement>('context-notes');
const scaleTable = byId<HTMLDivElement>('scale-table');
const toneStatus = byId<HTMLElement>('tone-status');
const playTonicButton = byId<HTMLButtonElement>('play-tonic');
const playTargetButton = byId<HTMLButtonElement>('play-target');
const playBothButton = byId<HTMLButtonElement>('play-both');
const stopToneButton = byId<HTMLButtonElement>('stop-tone');
const frameQuality = byId<HTMLElement>('frame-quality');
const estimatorNote = byId<HTMLElement>('estimator-note');
const beatReadout = byId<HTMLElement>('beat-readout');
const spectrumStatus = byId<HTMLParagraphElement>('spectrum-status');
const harmonicsTable = byId<HTMLDivElement>('harmonics-table');
const oscillogramCanvas = byId<HTMLCanvasElement>('oscillogram-canvas');
const oscillogramModeSelect = byId<HTMLSelectElement>('oscillogram-mode');
const oscillogramStatus = byId<HTMLParagraphElement>('oscillogram-status');
const spectrogramCanvas = byId<HTMLCanvasElement>('spectrogram-canvas');
const spectrogramStatus = byId<HTMLParagraphElement>('spectrogram-status');
const liveVisualTitle = byId<HTMLElement>('live-visual-title');
const spectrumHeading = spectrogramCanvas.parentElement?.querySelector('h3');
const spectrumRangeTag = spectrogramCanvas.parentElement?.querySelector<HTMLElement>('.tag');
const liveVisualExplanation = document.querySelector<HTMLElement>('.live-visual-panel > .profile-source');
liveVisualTitle.textContent = 'Осцилограма та спектр';
if (spectrumHeading) spectrumHeading.textContent = 'Живий спектр';
if (spectrumRangeTag) spectrumRangeTag.textContent = '20–20 000 Hz';
spectrogramCanvas.setAttribute(
  'aria-label',
  'Живий спектр: логарифмічна частотна шкала від 20 Гц до 20 кГц, рівень амплітуди у dBFS, спектральна крива та підказки активного профілю.',
);
if (liveVisualExplanation) {
  liveVisualExplanation.textContent =
    'Слід на циферблаті: кут = виміряна висота, радіус = давність за 5 секунд; зелений — до 12¢, жовтий — до 35¢, червоний — більше; розриви означають паузу або перехід октави. Осцилограма показує форму PCM, а не висоту ноти. Фазово-замкнені режими доступні лише за впевненої виміряної f₀. Спектр показує рівень окремих частот у dBFS; це не каліброване вимірювання звукового тиску (dB SPL).';
}

const tonePlayer = new TonePlayer();
let tonePlaybackGeneration = 0;
type PlaybackSource = 'reference' | 'interval' | 'chord';

// Declared before `profiles` is built: resolveProfiles() reads it, and a `let`
// read before its declaration throws at module load.
function restoreSaSetting(): StoredSaSetting | null {
  try {
    const stored = window.localStorage.getItem(SA_STORAGE_KEY);
    return stored ? parseSaSetting(stored) : null;
  } catch {
    return null;
  }
}

function removeSavedSaSetting(): boolean {
  try {
    window.localStorage.removeItem(SA_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

function persistSaSetting(): boolean {
  if (manualSaHz === null || manualSaSavedAt === null) return removeSavedSaSetting();
  try {
    window.localStorage.setItem(SA_STORAGE_KEY, serializeSaSetting({
      frequencyHz: manualSaHz,
      source: manualSaSource,
      savedAt: manualSaSavedAt,
    }));
    return true;
  } catch {
    return false;
  }
}

const restoredSaSetting = restoreSaSetting();
let manualSaHz: number | null = restoredSaSetting?.frequencyHz ?? null;
let manualSaSource: 'manual' | 'measured' = restoredSaSetting?.source ?? 'manual';
let manualSaSavedAt: string | null = restoredSaSetting?.savedAt ?? null;

let referenceA4Hz = DEFAULT_REFERENCE_A4_HZ;

/**
 * Перелік регістрового зламу: на яких ступенях дванадцята тримається.
 *
 * Заповнюється само, поки тюнер слухає: якщо гравець утримує ноту поблизу
 * третьої гармоніки ступеня, це і є спроба взяти дванадцяту.
 */
const registerObservations = new Map<string, RegisterObservation>();
let registerHoldCandidate: { degreeId: string; hz: number; sinceMs: number } | null = null;
const importedProfileDefinitions: ProfileDefinition[] = [];

/**
 * Imported profiles survive a reload. Before this they lived for one page session, and a
 * musician whose own tuning table is the reason they opened the app had to import it
 * again every time.
 */
function loadImportedProfiles(): number {
  try {
    const stored = window.localStorage.getItem(IMPORTED_PROFILES_STORAGE_KEY);
    if (!stored) return 0;
    const { definitions, rejected } = parseImportedProfiles(stored);
    importedProfileDefinitions.push(...definitions);
    return rejected;
  } catch {
    return 0;
  }
}

function persistImportedProfiles(): void {
  try {
    window.localStorage.setItem(
      IMPORTED_PROFILES_STORAGE_KEY,
      serializeImportedProfiles(importedProfileDefinitions),
    );
  } catch {
    // A full or blocked store must not break the session; the export button still works.
  }
}

const rejectedImportedProfiles = loadImportedProfiles();
const restoredImportedProfiles = importedProfileDefinitions.length;
let profiles: TuningProfile[] = resolveProfiles(referenceA4Hz);
const CHROMATIC_PROFILE_ID = 'c-major-5-limit-chromatic';
let activeProfileId = profileDefinitions.some((item) => item.id === CHROMATIC_PROFILE_ID)
  ? CHROMATIC_PROFILE_ID
  : DEFAULT_PROFILE_ID;
let autoTarget = true;
let manualTargetId = 'c4';
let currentTarget: TuningNote = selectableNotes(activeProfile())[0]!;
let intervalFirstId = 'c4';
let intervalSecondId = 'g4';
let chordNoteIds = ['c4', 'e4', 'g4'];
let measurementHistory: MeasurementRecord[] = loadMeasurementHistory();
let dialReferenceC4Hz: number | null = findDialOriginFrequency(activeProfile());
let lastPlayedTargetHz: number | null = null;

// Запис траєкторії для аналізу орнаментики. Дослідження описане в
// docs/INDIAN_ORNAMENT_CAPTURE.md; тут воно вперше підключене до інтерфейсу.
const ORNAMENT_RECORDING_LIMIT_MS = 15_000;
const traceRecorder = new PitchTraceRecorder({ maxDurationMs: ORNAMENT_RECORDING_LIMIT_MS });
let traceStartedAt = 0;
let ornamentTraceOffsetMs = 0;
let ornamentRecordingStamp = '';
let ornamentAudioRecorder: PcmAudioRecorder | null = null;
let ornamentAudioBlob: Blob | null = null;
let ornamentStartPromise: Promise<void> | null = null;
let ornamentStopPromise: Promise<void> | null = null;
// Еталон для порівняння форми контуру. Тримається в пам'яті сесії: траєкторія —
// це не той артефакт, який варто мовчки зберігати на диск.
let referenceTrace: ReturnType<PitchTraceRecorder['getPoints']> | null = null;

let audioContext: AudioContext | null = null;
let stream: MediaStream | null = null;
let microphoneSource: MediaStreamAudioSourceNode | null = null;
let analyser: AnalyserNode | null = null;
let animationFrame = 0;
let sampleBuffer: Float32Array | null = null;
let recentFrequencies: number[] = [];
let lastLogAt = 0;
let lastStableFrequency: number | null = null;
let lastValidAt = 0;
const MAX_SA_FRAME_SAMPLES = 32;
let saMeasurementFrames: SaFrame[] = [];
let pendingMeasuredSa: Extract<MeasuredSa, { status: 'candidate' }> | null = null;
let octaveSuspectFrames = 0;
let lastYinPeriodicity = 0;
let lastMpmFrequency: number | null = null;
let lastAutocorrelationFrequency: number | null = null;
let lastAutocorrelationPeriodicity = 0;
let lastAnalysisAt = 0;
let lastSpectrogramAt = 0;
let latestSpectrum: Spectrum | null = null;
let pendingSpectrogramSpectrum: Spectrum | null = null;
const MIN_SPECTRUM_PEAK = 0.0002;
let lastPitchHistoryRenderAt = 0;
let analysisFrameCounter = 0;

function saOptions(): { saFrequencyHz?: number; saSource?: 'manual' | 'measured' } {
  return manualSaHz === null ? {} : { saFrequencyHz: manualSaHz, saSource: manualSaSource };
}

function resolveProfiles(referenceHz: number): TuningProfile[] {
  return [
    ...buildProfiles(referenceHz, saOptions()),
    ...importedProfileDefinitions.map((definition) =>
      buildProfile(definition, referenceHz, saOptions()),
    ),
  ];
}

function allProfileDefinitions(): ProfileDefinition[] {
  return [...profileDefinitions, ...importedProfileDefinitions];
}

function profileNameForUi(id: string, name: string): string {
  return id === CHROMATIC_PROFILE_ID ? 'Хроматичний стрій · 5-limit, 12 півтонів' : name;
}

function addProfileOption(definition: ProfileDefinition): void {
  const option = document.createElement('option');
  option.value = definition.id;
  option.textContent = profileNameForUi(definition.id, definition.name);
  profileSelect.append(option);
}

function activeProfile(): TuningProfile {
  return profiles.find((item) => item.id === activeProfileId) ?? profiles[0]!;
}

function selectedNote(): TuningNote {
  const notes = selectableNotes(activeProfile());
  return notes.find((item) => item.id === manualTargetId) ?? notes[0]!;
}

function formatHz(frequencyHz: number, digits = 2): string {
  return frequencyHz.toFixed(digits);
}

function tagFor(profile: TuningProfile): string {
  if (profile.id.includes('chromatic')) return '12 півтонів';
  if (profile.id.includes('pythagorean')) return '3-limit';
  if (profile.id.includes('7-limit')) return '7-limit';
  return '5-limit';
}

/* ----- profile options ---------------------------------------------------- */

for (const definition of profileDefinitions) addProfileOption(definition);
profileSelect.value = activeProfileId;

for (const preset of REFERENCE_PITCH_PRESETS) {
  const option = document.createElement('option');
  option.value = String(preset);
  option.textContent = `${preset} Hz`;
  referenceSelect.append(option);
}
{
  const option = document.createElement('option');
  option.value = 'custom';
  option.textContent = 'Власна…';
  referenceSelect.append(option);
}
referenceSelect.value = String(DEFAULT_REFERENCE_A4_HZ);
referenceCustom.value = String(DEFAULT_REFERENCE_A4_HZ);

/* ----- rendering ---------------------------------------------------------- */

/**
 * Show the raga's shape, not only its pitch table.
 *
 * A Western scale is a set of degrees; a raga is an order and two weights. The
 * degrees the profile already holds say nothing about which direction skips a
 * note or which two notes carry the phrase, so this panel says it.
 */
/**
 * The Sa field belongs to raga profiles only.
 *
 * A Western profile's base note is defined by its A4 anchor, so offering a Sa
 * box there would suggest a freedom the profile does not have.
 */
function renderSaField(profile: TuningProfile) {
  // Gated on the flag, not on raga metadata: the shruti lattice is every bit as
  // Sa-dependent as a raga, and hiding the field there left a player unable to
  // set the tonic of the profile that needs it most.
  const movable = profile.movableSa;
  saField.hidden = !movable;
  captureSaButton.hidden = !movable;
  acceptSaCandidateButton.hidden = !movable || pendingMeasuredSa === null;
  resetSaButton.hidden = !movable || manualSaHz === null;
  saCaptureStatus.hidden = !movable;
  if (!movable) return;
  saSourceBadge.textContent =
    profile.saSource === 'manual' ? 'вручну'
    : profile.saSource === 'measured' ? 'виміряно'
    : profile.saSource === 'imported' ? 'імпортовано'
    : 'з A4';
  saCustom.value = manualSaHz === null ? '' : String(manualSaHz);
}

function applyManualSa(value: string, source: 'manual' | 'measured' = 'manual'): boolean {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    manualSaHz = null;
    manualSaSource = 'manual';
    manualSaSavedAt = null;
  } else {
    manualSaHz = parsed;
    manualSaSource = source;
    manualSaSavedAt = new Date().toISOString();
  }
  const persisted = persistSaSetting();
  refreshProfiles();
  return persisted;
}

function renderRagaPanel(profile: TuningProfile) {
  const raga = profile.raga;
  ragaPanel.hidden = !raga;
  if (!raga) return;
  ragaThaat.textContent = `тгат ${raga.thaat}`;
  ragaAroha.textContent = raga.aroha.join(' · ');
  ragaAvaroha.textContent = raga.avaroha.join(' · ');
  ragaVaadi.textContent = raga.vaadi;
  ragaSamvadi.textContent = raga.samvadi;
  ragaPakad.textContent = raga.pakad ?? '—';
  ragaTime.textContent = raga.time ?? '—';
  ragaConfidence.textContent = raga.confidence;

  const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  const handoff = buildRagaPracticeLink(baseUrl, profile);
  ragaPracticeLink.href = handoff.href;
  if (handoff.saFrequencyHz === null) {
    ragaPracticeLink.textContent = 'Практика раґи →';
    ragaPracticeHint.textContent =
      'Спершу задайте або захопіть Sa. Частота A4 не підставляється замість обраної тоніки.';
  } else {
    const saLabel = handoff.saFrequencyHz.toFixed(2).replace('.', ',');
    const sourceLabel = handoff.saSource === 'measured' ? 'виміряна'
      : handoff.saSource === 'imported' ? 'імпортована'
      : 'введена вручну';
    ragaPracticeLink.textContent = `Практика раґи · Sa ${saLabel} Гц →`;
    ragaPracticeHint.textContent =
      `До вправи буде передано ${sourceLabel} Sa та профіль ${profile.name}.`;
  }
}

function renderProfileMeta() {
  const profile = activeProfile();
  profileTitle.textContent = profileNameForUi(profile.id, profile.name);
  profileTag.textContent = tagFor(profile);
  profileSource.textContent = profile.source;
  renderRagaPanel(profile);
  renderSaField(profile);
  targetFrequency.textContent = `${formatHz(currentTarget.frequencyHz, 3)} Hz`;
  targetRatio.textContent = formatRatio(currentTarget.ratio);
  tonicFrequency.textContent = `${formatHz(profile.tonicFrequencyHz, 2)} Hz`;
  referenceFrequency.textContent = `${formatHz(profile.referenceFrequencyHz, 1)} Hz`;
  targetMode.textContent = autoTarget ? 'авто' : 'вручну';
  targetMode.classList.toggle('is-auto', autoTarget);
}

function renderTargetOptions() {
  const profile = activeProfile();
  const notes = selectableNotes(profile);
  if (!notes.some((item) => item.id === currentTarget.id)) {
    currentTarget = notes[0]!;
    manualTargetId = currentTarget.id;
  }
  targetSelect.replaceChildren();
  for (const item of notes) {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = `${item.label} · ${formatHz(item.frequencyHz)} Hz`;
    targetSelect.append(option);
  }
  targetSelect.value = currentTarget.id;
}

function selectedChordNotes(): TuningNote[] {
  const notes = selectableNotes(activeProfile());
  return chordNoteIds.map((id) => notes.find((note) => note.id === id) ?? notes[0]!);
}

function renderChordOptions(): void {
  const notes = selectableNotes(activeProfile());
  const used = new Set<string>();
  chordNoteIds = chordNoteIds.map((id, index) => {
    if (notes.some((note) => note.id === id) && !used.has(id)) {
      used.add(id);
      return id;
    }
    const replacement = notes.find((note) => !used.has(note.id)) ?? notes[index]!;
    used.add(replacement.id);
    return replacement.id;
  });

  const selects = [chordFirstSelect, chordSecondSelect, chordThirdSelect];
  selects.forEach((select, index) => {
    select.replaceChildren();
    for (const note of notes) {
      const option = document.createElement('option');
      option.value = note.id;
      option.textContent = `${note.label} · ${formatRatio(note.ratio)} · ${formatHz(note.frequencyHz, 2)} Hz`;
      select.append(option);
    }
    select.value = chordNoteIds[index]!;
  });

  updateChordAnalysis();
}

function updateChordAnalysis(): void {
  const profile = activeProfile();
  const selected = selectedChordNotes();
  const analysis = analyzeChordHarmonicConvergence(selected, profile.tonicFrequencyHz);
  chordCommonRatio.textContent = analysis.commonRatioText;
  chordCommonFrequency.textContent = `${formatHz(analysis.commonFrequencyHz, 2)} Hz`;
  chordPartials.replaceChildren();

  for (const tone of analysis.tones) {
    const row = document.createElement('div');
    row.className = 'chord-partial-row';
    const note = document.createElement('strong');
    note.textContent = tone.note.label;
    const partial = document.createElement('span');
    partial.textContent = `× ${tone.partialNumber}`;
    const frequency = document.createElement('span');
    frequency.textContent = `${formatHz(tone.harmonicFrequencyHz, 2)} Hz`;
    row.append(note, partial, frequency);
    chordPartials.append(row);
  }

  chordStatus.textContent =
    `Найнижчий спільний обертон: ${analysis.tones.map((tone) => `${tone.note.label} × ${tone.partialNumber}`).join(' = ')}. Це геометричний збіг ідеального гармонічного ряду; амплітуду кожного парціала визначає реальний інструмент.`;
}

function syncTargetControls() {
  targetSelect.value = currentTarget.id;
  targetFrequency.textContent = `${formatHz(currentTarget.frequencyHz, 3)} Hz`;
  targetRatio.textContent = formatRatio(currentTarget.ratio);
  targetMode.textContent = autoTarget ? 'авто' : 'вручну';
  targetMode.classList.toggle('is-auto', autoTarget);
  highlightDialTarget();
}

function renderScale() {
  const profile = activeProfile();
  scaleTable.replaceChildren();
  for (const item of selectableNotes(profile)) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `scale-row${item.id === currentTarget.id ? ' is-selected' : ''}`;
    row.dataset.noteId = item.id;

    const label = document.createElement('span');
    label.className = 'scale-note';
    label.textContent = item.label;

    const ratio = document.createElement('span');
    ratio.className = 'scale-ratio';
    ratio.textContent = formatRatio(item.ratio);

    const frequency = document.createElement('span');
    frequency.className = 'scale-frequency';
    frequency.textContent = `${formatHz(item.frequencyHz)} Hz`;

    const deviation = document.createElement('span');
    deviation.className = 'scale-deviation';
    deviation.textContent = `${formatCents(item.twelveTetDeviationCents)}¢`;
    deviation.title = 'Відхилення чистого інтервалу від рівномірно темперованого';

    row.append(label, ratio, frequency, deviation);
    row.addEventListener('click', () => {
      autoTarget = false;
      autoTargetInput.checked = false;
      manualTargetId = item.id;
      currentTarget = item;
      syncTargetControls();
      highlightScale();
      renderPitch(lastStableFrequency);
    });
    scaleTable.append(row);
  }
}

function selectedIntervalNotes(): [TuningNote, TuningNote] {
  const notes = selectableNotes(activeProfile());
  const first = notes.find((note) => note.id === intervalFirstId) ?? notes[0]!;
  const second = notes.find((note) => note.id === intervalSecondId) ??
    notes[Math.min(4, notes.length - 1)]!;
  return [first, second];
}

function updateIntervalComparison(): void {
  const [first, second] = selectedIntervalNotes();
  const comparison = compareNotes(first, second);
  intervalRatio.textContent = comparison.ratioText;
  intervalCents.textContent = `${formatCents(comparison.cents)}¢`;
  intervalDeviation.textContent = `${formatCents(comparison.twelveTetDeviationCents)}¢`;
  intervalBeat.textContent = `${comparison.beatHz.toFixed(2)} Hz`;
  intervalFrequencies.textContent =
    `${formatHz(first.frequencyHz, 3)} → ${formatHz(second.frequencyHz, 3)} Hz`;
  const direction = comparison.direction === 'ascending'
    ? 'Вгору'
    : comparison.direction === 'descending'
      ? 'Вниз'
      : 'Унісон';
  const semitones = comparison.twelveTetSemitones;
  intervalDirection.textContent =
    `${direction} · ${semitones > 0 ? '+' : ''}${semitones} півтонів`;
  intervalDescription.textContent =
    `B / A = ${comparison.ratioText}; ${first.label} → ${second.label}. Точний ratio береться з дробів профілю; cents і биття обчислюються з фактичних Hz.`;
}

function renderIntervalOptions(): void {
  const notes = selectableNotes(activeProfile());
  if (!notes.some((note) => note.id === intervalFirstId)) intervalFirstId = notes[0]!.id;
  if (!notes.some((note) => note.id === intervalSecondId)) {
    intervalSecondId = notes[Math.min(4, notes.length - 1)]!.id;
  }
  if (intervalFirstId === intervalSecondId && notes.length > 1) {
    intervalSecondId = notes[1]!.id;
  }

  const populate = (select: HTMLSelectElement, selectedId: string) => {
    select.replaceChildren();
    for (const note of notes) {
      const option = document.createElement('option');
      option.value = note.id;
      option.textContent = `${note.label} · ${formatRatio(note.ratio)} · ${formatHz(note.frequencyHz, 2)} Hz`;
      select.append(option);
    }
    select.value = selectedId;
  };

  populate(intervalFirstSelect, intervalFirstId);
  populate(intervalSecondSelect, intervalSecondId);
  updateIntervalComparison();
}

function highlightScale() {
  for (const row of scaleTable.querySelectorAll<HTMLElement>('.scale-row')) {
    row.classList.toggle('is-selected', row.dataset.noteId === currentTarget.id);
  }
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function dialPoint(angleDeg: number, radius: number): { x: number; y: number } {
  const radians = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: 180 + Math.cos(radians) * radius,
    y: 180 + Math.sin(radians) * radius,
  };
}

function svgElement<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NS, name);
}

function renderDialProfile() {
  const profile = activeProfile();
  const displayProfile = { ...profile, notes: selectableNotes(profile) };
  const previousDialReferenceHz = dialReferenceC4Hz;
  dialReferenceC4Hz = findDialOriginFrequency(displayProfile);
  if (previousDialReferenceHz !== null &&
      (dialReferenceC4Hz === null || Math.abs(dialReferenceC4Hz - previousDialReferenceHz) > 1e-9)) {
    pitchHistory.clear();
  }
  dialTicks.replaceChildren();
  dialMarkers.replaceChildren();

  for (let angle = 0; angle < 360; angle += 5) {
    const major = angle % 30 === 0;
    const start = dialPoint(angle, major ? 135 : 142);
    const end = dialPoint(angle, 153);
    const tick = svgElement('line');
    tick.setAttribute('x1', start.x.toFixed(2));
    tick.setAttribute('y1', start.y.toFixed(2));
    tick.setAttribute('x2', end.x.toFixed(2));
    tick.setAttribute('y2', end.y.toFixed(2));
    tick.setAttribute('class', major ? 'dial-tick dial-tick-major' : 'dial-tick');
    dialTicks.append(tick);
  }

  if (dialReferenceC4Hz === null) {
    dialDescription.textContent = `Профіль ${profile.name} не містить позиції C4; кутову карту C4–C5 побудувати неможливо.`;
    dialOctave.textContent = '—';
    renderPitchHistory();
    return;
  }

  const dialPositions = buildDialPositions(displayProfile);
  for (const [dialIndex, position] of dialPositions.entries()) {
    const marker = svgElement('g');
    marker.classList.add('dial-note-marker');
    marker.dataset.noteIds = position.notes.map((note) => note.id).join(',');
    marker.setAttribute('role', 'button');
    // Roving tabindex: у стрічці табуляції стоїть один маркер, а не всі.
    // Інакше користувач клавіатури тисне Tab по разу на кожен ступінь, щоб
    // пройти повз циферблат. Між маркерами ходять стрілки.
    marker.setAttribute('tabindex', '-1');

    const start = dialPoint(position.angleDeg, 135);
    const end = dialPoint(position.angleDeg, 153);
    const stem = svgElement('line');
    stem.setAttribute('x1', start.x.toFixed(2));
    stem.setAttribute('y1', start.y.toFixed(2));
    stem.setAttribute('x2', end.x.toFixed(2));
    stem.setAttribute('y2', end.y.toFixed(2));
    stem.classList.add('dial-note-stem');

    const dot = svgElement('circle');
    dot.setAttribute('cx', end.x.toFixed(2));
    dot.setAttribute('cy', end.y.toFixed(2));
    dot.setAttribute('r', '4.2');
    dot.classList.add('dial-note-dot');

    const labelPoint = dialPoint(position.angleDeg, 173);
    const label = svgElement('text');
    label.setAttribute('x', labelPoint.x.toFixed(2));
    label.setAttribute('y', labelPoint.y.toFixed(2));
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('dominant-baseline', 'middle');
    label.classList.add('dial-note-label');
    label.textContent = position.label;

    const title = svgElement('title');
    const markerDescription = position.notes
      .map((note) => `${note.label} · ${formatRatio(note.ratio)} · ${formatHz(note.frequencyHz, 3)} Hz`)
      .join(' / ');
    title.textContent = markerDescription;
    marker.setAttribute('aria-label', `Вибрати ${position.label}: ${markerDescription}`);
    marker.setAttribute('aria-pressed', String(position.notes.some((note) => note.id === currentTarget.id)));

    const activate = () => {
      const referenceHz = lastStableFrequency ?? currentTarget.frequencyHz;
      const selected = position.notes.reduce((best, candidate) =>
        Math.abs(Math.log2(candidate.frequencyHz / referenceHz)) <
        Math.abs(Math.log2(best.frequencyHz / referenceHz))
          ? candidate
          : best
      );
      autoTarget = false;
      autoTargetInput.checked = false;
      manualTargetId = selected.id;
      currentTarget = selected;
      syncTargetControls();
      highlightScale();
      renderPitch(lastStableFrequency);
    };

    marker.addEventListener('click', activate);
    marker.addEventListener('focus', () => setRovingTabStop(marker));
    marker.addEventListener('keydown', (event) => {
      // Що робити з клавішею, вирішує чистий модуль; тут лишається тільки
      // браузерна частина — скасувати прокрутку й перевести фокус.
      const action = resolveDialKey(event.key, dialIndex, dialPositions.length);
      if (action.kind === 'ignore') return;
      event.preventDefault();
      if (action.kind === 'activate') {
        activate();
        return;
      }
      const target = dialMarkers.children[action.index];
      if (target instanceof HTMLElement) target.focus();
    });

    marker.append(title, stem, dot, label);
    dialMarkers.append(marker);
  }

  dialDescription.textContent =
    `Повна октава ${profile.tonicLabel}–${profile.tonicLabel}×2 профілю ${profile.name}. ${profile.tonicLabel} = ${formatHz(dialReferenceC4Hz, 3)} Hz, октава вище = ${formatHz(dialReferenceC4Hz * 2, 3)} Hz. Нотні мітки розташовані за частотами активного профілю, не рівномірними півтонами. Слід показує виміряну висоту за останні пʼять секунд: кут відповідає частоті, радіус — давності, колір — відхиленню від активної цілі в момент виміру. Розриви означають пропуск сигналу або перехід октави.`;
  highlightDialTarget();
  syncDialTabStop();
  renderPitchHistory();
}

/**
 * Тримає рівно один маркер у стрічці табуляції.
 *
 * Циферблат — це один віджет, а не двадцять кнопок поспіль. Тому Tab заходить у
 * нього один раз, а між ступенями ходять стрілки: так само, як у listbox чи
 * radiogroup. Раніше tabindex="0" стояв на кожному маркері, і користувач
 * клавіатури тиснув Tab по разу на кожен ступінь, щоб пройти повз циферблат.
 */
function setRovingTabStop(active: Element) {
  for (const marker of dialMarkers.querySelectorAll<SVGGElement>('.dial-note-marker')) {
    marker.setAttribute('tabindex', marker === active ? '0' : '-1');
  }
}

function dialMarkerList(): SVGGElement[] {
  return [...dialMarkers.querySelectorAll<SVGGElement>('.dial-note-marker')];
}

/**
 * Після перебудови циферблата всі маркери створюються з tabindex="-1", тож
 * жоден не був би в стрічці табуляції. Ставимо її на поточну ціль, а якщо її
 * немає на циферблаті — на перший ступінь.
 */
function syncDialTabStop() {
  const markers = dialMarkerList();
  if (markers.length === 0) return;
  const targetMarker = markers.find((marker) =>
    (marker.dataset.noteIds ?? '').split(',').includes(currentTarget.id)
  );
  setRovingTabStop(targetMarker ?? markers[0]!);
}

function highlightDialTarget() {
  for (const marker of dialMarkers.querySelectorAll<SVGGElement>('.dial-note-marker')) {
    const noteIds = (marker.dataset.noteIds ?? '').split(',');
    const isTarget = noteIds.includes(currentTarget.id);
    marker.classList.toggle('is-target', isTarget);
    marker.setAttribute('aria-pressed', String(isTarget));
  }
}

function moveDialNeedle(frequencyHz: number | null) {
  if (frequencyHz === null || dialReferenceC4Hz === null) {
    dialNeedle.style.transform = 'rotate(0deg)';
    return;
  }
  const angle = frequencyToDialAngle(frequencyHz, dialReferenceC4Hz);
  dialNeedle.style.transform = `rotate(${angle.toFixed(3)}deg)`;
}

/** Paint the last five seconds of measured pitch over the existing octave dial. */
function renderPitchHistory(nowMs = performance.now()): void {
  if (dialReferenceC4Hz === null) {
    pitchHistoryInTune.setAttribute('d', '');
    pitchHistoryNear.setAttribute('d', '');
    pitchHistoryOff.setAttribute('d', '');
    pitchHistoryLatest.setAttribute('visibility', 'hidden');
    pitchHistoryLayer.dataset.sampleCount = '0';
    pitchHistoryLayer.dataset.breakCount = '0';
    return;
  }

  const geometry = pitchHistory.getGeometry(nowMs, dialReferenceC4Hz);
  pitchHistoryInTune.setAttribute('d', geometry.paths['in-tune']);
  pitchHistoryNear.setAttribute('d', geometry.paths.near);
  pitchHistoryOff.setAttribute('d', geometry.paths.off);
  pitchHistoryLayer.dataset.sampleCount = String(geometry.points.length);
  pitchHistoryLayer.dataset.breakCount = String(geometry.breakCount);

  const latest = geometry.latestPoint;
  if (latest === null) {
    pitchHistoryLatest.setAttribute('visibility', 'hidden');
    pitchHistoryLayer.dataset.latestCents = '';
    return;
  }

  pitchHistoryLatest.setAttribute('cx', latest.x.toFixed(2));
  pitchHistoryLatest.setAttribute('cy', latest.y.toFixed(2));
  pitchHistoryLatest.setAttribute('visibility', 'visible');
  pitchHistoryLayer.dataset.latestCents = latest.centsDeviation.toFixed(2);
  pitchHistoryLatest.classList.toggle('is-in-tune', Math.abs(latest.centsDeviation) <= 12);
  pitchHistoryLatest.classList.toggle(
    'is-near',
    Math.abs(latest.centsDeviation) > 12 && Math.abs(latest.centsDeviation) <= 35,
  );
  pitchHistoryLatest.classList.toggle('is-off', Math.abs(latest.centsDeviation) > 35);
  pitchHistoryLatestTitle.textContent =
    `Останній вимір: ${formatHz(latest.frequencyHz, 2)} Hz · ${formatCents(latest.centsDeviation)}¢ до цілі`;
}


/**
 * Записує спробу взяти дванадцяту над ступенем.
 *
 * Нічого не питає в гравця: якщо нота вже тримається поблизу 3·f₀ ступеня
 * довше за поріг, це спроба, і її видно з самого сигналу. Гравець просто грає
 * вгору — а таблиця заповнюється.
 */
function noteRegisterAttempt(frequencyHz: number, nowMs: number): void {
  const profile = activeProfile();
  let match: { degreeId: string; targetHz: number } | null = null;
  for (const note of profile.notes) {
    const targetHz = note.frequencyHz * 3;
    const cents = Math.abs(1200 * Math.log2(frequencyHz / targetHz));
    if (cents <= 50) {
      match = { degreeId: note.id, targetHz };
      break;
    }
  }

  if (match === null) {
    registerHoldCandidate = null;
    return;
  }

  if (registerHoldCandidate === null || registerHoldCandidate.degreeId !== match.degreeId) {
    registerHoldCandidate = { degreeId: match.degreeId, hz: frequencyHz, sinceMs: nowMs };
    return;
  }

  const holdMs = nowMs - registerHoldCandidate.sinceMs;
  if (holdMs < 300) return;

  const previous = registerObservations.get(match.degreeId);
  // Тримаємо найдовше втримане значення: короткий спалах не має перекривати
  // справжню спробу, а повторна спроба — покращувати результат.
  if (previous === undefined || holdMs > previous.holdMs) {
    registerObservations.set(match.degreeId, {
      degreeId: match.degreeId,
      reachedHz: frequencyHz,
      holdMs,
    });
    renderRegisterSweep();
  }
}

function renderRegisterSweep(): void {
  const sweep = summariseRegisterSweep(activeProfile(), [...registerObservations.values()]);
  registerSweepSummary.textContent = sweep.sentence;
  registerSweepSummary.dataset.conclusive = String(sweep.conclusive);

  const rows = sweep.degrees.map((degree) => {
    const row = document.createElement('tr');
    row.dataset.verdict = degree.verdict;
    const label = document.createElement('th');
    label.scope = 'row';
    label.textContent = degree.label;
    const target = document.createElement('td');
    target.textContent = `${degree.targetHz.toFixed(1)} Hz`;
    const verdict = document.createElement('td');
    verdict.textContent = REGISTER_VERDICT_LABEL[degree.verdict];
    row.append(label, target, verdict);
    return row;
  });
  registerSweepRows.replaceChildren(...rows);
}

const REGISTER_VERDICT_LABEL: Record<string, string> = {
  sustained: 'тримається',
  'fell-back': 'провалилась в основну',
  between: 'не влучив',
  'not-attempted': '—',
};

function renderPitch(frequencyHz: number | null) {
  if (frequencyHz === null) {
    measuredFrequency.textContent = '—.—';
    measuredNote.textContent = 'Очікування сигналу';
    detectedNote.textContent = '';
    measuredNote.classList.remove('is-out-of-profile');
  swaraLine.textContent = '';
    centsValue.textContent = '—';
    lastAnnouncedPitch = null;
    pitchAnnouncementRegion.textContent = '';
    dialOctave.textContent = '—';
    moveDialNeedle(null);
    renderEstimators(null);
    return;
  }

  const profile = activeProfile();
  const match = autoTarget ? nearestDegree(selectableNotes(profile), frequencyHz) : null;
  const cents = match ? match.cents : centsBetween(frequencyHz, selectedNote().frequencyHz);
  const targetHz = match ? match.targetFrequencyHz : selectedNote().frequencyHz;
  if (match && match.note.id !== currentTarget.id) {
    currentTarget = match.note;
    syncTargetControls();
    highlightScale();
  }

  lastPlayedTargetHz = targetHz;
  const reference = currentTarget;
  const outOfProfile = match !== null && Math.abs(cents) > 50;
  measuredFrequency.textContent = formatHz(frequencyHz);
  const octaveNote =
    match && match.octaveShift !== 0
      ? ` · октава ${match.octaveShift > 0 ? '+' : ''}${match.octaveShift}`
      : '';
  measuredNote.textContent = outOfProfile
    ? `Поза профілем · найближча ціль ${reference.label}`
    : `Ціль ${reference.label}${octaveNote}`;
  measuredNote.classList.toggle('is-out-of-profile', outOfProfile);
  // The SVG caption below the value already supplies the cents unit.
  centsValue.textContent = formatCents(cents);

  // Озвучується не кожен кадр, а зміна, яку варто переказати вголос.
  const announcementState: PitchAnnouncementState = {
    targetId: reference.id,
    outOfProfile,
    cents,
  };
  const said = pitchAnnouncement(lastAnnouncedPitch, announcementState);
  lastAnnouncedPitch = announcementState;
  if (said !== null) {
    pitchAnnouncementRegion.textContent = said;
  }

  const tempered = nearestEqualTemperedPitch(frequencyHz, profile.referenceFrequencyHz);
  dialOctave.textContent = String(Math.floor(tempered.midi / 12) - 1);
  detectedNote.textContent = `12-TET Δ ${formatCents(tempered.cents)}¢`;

  // Свара-відлік: для індійських профілів — назва ступеня й регістр відносно
  // Са, бо «F♯4» гравцеві нічого не каже. Для західних профілів рядок
  // лишається порожнім: вигадувати свара-назви для західної гами не можна.
  const swara = swaraReadout(profile, frequencyHz, profile.tonicFrequencyHz);
  swaraLine.textContent = swara === null ? '' : formatSwaraReadout(swara);
  moveDialNeedle(frequencyHz);
  dialDescription.textContent = dialReferenceC4Hz === null
    ? `Поточний профіль ${profile.name} не містить C4.`
    : `Виміряно ${formatHz(frequencyHz, 3)} Hz (${tempered.label}); кут на октавному колі C4–C5 оновлюється за частотою. Активна ціль: ${reference.label}, ${formatHz(targetHz, 3)} Hz, ${formatCents(cents)}¢.`;
}

function loadMeasurementHistory(): MeasurementRecord[] {
  try {
    const stored = window.localStorage.getItem(MEASUREMENT_STORAGE_KEY);
    return stored ? parseMeasurementRecords(stored) : [];
  } catch {
    return [];
  }
}

function persistMeasurementHistory(): void {
  try {
    window.localStorage.setItem(MEASUREMENT_STORAGE_KEY, serializeMeasurementRecords(measurementHistory));
    measurementStorageStatus.textContent = 'Журнал зберігається локально в цьому браузері.';
  } catch {
    measurementStorageStatus.textContent = 'Не вдалося зберегти журнал у сховищі браузера; CSV-експорт усе ще доступний для поточної сесії.';
  }
}

/**
 * Show which degrees keep missing, from the measurements already stored.
 *
 * A tuner tells you about the note in front of you. This says which note you keep
 * missing - a different question, and the one practice is about.
 */
let lastPracticeSummaries: ReturnType<typeof summarisePractice> = [];
let lastPracticeMeta = { instrument: null as string | null, windowDays: null as number | null, anchoredOn: null as string | null };

function renderPracticeSummary(): void {
  // The instrument list comes from the history itself: a fixed list would go stale the
  // moment someone types a new instrument into the context field.
  const instruments = practiceInstruments(measurementHistory);
  const previous = practiceInstrumentSelect.value;
  practiceInstrumentSelect.replaceChildren();
  const allOption = document.createElement('option');
  allOption.value = '';
  allOption.textContent = 'усі';
  practiceInstrumentSelect.append(allOption);
  for (const instrument of instruments) {
    const option = document.createElement('option');
    option.value = instrument;
    option.textContent = instrument;
    practiceInstrumentSelect.append(option);
  }
  practiceInstrumentSelect.value = instruments.includes(previous) ? previous : '';
  practiceInstrumentSelect.hidden = instruments.length < 2;

  const chosen = practiceInstrumentSelect.value;
  const windowDays = Number(practiceWindowSelect.value);
  // The window is anchored on the newest measurement, not on the clock: a log filled
  // last month would otherwise look empty for reasons that have nothing to do with play.
  const newest = measurementHistory.reduce(
    (latest, item) => Math.max(latest, Date.parse(item.capturedAt) || 0),
    0,
  );
  const sinceIso = Number.isFinite(windowDays) && newest > 0
    ? new Date(newest - windowDays * 86_400_000).toISOString()
    : undefined;
  const summaries = summarisePractice(measurementHistory, {
    minimumCount: 3,
    ...(chosen === '' ? {} : { instrument: chosen }),
    ...(sinceIso === undefined ? {} : { sinceIso }),
  });
  lastPracticeSummaries = summaries;
  lastPracticeMeta = {
    instrument: chosen === '' ? null : chosen,
    windowDays: Number.isFinite(windowDays) ? windowDays : null,
    anchoredOn: newest > 0 ? new Date(newest).toISOString() : null,
  };
  exportPracticeButton.disabled = summaries.length === 0;
  practiceSummary.hidden = summaries.length === 0;
  practiceSummaryRows.replaceChildren();
  // Тренд — про час, а не про ступені: він відповідає на інше питання, ніж
  // таблиця нижче, тому стоїть окремим рядком, а не колонкою в ній.
  const trend = summariseTrend(measurementHistory, { instrument: chosen || undefined });
  practiceTrend.textContent = trend.sentence;
  practiceTrend.dataset.verdict = trend.verdict;
  if (summaries.length === 0) return;

  // Scale the bars to the worst offender so the shape is readable at any absolute level.
  const worst = Math.max(...summaries.map((item) => item.meanAbsoluteCents), 1);
  for (const summary of summaries) {
    const row = document.createElement('div');
    row.className = 'practice-row';

    const label = document.createElement('span');
    label.textContent = summary.label;

    const bar = document.createElement('span');
    bar.className = 'practice-bar';
    const fill = document.createElement('span');
    fill.className = summary.meanCents >= 0 ? 'is-sharp' : 'is-flat';
    fill.style.width = `${Math.max(2, (summary.meanAbsoluteCents / worst) * 100)}%`;
    bar.append(fill);

    const detail = document.createElement('span');
    detail.className = 'practice-note';
    const sign = summary.meanCents >= 0 ? '+' : '';
    detail.textContent = `${sign}${summary.meanCents.toFixed(1)}¢ · ${summary.count}×`;

    row.append(label, bar, detail);
    practiceSummaryRows.append(row);
  }
}

function renderMeasurementHistory(): void {
  log.replaceChildren();
  measurementCount.textContent = `${measurementHistory.length} ${measurementHistory.length === 1 ? 'запис' : 'записів'}`;
  renderPracticeSummary();
  exportMeasurementsButton.disabled = measurementHistory.length === 0;

  if (measurementHistory.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'log-empty';
    empty.textContent = 'Після запуску мікрофона тут з’являться вимірювання.';
    log.append(empty);
    return;
  }

  for (const record of measurementHistory.slice(0, 20)) {
    const row = document.createElement('div');
    row.className = 'log-row';
    const time = document.createElement('span');
    time.textContent = new Date(record.capturedAt).toLocaleString('uk-UA', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const pitch = document.createElement('strong');
    pitch.textContent = `${formatHz(record.measuredFrequencyHz, 2)} Hz`;
    const context = [record.instrument, record.fingering].filter(Boolean).join(' · ');
    const saSourceLabel = record.saSource === 'manual' ? 'вручну'
      : record.saSource === 'measured' ? 'виміряно'
      : record.saSource === 'imported' ? 'імпортовано'
      : record.saSource === 'a4-anchor' ? 'від A4'
      : '';
    const saDetail = record.saFrequencyHz === null
      ? ''
      : `Sa ${formatHz(record.saFrequencyHz)} Hz · ${saSourceLabel}`;
    const detail = document.createElement('span');
    detail.textContent =
      `${record.profileName} · ${record.targetLabel} · ${formatCents(record.centsDeviation)}¢` +
      `${context ? ` · ${context}` : ''}${saDetail ? ` · ${saDetail}` : ''}`;
    row.title = [
      record.profileSource,
      record.mouthpiece,
      record.reed,
      record.reedStrength,
      record.temperatureC === null ? '' : `${record.temperatureC} °C`,
      record.humidityPercent === null ? '' : `${record.humidityPercent}% RH`,
      record.notes,
    ].filter(Boolean).join(' · ');
    row.append(time, pitch, detail);
    log.append(row);
  }
}

function optionalContextNumber(input: HTMLInputElement, label: string): number | null {
  if (input.value.trim() === '') return null;
  const value = Number(input.value);
  if (!Number.isFinite(value)) throw new TypeError(`${label}: введіть коректне число.`);
  return value;
}

function readMeasurementContext(): MeasurementContext {
  const temperatureC = optionalContextNumber(temperatureInput, 'Температура');
  const humidityPercent = optionalContextNumber(humidityInput, 'Вологість');
  if (temperatureC !== null && (temperatureC < -50 || temperatureC > 70)) {
    throw new RangeError('Температура має бути в межах від −50 до 70 °C.');
  }
  if (humidityPercent !== null && (humidityPercent < 0 || humidityPercent > 100)) {
    throw new RangeError('Вологість має бути в межах від 0 до 100%.');
  }
  return {
    instrument: instrumentInput.value.trim(),
    fingering: fingeringInput.value.trim(),
    mouthpiece: mouthpieceInput.value.trim(),
    reed: reedInput.value.trim(),
    reedStrength: reedStrengthInput.value.trim(),
    temperatureC,
    humidityPercent,
    notes: measurementNotesInput.value.trim(),
  };
}

function makeMeasurementRecord(
  frequencyHz: number,
  cents: number,
  target: TuningNote,
): MeasurementRecord {
  const profile = activeProfile();
  const capturedAt = new Date().toISOString();
  const tempered = nearestEqualTemperedPitch(frequencyHz, profile.referenceFrequencyHz);
  const context = readMeasurementContext();
  const saSnapshot = measurementSaSnapshot(profile);
  return {
    id: capturedAt,
    capturedAt,
    profileId: profile.id,
    profileName: profile.name,
    profileSource: profile.source,
    referenceA4Hz: referenceA4Hz,
    ...saSnapshot,
    tonicLabel: profile.tonicLabel,
    targetId: target.id,
    targetLabel: target.label,
    targetRatioNumerator: target.ratio.numerator,
    targetRatioDenominator: target.ratio.denominator,
    targetFrequencyHz: target.frequencyHz,
    measuredFrequencyHz: frequencyHz,
    measuredPitch12Tet: tempered.label,
    centsDeviation: cents,
    yinPeriodicity: lastYinPeriodicity,
    mpmFrequencyHz: lastMpmFrequency,
    autocorrelationFrequencyHz: lastAutocorrelationFrequency,
    autocorrelationPeriodicity: lastAutocorrelationFrequency === null ? null : lastAutocorrelationPeriodicity,
    beatHz: beatRateHz(frequencyHz, target.frequencyHz),
    ...context,
  };
}

function addLog(record: MeasurementRecord): void {
  const now = Date.parse(record.capturedAt);
  if (now - lastLogAt < 1800) return;
  lastLogAt = now;
  measurementHistory = [record, ...measurementHistory].slice(0, MAX_MEASUREMENT_RECORDS);
  persistMeasurementHistory();
  renderMeasurementHistory();
}

function exportMeasurementHistory(): void {
  if (measurementHistory.length === 0) return;
  const csv = serializeMeasurementCsv(measurementHistory);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `natural-tuner-measurements-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderAll() {
  profileSelect.value = activeProfileId;
  const profile = activeProfile();
  const notes = selectableNotes(profile);
  currentTarget = notes.find((item) => item.id === currentTarget.id) ?? notes[0]!;
  manualTargetId = currentTarget.id;
  renderProfileMeta();
  renderTargetOptions();
  syncTargetControls();
  renderScale();
  renderDialProfile();
  renderIntervalOptions();
  renderChordOptions();
}

/* ----- reference pitch ---------------------------------------------------- */

/**
 * Rebuild every profile after Sa changes.
 *
 * Kept separate from applyReference so that a Sa change never rewrites the A4
 * setting and an A4 change never silently moves a manually set Sa - the two are
 * independent by design, and criterion 1 of issue #35 tests exactly that.
 */
function refreshProfiles() {
  const previousId = currentTarget.id;
  profiles = resolveProfiles(referenceA4Hz);
  renderReferenceExplainer();
renderRegisterSweep();
  const profile = activeProfile();
  currentTarget = selectableNotes(profile).find((item) => item.id === previousId) ?? selectableNotes(profile)[0]!;
  manualTargetId = currentTarget.id;
  stopTones();
  renderAll();
  renderPitch(lastStableFrequency);
}

/**
 * Пояснює, що саме змінює обрана опора — і що не змінює.
 *
 * Питання «432 чи 440» виникає в кожного, хто відкриває тюнер, і найчастіша
 * помилка — думати, що це про стрій. Це про калібрування: інтервали лишаються
 * відношеннями, змінюється лише те, на якій висоті вони лежать.
 */
function renderReferenceExplainer(): void {
  const facts = describeReferencePitch(referenceA4Hz);
  referenceExplainer.textContent = facts.sentence;
  referenceExplainer.dataset.pythagorean = String(facts.isPythagoreanFromC256);
}

function applyReference(referenceHz: number) {
  const previousId = currentTarget.id;
  referenceA4Hz = referenceHz;
  profiles = resolveProfiles(referenceA4Hz);
  renderReferenceExplainer();
  const profile = activeProfile();
  currentTarget = selectableNotes(profile).find((item) => item.id === previousId) ?? selectableNotes(profile)[0]!;
  manualTargetId = currentTarget.id;
  stopTones();
  renderAll();
  renderPitch(lastStableFrequency);
}

referenceSelect.addEventListener('change', () => {
  const value = referenceSelect.value;
  if (value === 'custom') {
    referenceCustom.hidden = false;
    referenceCustom.focus();
    referenceCustom.select();
    return;
  }
  referenceCustom.hidden = true;
  applyReference(Number(value));
});

saCustom.addEventListener('change', () => {
  clearMeasuredSaCandidate();
  const persisted = applyManualSa(saCustom.value);
  saCaptureStatus.textContent = manualSaHz === null
    ? 'Sa повернуто до опори A4.'
    : persisted
      ? 'Ручну Sa збережено локально.'
      : 'Ручну Sa застосовано, але браузер не дозволив локальне збереження.';
});

referenceCustom.addEventListener('change', () => {
  const value = Number(referenceCustom.value);
  if (!Number.isFinite(value) || value < 380 || value > 470) {
    referenceCustom.value = String(referenceA4Hz);
    return;
  }
  applyReference(value);
});

/* ----- profile and target selection -------------------------------------- */

profileSelect.addEventListener('change', () => {
  clearMeasuredSaCandidate();
  activeProfileId = profileSelect.value;
  currentTarget = selectableNotes(activeProfile())[0]!;
  manualTargetId = currentTarget.id;
  stopTones();
  renderAll();
  renderPitch(lastStableFrequency);
});

targetSelect.addEventListener('change', () => {
  autoTarget = false;
  autoTargetInput.checked = false;
  manualTargetId = targetSelect.value;
  currentTarget = selectedNote();
  syncTargetControls();
  highlightScale();
  renderPitch(lastStableFrequency);
});

autoTargetInput.addEventListener('change', () => {
  autoTarget = autoTargetInput.checked;
  if (!autoTarget) manualTargetId = currentTarget.id;
  syncTargetControls();
  renderPitch(lastStableFrequency);
});

/* ----- reference tones ---------------------------------------------------- */

function stopTones() {
  tonePlaybackGeneration += 1;
  tonePlayer.stop();
  toneStatus.textContent = 'Звук зупинено';
  toneStatus.classList.remove('is-playing');
  intervalPlaybackStatus.textContent = 'Прослуховування зупинено';
  intervalPlaybackStatus.classList.remove('is-playing');
  chordPlaybackStatus.textContent = 'Прослуховування зупинено';
  chordPlaybackStatus.classList.remove('is-playing');
  stopToneButton.disabled = true;
  stopIntervalButton.disabled = true;
  stopChordButton.disabled = true;
}

async function playTones(label: string, frequencies: number[], source: PlaybackSource = 'reference'): Promise<void> {
  stopTones();
  const generation = ++tonePlaybackGeneration;
  const stopButton = source === 'interval' ? stopIntervalButton : source === 'chord' ? stopChordButton : stopToneButton;
  const status = source === 'interval' ? intervalPlaybackStatus : source === 'chord' ? chordPlaybackStatus : toneStatus;
  stopButton.disabled = false;
  try {
    await tonePlayer.play(frequencies, { gain: toneLevelToGain(Number(toneLevelInput.value)).gain });
    if (generation !== tonePlaybackGeneration || !tonePlayer.isPlaying) return;
    const beats = frequencies.length > 1 ? ` · биття ${beatRateHz(frequencies[0]!, frequencies[1]!).toFixed(2)} Hz` : '';
    toneStatus.textContent = `Грає: ${label}${beats}`;
    toneStatus.classList.add('is-playing');
    if (source !== 'reference') {
      status.textContent = `Грає: ${label}`;
      status.classList.add('is-playing');
    }
  } catch {
    if (generation !== tonePlaybackGeneration) return;
    stopTones();
    status.textContent = 'Не вдалося відтворити звук';
  }
}

playTonicButton.addEventListener('click', () => {
  void playTones('базову ноту', [activeProfile().tonicFrequencyHz]);
});

playTargetButton.addEventListener('click', () => {
  void playTones('ціль', [lastPlayedTargetHz ?? currentTarget.frequencyHz]);
});

practiceInstrumentSelect.addEventListener('change', () => renderPracticeSummary());
practiceWindowSelect.addEventListener('change', () => renderPracticeSummary());

exportPracticeButton.addEventListener('click', () => {
  // Export what is on screen, not what the history contains: a filtered summary that
  // exports the unfiltered data would be a different document under the same button.
  if (lastPracticeSummaries.length === 0) return;
  const csv = serializePracticeSummaryCsv(lastPracticeSummaries, lastPracticeMeta);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `natural-tuner-practice-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});

toneLevelInput.value = String(DEFAULT_TONE_LEVEL);
toneLevelInput.addEventListener('input', () => {
  // Changing the level while a tone is sounding restarts it: a slider that only takes
  // effect on the next click reads as broken.
  if (tonePlayer.isPlaying) {
    const playing = tonePlayer.frequencies;
    void tonePlayer.play([...playing], { gain: toneLevelToGain(Number(toneLevelInput.value)).gain });
  }
});

const playDroneButton = byId<HTMLButtonElement>('play-drone');
const droneCompanionSelect = byId<HTMLSelectElement>('drone-companion');

function droneCompanion(): 'pa' | 'ma' | 'none' {
  const value = droneCompanionSelect.value;
  return value === 'ma' || value === 'none' ? value : 'pa';
}

const captureSaButton = byId<HTMLButtonElement>('capture-sa');
const acceptSaCandidateButton = byId<HTMLButtonElement>('accept-sa-candidate');
const saCaptureStatus = byId<HTMLElement>('sa-capture-status');
const resetSaButton = byId<HTMLButtonElement>('reset-sa');

function clearMeasuredSaCandidate(): void {
  pendingMeasuredSa = null;
  acceptSaCandidateButton.hidden = true;
  acceptSaCandidateButton.disabled = true;
}

captureSaButton.addEventListener('click', () => {
  const result = measureSa(saMeasurementFrames);
  if (result.status !== 'candidate') {
    clearMeasuredSaCandidate();
    saCaptureStatus.textContent = result.reason;
    return;
  }
  pendingMeasuredSa = result;
  acceptSaCandidateButton.hidden = false;
  acceptSaCandidateButton.disabled = false;
  saCaptureStatus.textContent =
    `Кандидат Sa: ${formatHz(result.frequencyHz, 2)} Hz · розкид ${result.spreadCents.toFixed(1)}¢ · ${result.usableFrames} кадрів. Перевірте звучання й підтвердьте окремою кнопкою.`;
});

acceptSaCandidateButton.addEventListener('click', () => {
  const candidate = pendingMeasuredSa;
  if (!candidate) return;
  if (!activeProfile().raga) {
    clearMeasuredSaCandidate();
    saCaptureStatus.textContent = 'Виберіть профіль раґи, перш ніж приймати Sa.';
    return;
  }
  const cents = centsBetween(candidate.frequencyHz, activeProfile().tonicFrequencyHz);
  clearMeasuredSaCandidate();
  const persisted = applyManualSa(String(candidate.frequencyHz), 'measured');
  saCaptureStatus.textContent =
    `Sa підтверджено: ${formatHz(candidate.frequencyHz, 2)} Hz · ${cents >= 0 ? '+' : ''}${cents.toFixed(1)}¢ від попередньої бази. ${persisted ? 'Збережено локально.' : 'Не вдалося зберегти в цьому браузері.'}`;
});

resetSaButton.addEventListener('click', () => {
  if (manualSaHz === null) return;
  manualSaHz = null;
  manualSaSource = 'manual';
  manualSaSavedAt = null;
  const removed = removeSavedSaSetting();
  clearMeasuredSaCandidate();
  refreshProfiles();
  saCaptureStatus.textContent = removed
    ? 'Sa скинуто до значення від A4; локальний запис видалено.'
    : 'Sa скинуто до значення від A4, але локальний запис не вдалося видалити.';
});

droneCompanionSelect.addEventListener('change', () => {
  // A select that only takes effect on the next click reads as broken.
  if (tonePlayer.isPlaying) {
    playDroneButton.click();
  }
});

playDroneButton.addEventListener('click', () => {
  // A tanpura drone is what an Indian player tunes against: Sa with its pure fifth.
  // Tempering it would make the drone beat against itself, which is the opposite of
  // what it is for.
  const drone = buildDrone(activeProfile(), { companion: droneCompanion(), upperSa: true });
  const names = drone.map((tone) => (tone.role === 'sa-upper' ? "Sa'" : tone.role === 'sa' ? 'Sa' : tone.role === 'pa' ? 'Pa' : 'Ma'));
  void playTones(`дрон ${names.join(' + ')}`, drone.map((tone) => tone.frequencyHz));
});

playBothButton.addEventListener('click', () => {
  const tonic = activeProfile().tonicFrequencyHz;
  const target = lastPlayedTargetHz ?? currentTarget.frequencyHz;
  void playTones('базова нота + ціль', [tonic, target]);
});

stopToneButton.addEventListener('click', stopTones);
stopIntervalButton.addEventListener('click', stopTones);
stopChordButton.addEventListener('click', stopTones);

intervalFirstSelect.addEventListener('change', () => {
  intervalFirstId = intervalFirstSelect.value;
  updateIntervalComparison();
});

intervalSecondSelect.addEventListener('change', () => {
  intervalSecondId = intervalSecondSelect.value;
  updateIntervalComparison();
});

playIntervalButton.addEventListener('click', () => {
  const [first, second] = selectedIntervalNotes();
  void playTones(`${first.label} → ${second.label}`, [first.frequencyHz, second.frequencyHz], 'interval');
});

chordFirstSelect.addEventListener('change', () => {
  chordNoteIds[0] = chordFirstSelect.value;
  updateChordAnalysis();
});

chordSecondSelect.addEventListener('change', () => {
  chordNoteIds[1] = chordSecondSelect.value;
  updateChordAnalysis();
});

chordThirdSelect.addEventListener('change', () => {
  chordNoteIds[2] = chordThirdSelect.value;
  updateChordAnalysis();
});

playChordButton.addEventListener('click', () => {
  const chord = selectedChordNotes();
  void playTones(chord.map((note) => note.label).join(' + '), chord.map((note) => note.frequencyHz), 'chord');
});

/* ----- microphone --------------------------------------------------------- */

function median(values: number[]): number {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.floor(ordered.length / 2)] ?? 0;
}

/** Keep the displayed pitch on the previous octave until the jump is confirmed. */
function stabilize(frequencyHz: number): number {
  if (lastStableFrequency === null) return frequencyHz;
  const folded = correctOctaveError(frequencyHz, lastStableFrequency, 45);
  if (folded === frequencyHz) {
    octaveSuspectFrames = 0;
    return frequencyHz;
  }
  octaveSuspectFrames += 1;
  return octaveSuspectFrames < 3 ? lastStableFrequency : folded;
}

function renderEstimators(measuredHz: number | null) {
  if (measuredHz === null) {
    lastMpmFrequency = null;
    lastAutocorrelationFrequency = null;
    lastAutocorrelationPeriodicity = 0;
    frameQuality.textContent = 'кадр —';
    frameQuality.className = 'quality-chip';
    estimatorNote.textContent = 'YIN · MPM · автокореляція';
    estimatorNote.title = 'Очікування стабільного сигналу від мікрофона.';
    estimatorNote.classList.remove('is-mismatch');
    beatReadout.textContent = '';
    return;
  }

  const targetHz = lastPlayedTargetHz ?? currentTarget.frequencyHz;
  const quality = Math.round(lastYinPeriodicity * 100);
  frameQuality.textContent = `кадр ${quality}%`;
  frameQuality.className = `quality-chip${quality >= 80 ? ' is-good' : quality < 55 ? ' is-weak' : ''}`;

  const comparisons: string[] = [`YIN ${formatHz(measuredHz)} Hz`];
  const deltas: number[] = [];
  if (lastMpmFrequency === null) {
    comparisons.push('MPM шукає…');
  } else {
    const delta = 1200 * Math.log2(lastMpmFrequency / measuredHz);
    deltas.push(delta);
    comparisons.push(`MPM ${formatHz(lastMpmFrequency)} Hz (${formatCents(delta)}¢)`);
  }
  if (lastAutocorrelationFrequency === null) {
    comparisons.push('автокореляція шукає…');
  } else {
    const delta = 1200 * Math.log2(lastAutocorrelationFrequency / measuredHz);
    deltas.push(delta);
    comparisons.push(`AC ${formatHz(lastAutocorrelationFrequency)} Hz (${formatCents(delta)}¢)`);
  }
  estimatorNote.textContent = comparisons.join(' · ');
  estimatorNote.title = `Періодичність YIN: ${(lastYinPeriodicity * 100).toFixed(0)}%; автокореляція: ${(lastAutocorrelationPeriodicity * 100).toFixed(0)}%.`;
  estimatorNote.classList.toggle('is-mismatch', deltas.some((delta) => Math.abs(delta) > 10));

  const beat = beatRateHz(measuredHz, targetHz);
  beatReadout.textContent = beat <= 0.02 ? 'биття ≈ 0' : beat < 20 ? `биття ${beat.toFixed(2)} Hz` : '';
}

function renderLiveOscillogram(samples: Float32Array, sampleRate: number, fundamentalHz: number | null): void {
  const mode = oscillogramModeSelect.value as OscillogramMode;
  const frameStartTimeSeconds = audioContext
    ? Math.max(0, audioContext.currentTime - samples.length / sampleRate)
    : 0;
  const rendered = drawCircularOscillogram(
    oscillogramCanvas,
    samples,
    sampleRate,
    fundamentalHz,
    mode,
    frameStartTimeSeconds,
  );
  if (rendered) {
    oscillogramStatus.textContent =
      mode === 'polar'
        ? 'Часове вікно розгорнуте по колу; радіус показує знак і форму амплітуди.'
        : mode === 'phase-locked'
          ? 'Фаза прив’язана до впевненої виміряної основної частоти.'
          : 'Фазовий портрет: x[n] проти x[n + затримка чверті періоду].';
  } else if (mode !== 'polar' && (fundamentalHz === null || fundamentalHz <= 0)) {
    oscillogramStatus.textContent = 'Режим потребує впевненої виміряної f₀; тюнер зараз не заблокований.';
  } else {
    oscillogramStatus.textContent = 'Сигнал відсутній або нижчий за поріг відображення.';
  }
}

function renderHarmonics(spectrum: Spectrum | null, fundamentalHz: number | null): void {
  if (!spectrum) {
    harmonicsTable.replaceChildren();
    spectrumStatus.textContent = 'Кадр закороткий для спектра.';
    return;
  }
  let framePeak = 0;
  for (let bin = 1; bin < spectrum.magnitudes.length; bin += 1) {
    framePeak = Math.max(framePeak, spectrum.magnitudes[bin]!);
  }
  if (framePeak < MIN_SPECTRUM_PEAK) {
    harmonicsTable.replaceChildren();
    spectrumStatus.textContent = 'Сигнал відсутній або нижчий за поріг відображення.';
    return;
  }
  if (fundamentalHz === null || fundamentalHz <= 0) {
    harmonicsTable.replaceChildren();
    spectrumStatus.textContent = 'Немає стабільної висоти — парціали не з чим порівнювати.';
    return;
  }

  const peaks = findHarmonics(spectrum, fundamentalHz, 8);
  harmonicsTable.replaceChildren();
  if (peaks.length === 0) {
    spectrumStatus.textContent = 'Піків не знайдено.';
    return;
  }

  for (const peak of peaks) {
    const row = document.createElement('div');
    row.className = `harmonic-row${peak.partial === 1 ? ' is-fundamental' : ''}`;

    const index = document.createElement('span');
    index.className = 'harmonic-index';
    index.textContent = String(peak.partial);

    const expected = document.createElement('span');
    expected.className = 'harmonic-expected';
    expected.textContent = `${formatHz(peak.expectedHz, 1)} Hz`;

    const measured = document.createElement('span');
    measured.className = 'harmonic-measured';
    measured.textContent = `${formatHz(peak.peakHz, 1)} Hz`;

    const cents = document.createElement('span');
    cents.className = 'harmonic-cents';
    cents.textContent = `${formatCents(peak.cents)}¢`;
    cents.title = 'Відхилення парціала від ідеального n × f₀';

    const level = document.createElement('div');
    level.className = 'harmonic-level';
    const bar = document.createElement('span');
    bar.style.width = `${Math.max(2, Math.min(100, ((peak.relativeDb + 40) / 40) * 100))}%`;
    level.append(bar);

    row.append(index, expected, measured, cents, level);
    harmonicsTable.append(row);
  }

  const weakFundamental = peaks[0]!.relativeDb < -20;
  spectrumStatus.textContent = `${peaks.length} парціалів · f₀ ${formatHz(fundamentalHz)} Hz · ${spectrum.binHz.toFixed(1)} Hz/бін${weakFundamental ? ' · основний тон слабкий' : ''}`;
  return;
}

function clearAnalysis() {
  lastMpmFrequency = null;
  lastAutocorrelationFrequency = null;
  lastAutocorrelationPeriodicity = 0;
  lastYinPeriodicity = 0;
  analysisFrameCounter = 0;
  lastAnalysisAt = 0;
  lastSpectrogramAt = 0;
  latestSpectrum = null;
  pendingSpectrogramSpectrum = null;
  lastPitchHistoryRenderAt = 0;
  pitchHistory.clear();
  renderPitchHistory();
  spectrogramCanvas.dataset.frameCount = '0';
  harmonicsTable.replaceChildren();
  spectrumStatus.textContent = 'Увімкни мікрофон, щоб побачити парціали виміряного тону.';
  drawSpectrumAnalyzer(spectrogramCanvas, null, selectableNotes(activeProfile()), currentTarget.id);
  renderLiveOscillogram(new Float32Array(0), 48_000, null);
  spectrogramStatus.textContent = 'Увімкни мікрофон, щоб побачити поточний спектр 20 Гц–20 кГц.';
  renderEstimators(null);
}

function tick() {
  if (!analyser || !sampleBuffer || !audioContext) return;
  if (traceRecorder.state === 'recording' && traceStartedAt > 0 &&
      performance.now() - traceStartedAt >= ORNAMENT_RECORDING_LIMIT_MS) {
    void stopOrnamentRecording();
  }
  analyser.getFloatTimeDomainData(sampleBuffer);
  const now = Date.now();

  if (now - lastAnalysisAt >= 30) {
    lastAnalysisAt = now;
    analysisFrameCounter += 1;
    const sampleRate = audioContext.sampleRate;
    const analysisSamples =
      sampleBuffer.length > 4096 ? sampleBuffer.subarray(sampleBuffer.length - 4096) : sampleBuffer;
    const estimate = detectPitchYin(analysisSamples, sampleRate, {
      minFrequencyHz: 65,
      maxFrequencyHz: 1000,
      threshold: 0.16,
    });

    let liveFrequency: number | null = null;
    if (estimate && estimate.periodicity >= 0.55) {
      saMeasurementFrames.push({ frequencyHz: estimate.frequencyHz, periodicity: estimate.periodicity });
      if (saMeasurementFrames.length > MAX_SA_FRAME_SAMPLES) saMeasurementFrames.shift();
      lastYinPeriodicity = estimate.periodicity;
      recentFrequencies.push(stabilize(estimate.frequencyHz));
      if (recentFrequencies.length > 5) recentFrequencies.shift();
      const smoothed = median(recentFrequencies);
      lastStableFrequency = smoothed;
      lastValidAt = now;
      liveFrequency = smoothed;
      if (traceRecorder.state === 'recording') {
        traceRecorder.add(performance.now() - traceStartedAt, smoothed);
      }
      noteRegisterAttempt(smoothed, now);
      if (traceRecorder.state === 'complete') void stopOrnamentRecording();
      renderPitch(smoothed);
      const match = autoTarget ? nearestDegree(selectableNotes(activeProfile()), smoothed) : null;
      const note = match ? match.note : selectedNote();
      const pitchHistoryTargetHz = match ? match.targetFrequencyHz : note.frequencyHz;
      const cents = match ? match.cents : centsBetween(smoothed, note.frequencyHz);
      if (dialReferenceC4Hz !== null) {
        pitchHistory.add(performance.now(), smoothed, pitchHistoryTargetHz);
      }
      try {
        addLog(makeMeasurementRecord(smoothed, cents, note));
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'невідома помилка';
        measurementStorageStatus.textContent = detail;
      }
    } else if (lastValidAt !== 0 && now - lastValidAt > 900) {
      lastValidAt = 0;
      lastStableFrequency = null;
      saMeasurementFrames = [];
      renderPitch(null);
    }

    const mpm = detectPitchMpm(analysisSamples, sampleRate, {
      minFrequencyHz: 65,
      maxFrequencyHz: 1000,
    });
    lastMpmFrequency = mpm ? mpm.frequencyHz : null;
    renderEstimators(liveFrequency ?? lastStableFrequency);

    if (analysisFrameCounter % 2 === 0) {
      const autocorrelation = detectPitchAutocorrelation(analysisSamples, sampleRate, {
        minFrequencyHz: 65,
        maxFrequencyHz: 1000,
        threshold: 0.65,
      });
      lastAutocorrelationFrequency = autocorrelation?.frequencyHz ?? null;
      lastAutocorrelationPeriodicity = autocorrelation?.periodicity ?? 0;
      renderEstimators(liveFrequency ?? lastStableFrequency);
    }

    renderLiveOscillogram(sampleBuffer, sampleRate, liveFrequency ?? lastStableFrequency);

    // One FFT per 30 ms analysis frame. Keep a per-bin maximum for the 100 ms
    // display cadence so a short attack is not lost between spectrum redraws.
    latestSpectrum = computeSpectrum(removePcmDcOffset(sampleBuffer), sampleRate);
    pendingSpectrogramSpectrum = mergeSpectrumMaximum(pendingSpectrogramSpectrum, latestSpectrum);

    const visualNow = performance.now();
    if (visualNow - lastSpectrogramAt >= 100) {
      lastSpectrogramAt = visualNow;
      renderHarmonics(latestSpectrum, liveFrequency ?? lastStableFrequency);
      const spectrumFrame = pendingSpectrogramSpectrum;
      pendingSpectrogramSpectrum = null;
      drawSpectrumAnalyzer(
        spectrogramCanvas,
        spectrumFrame,
        selectableNotes(activeProfile()),
        currentTarget.id,
        liveFrequency ?? lastStableFrequency,
      );
      spectrogramCanvas.dataset.lastFrameAtMs = visualNow.toFixed(1);
      delete spectrogramCanvas.dataset.lastSpectrumError;
      const peakHz = Number(spectrogramCanvas.dataset.peakFrequencyHz ?? 0);
      const peakDb = Number(spectrogramCanvas.dataset.peakLevelDb ?? -100);
      spectrogramStatus.textContent = spectrumFrame
        ? '20 Гц → 20 кГц · логарифмічна шкала · рівень dBFS · пік ' +
          (peakHz > 0 ? peakHz.toFixed(0) + ' Гц / ' + peakDb.toFixed(0) + ' dBFS · ' : '') +
          'кадрів: ' + String(spectrogramCanvas.dataset.frameCount ?? '0')
        : 'Сигнал відсутній або нижчий за поріг відображення.';
    }
  }

  const pitchHistoryNow = performance.now();
  if (pitchHistoryNow - lastPitchHistoryRenderAt >= 80) {
    lastPitchHistoryRenderAt = pitchHistoryNow;
    renderPitchHistory(pitchHistoryNow);
  }

  animationFrame = requestAnimationFrame(tick);
}

oscillogramModeSelect.addEventListener('change', () => {
  if (sampleBuffer && audioContext) {
    renderLiveOscillogram(sampleBuffer, audioContext.sampleRate, lastStableFrequency);
  } else {
    oscillogramStatus.textContent = 'Увімкни мікрофон, щоб переглянути цей режим.';
  }
});

function setStatus(active: boolean, message: string) {
  audioStatus.textContent = message;
  audioStatus.classList.toggle('status-live', active);
  audioStatus.classList.toggle('status-idle', !active);
  startButton.disabled = active;
  stopButton.disabled = !active;
}

async function startMicrophone() {
  errorMessage.hidden = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Цей браузер не надає доступу до мікрофона. Відкрий сторінку через HTTPS або localhost у сучасному браузері.');
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    audioContext = new AudioContext();
    await audioContext.resume();
    const source = audioContext.createMediaStreamSource(stream);
    microphoneSource = source;
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);
    sampleBuffer = new Float32Array(analyser.fftSize);
    recentFrequencies = [];
    saMeasurementFrames = [];
    clearMeasuredSaCandidate();
    lastStableFrequency = null;
    lastValidAt = 0;
    octaveSuspectFrames = 0;
    clearAnalysis();
    setStatus(true, 'Мікрофон активний');
    animationFrame = requestAnimationFrame(tick);
  } catch (error) {
    errorMessage.textContent = microphoneStartErrorMessage(error);
    errorMessage.hidden = false;
    await stopMicrophone('Не вдалося ввімкнути мікрофон');
  }
}

async function stopMicrophone(statusMessage = 'Мікрофон вимкнено'): Promise<void> {
  // Do not close the AudioContext while addModule() or the final Worklet block is pending.
  if (ornamentStartPromise) await ornamentStartPromise;
  if (ornamentStopPromise) {
    await ornamentStopPromise;
  } else if (ornamentAudioRecorder || traceRecorder.state === 'recording' || traceRecorder.state === 'complete') {
    await stopOrnamentRecording();
  }

  microphoneSource?.disconnect();
  microphoneSource = null;
  cancelAnimationFrame(animationFrame);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  analyser = null;
  sampleBuffer = null;
  if (audioContext) {
    try { await audioContext.close(); } catch { /* The context may already be closed. */ }
  }
  audioContext = null;
  recentFrequencies = [];
  saMeasurementFrames = [];
  clearMeasuredSaCandidate();
  lastStableFrequency = null;
  lastValidAt = 0;
  renderPitch(null);
  clearAnalysis();
  setStatus(false, statusMessage);
}

function showProfileIoError(message: string): void {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
  profileIoStatus.textContent = 'Помилка імпорту/експорту профілю';
}

function exportActiveProfile(): void {
  const definition = allProfileDefinitions().find((item) => item.id === activeProfileId);
  if (!definition) {
    showProfileIoError('Не вдалося знайти визначення активного профілю.');
    return;
  }
  try {
    const json = serializeProfileDefinition(definition);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${definition.id}.natural-tuner.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    profileIoStatus.textContent = `Експортовано: ${definition.name}`;
    errorMessage.hidden = true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'невідома помилка';
    showProfileIoError(`Не вдалося експортувати профіль: ${detail}`);
  }
}

async function importProfileFile(): Promise<void> {
  const file = profileFileInput.files?.[0];
  if (!file) return;
  errorMessage.hidden = true;
  try {
    const definition = parseProfileDefinition(await file.text());
    if (allProfileDefinitions().some((item) => item.id === definition.id)) {
      throw new Error(`Профіль з ID "${definition.id}" уже існує. Змініть ID у JSON або приберіть дублікат.`);
    }

    importedProfileDefinitions.push(definition);
    persistImportedProfiles();
    profiles = resolveProfiles(referenceA4Hz);
    addProfileOption(definition);
    activeProfileId = definition.id;
    currentTarget = selectableNotes(activeProfile())[0]!;
    manualTargetId = currentTarget.id;
    profileSelect.value = activeProfileId;
    stopTones();
    renderAll();
    renderPitch(lastStableFrequency);
    profileIoStatus.textContent = `Імпортовано: ${definition.name}`;
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'невідома помилка';
    showProfileIoError(`Не вдалося імпортувати JSON-профіль: ${detail}`);
  } finally {
    profileFileInput.value = '';
  }
}

async function importTableFile(): Promise<void> {
  const file = tableFileInput.files?.[0];
  if (!file) return;
  errorMessage.hidden = true;
  try {
    const id = `table-${file.name.replace(/\.csv$/iu, '').replace(/[^\w.-]+/gu, '-').toLowerCase()}`;
    if (allProfileDefinitions().some((item) => item.id === id)) {
      throw new Error(`Профіль з ID "${id}" уже існує. Перейменуйте файл або приберіть дублікат.`);
    }

    // The table cannot say what its origin is relative to A4, so the anchor stays at
    // the documented default and `source` carries the assumption into the profile.
    const text = await file.text();
    const definition = importTuningTable(text, {
      id,
      name: `Таблиця · ${file.name}`,
      source: `Імпортований CSV ${file.name}, ${new Date().toISOString().slice(0, 10)}`,
    });

    // The file carries measured frequencies as well as ratios. Saying so when they
    // disagree is the difference between importing a table and trusting it.
    const drift = findTableDrift(parseTuningTableCsv(text));

    importedProfileDefinitions.push(definition);
    persistImportedProfiles();
    profiles = resolveProfiles(referenceA4Hz);
    addProfileOption(definition);
    activeProfileId = definition.id;
    currentTarget = selectableNotes(activeProfile())[0]!;
    manualTargetId = currentTarget.id;
    profileSelect.value = activeProfileId;
    stopTones();
    renderAll();
    renderPitch(lastStableFrequency);
    profileIoStatus.textContent =
      drift.length === 0
        ? `Імпортовано таблицю: ${definition.notes.length} ступенів, частоти збігаються з відношеннями`
        : `Імпортовано таблицю: ${definition.notes.length} ступенів, але ${drift.length} частот не збігаються з відношеннями (${drift[0]!.label}: ${drift[0]!.cents.toFixed(1)}¢)`;
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'невідома помилка';
    showProfileIoError(`Не вдалося імпортувати CSV-таблицю: ${detail}`);
  } finally {
    tableFileInput.value = '';
  }
}

exportProfileButton.addEventListener('click', exportActiveProfile);
importProfileButton.addEventListener('click', () => profileFileInput.click());
// Say what came back from the store, and say plainly if part of it could not be read -
// a profile silently missing after a reload looks like a bug in the import.
if (restoredImportedProfiles > 0 || rejectedImportedProfiles > 0) {
  profileIoStatus.textContent = rejectedImportedProfiles > 0
    ? `Відновлено ${restoredImportedProfiles} профілів; ${rejectedImportedProfiles} не вдалося прочитати.`
    : `Відновлено ${restoredImportedProfiles} збережених профілів.`;
}

profileFileInput.addEventListener('change', () => void importProfileFile());
importTableButton.addEventListener('click', () => tableFileInput.click());
tableFileInput.addEventListener('change', () => void importTableFile());

startButton.addEventListener('click', () => void startMicrophone());
stopButton.addEventListener('click', () => void stopMicrophone());
byId<HTMLButtonElement>('clear-log').addEventListener('click', () => {
  measurementHistory = [];
  lastLogAt = 0;
  persistMeasurementHistory();
  renderMeasurementHistory();
  measurementStorageStatus.textContent = 'Журнал очищено з локального сховища.';
});
exportMeasurementsButton.addEventListener('click', exportMeasurementHistory);
window.addEventListener('pagehide', () => {
  void stopMicrophone();
  stopTones();
});

function updateConnectionStatus(): void {
  const online = navigator.onLine;
  connectionStatus.textContent = online ? 'Онлайн' : 'Офлайн · кеш';
  connectionStatus.classList.toggle('is-offline', !online);
  connectionStatus.title = online
    ? 'Мережа доступна. Застосунок також кешується для офлайн-роботи.'
    : 'Мережа недоступна. Відкриті ресурси доступні з локального кешу.';
}


/**
 * Таблиця положень отворів для поточних чисел у полях.
 *
 * Рахує за виміряною нотою, а не за кресленням: фізична довжина й акустична —
 * різні речі, і саме тому на вході нота. Відлік від відкритого торця, бо
 * свердлять з того боку, який видно.
 */
function renderBoreCalculator(): void {
  const fundamentalHz = Number(boreFundamentalInput.value);
  const physicalBoreLengthMm = Number(borePhysicalLengthInput.value);
  const boreMm = Number(boreDiameterInput.value);
  const holeMm = Number(boreHoleDiameterInput.value);
  const wallMm = Number(boreWallInput.value);
  const temperatureRaw = boreTemperatureInput.value.trim();
  const temperatureC = Number(temperatureRaw);
  const temperatureValid = temperatureRaw.length > 0 &&
    Number.isFinite(temperatureC) && temperatureC >= -50 && temperatureC <= 70;

  const otherInputsValid = [fundamentalHz, boreMm, holeMm, wallMm].every(
    (value) => Number.isFinite(value) && value > 0,
  ) && temperatureValid;
  const physicalLengthValid = Number.isFinite(physicalBoreLengthMm) && physicalBoreLengthMm > 0;

  if (!otherInputsValid || !physicalLengthValid || boreMm <= holeMm) {
    boreRows.replaceChildren();
    if (boreMm <= holeMm) {
      boreSummary.textContent = 'Отвір не може бути ширшим за канал: він перестає бути отвором.';
    } else if (!temperatureValid) {
      boreSummary.textContent = 'Температура має бути в межах −50…70 °C.';
    } else if (!physicalLengthValid) {
      boreSummary.textContent =
        'Введіть фізичну довжину каналу по осі від прийнятої площини збудження до відкритого торця. Загальні 55 см зовнішньої довжини не підставляються автоматично.';
    } else {
      boreSummary.textContent = 'Перевірте додатні значення частоти й геометрії.';
    }
    return;
  }

  const speed = speedOfSound(temperatureC);
  const effectiveLengthM = effectiveLengthFromFundamental(fundamentalHz, speed);
  // Узгодженість довжин — до таблиці: якщо акустична довжина коротша за трубу,
  // отвори за цією таблицею будуть не там, і це варто сказати першим.
  const lengthCheck = checkLengthConsistency(effectiveLengthM, physicalBoreLengthMm / 1000);
  boreConsistency.textContent = lengthCheck.reason;
  boreConsistency.dataset.verdict = lengthCheck.verdict;


  let positions: ReturnType<typeof firstOpenHolePositions>;
  try {
    positions = firstOpenHolePositions({
      fundamentalHz,
      ratios: TWELVE_DEGREE_5_LIMIT,
      speedOfSoundMps: speed,
      geometry: {
        boreRadiusM: boreMm / 2000,
        holeDiameterM: holeMm / 1000,
        wallThicknessM: wallMm / 1000,
        physicalBoreLengthM: physicalBoreLengthMm / 1000,
      },
    });
  } catch (error: unknown) {
    boreRows.replaceChildren();
    boreSummary.textContent = error instanceof Error
      ? error.message
      : 'Не вдалося узгодити виміряні частоту та геометрію каналу.';
    return;
  }

  const rows = positions.map((position) => {
    const row = document.createElement('tr');
    const ratio = document.createElement('th');
    ratio.scope = 'row';
    ratio.textContent = position.label;
    const frequency = document.createElement('td');
    frequency.textContent = position.frequencyHz.toFixed(1);
    const idealDistance = document.createElement('td');
    idealDistance.textContent = position.idealFromOpenEndMm.toFixed(1);
    const benadeDistance = document.createElement('td');
    benadeDistance.textContent = position.fromOpenEndMm.toFixed(1);
    row.append(ratio, frequency, idealDistance, benadeDistance);
    return row;
  });
  boreRows.replaceChildren(...rows);



  // Чи вистачить цієї драбини отворів, щоб керувати верхніми нотами. Вище
  // відсікання нота є, а пальці на неї не впливають — і це не лікується
  // заднім отвором, тільки кроком між передніми.
  const topTargetHz = Math.max(...positions.map((position) => position.frequencyHz));
  const plan = planHoles({
    topTargetHz,
    physicalLengthM: physicalBoreLengthMm / 1000,
    boreRadiusM: boreMm / 2000,
    holeRadiusM: holeMm / 2000,
    wallThicknessM: wallMm / 1000,
    degreesPerOctave: TWELVE_DEGREE_5_LIMIT.length,
    speedOfSoundMps: speed,
  });
  borePlan.textContent = plan.sentence;
  borePlan.dataset.verdict = plan.verdict;

  const firstPosition = positions[0];
  boreSummary.textContent =
    `L_eff ≈ ${(effectiveLengthM * 100).toFixed(2)} см; фізичний bore ${physicalBoreLengthMm.toFixed(1)} мм. ` +
    (firstPosition
      ? `Оцінка першого одиночного отвору для ${firstPosition.label}: ${firstPosition.fromOpenEndMm.toFixed(1)} мм від торця.`
      : 'Для заданого набору немає ступенів вище базової ноти.');

  // Частота відсікання за **фактичним** кроком цих отворів, а не за типовим:
  // крок беруть як медіану проміжків між сусідніми отворами, і саме він
  // вирішує, до якої ноти інструмент узагалі керований.
  const gapsMm = positions
    .slice(1)
    .map((position, index) => Math.abs(position.fromOpenEndMm - positions[index]!.fromOpenEndMm))
    .filter((gap) => gap > 0.5)
    .sort((a, b) => a - b);
  if (gapsMm.length > 0) {
    const medianGapMm = gapsMm[Math.floor(gapsMm.length / 2)]!;
    const cutoff = cutoffFrequencyHz({
      boreRadiusM: boreMm / 2000,
      holeRadiusM: holeMm / 2000,
      wallThicknessM: wallMm / 1000,
      halfSpacingM: medianGapMm / 2000,
      speedOfSoundMps: speed,
    });
    const highestTarget = Math.max(...positions.map((position) => position.frequencyHz));
    boreSummary.textContent += highestTarget > cutoff
      ? ` Верхня ціль ${highestTarget.toFixed(0)} Гц ВИЩЕ відсікання ${cutoff.toFixed(0)} Гц — там отвори керувати висотою не будуть.`
      : ` Отвори керують висотою до ≈${cutoff.toFixed(0)} Гц за кроком ${medianGapMm.toFixed(0)} мм; верхня ціль ${highestTarget.toFixed(0)} Гц — нижче.`;
  }
}

/**
 * Панель орнаментики: запис траєкторії висоти й аналіз, який уже був у
 * `src/core/ornament.ts`, але до інтерфейсу не був підключений.
 *
 * Головне рішення — **не називати жест**. Аналіз дає виміряні характеристики:
 * напрямок, швидкість, монотонність, кількість зворотів, періодичну модуляцію
 * й пропуски. Meend, andolan, kampan і gamak розрізняють за контекстом, а не за
 * одним числом, тож панель показує числа, а назву лишає людині.
 */

/**
 * Малює траєкторію висоти: час по горизонталі, відхилення в центах по вертикалі.
 *
 * Музикант упізнає свій meend очима, а не з трьох середніх. Тому числа в панелі
 * стоять поруч із лінією, а не замість неї.
 */

/**
 * Таблиця фаз: те, чого не видно на графіку.
 *
 * Графік показує форму, таблиця — числа. Разом вони дають те, чого не дає жодне
 * з них окремо: «ось ця крута ділянка тривала 180 мс і йшла зі швидкістю
 * 640 ¢/с».
 */

/**
 * Фраза: сталі ноти й точки повороту.
 *
 * Фази описують рух, складові — музику. Разом це вже опис фрази: скільки
 * трималася нота, наскільки рівно, і де виконавець повернув.
 */
function renderOrnamentPhrase(components: PitchContourComponents): void {
  if (components.sampleCount < 4) {
    ornamentPhrase.hidden = true;
    ornamentNoteRows.replaceChildren();
    ornamentTurningRows.replaceChildren();
    return;
  }

  const summary = summarizePhrase(components);
  ornamentPhrase.hidden = false;
  ornamentPhraseSentence.textContent = summary.sentence;

  ornamentNoteRows.replaceChildren(...summary.notes.map((note) => {
    const tr = document.createElement('tr');
    const head = document.createElement('th');
    head.scope = 'row';
    head.textContent = note.frequency;
    for (const text of [note.duration, note.spread]) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    }
    tr.prepend(head);
    return tr;
  }));

  ornamentTurningRows.replaceChildren(...summary.turnings.map((turning) => {
    const tr = document.createElement('tr');
    const head = document.createElement('th');
    head.scope = 'row';
    head.textContent = turning.label;
    for (const text of [turning.at, turning.prominence]) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    }
    tr.prepend(head);
    return tr;
  }));
}

function renderOrnamentPhases(
  analysis: ReturnType<typeof analyzeOrnamentTrace>,
): void {
  const fragment = document.createDocumentFragment();
  for (const phase of analysis.phases) {
    const item = document.createElement('li');
    item.className = `ornament-phase-item ornament-phase-${phase.kind}`;

    const heading = document.createElement('strong');
    heading.textContent = phase.kind === 'gap'
      ? 'Пропуск вимірювання'
      : phase.kind === 'hold'
        ? 'Утримання'
        : phase.direction === 'ascending'
          ? 'Ковзання вгору'
          : phase.direction === 'descending'
            ? 'Ковзання вниз'
            : 'Ковзання без визначеного напряму';

    const timing = document.createElement('span');
    timing.textContent =
      `${phase.startTimeMs.toFixed(0)}–${phase.endTimeMs.toFixed(0)} мс · ${(phase.durationMs / 1000).toFixed(2)} с`;

    const detail = document.createElement('span');
    if (phase.kind === 'gap') {
      detail.textContent = 'Траєкторія невідома; інтервал і швидкість не обчислюються.';
    } else {
      const interval = phase.intervalCents === null
        ? 'інтервал не визначено'
        : `${phase.intervalCents >= 0 ? '+' : ''}${phase.intervalCents.toFixed(1)}¢`;
      const rate = phase.meanRateCentsPerSecond === null
        ? ''
        : ` · ${phase.meanRateCentsPerSecond >= 0 ? '+' : ''}${phase.meanRateCentsPerSecond.toFixed(0)}¢/с`;
      detail.textContent = `${interval}${rate}`;
    }

    item.append(heading, timing, detail);
    fragment.append(item);
  }

  ornamentPhases.replaceChildren(fragment);
  ornamentPhaseCount.textContent = String(analysis.phases.length);
  ornamentPhaseDetails.hidden = analysis.phases.length === 0;
}

/** Пояснює CPN/STA-позначки вже обчисленого контуру, без другого запуску аналізатора. */
function renderPitchContourComponents(components: PitchContourComponents): void {
  const fragment = document.createDocumentFragment();
  const signedCents = (value: number): string =>
    `${value >= 0 ? '+' : ''}${value.toFixed(1)}¢`;

  const addSection = (headingText: string, rows: string[]): void => {
    const section = document.createElement('section');
    section.className = 'pitch-contour-component-group';
    const heading = document.createElement('h4');
    heading.textContent = headingText;
    section.append(heading);

    if (rows.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'pitch-contour-empty';
      empty.textContent = 'У цій траєкторії не виявлено.';
      section.append(empty);
    } else {
      const list = document.createElement('ul');
      for (const text of rows) {
        const item = document.createElement('li');
        item.textContent = text;
        list.append(item);
      }
      section.append(list);
    }
    fragment.append(section);
  };

  addSection('Стабільні ділянки · CPN', components.constantPitchNotes.map((note, index) => {
    const p05Offset = note.p05Cents - note.medianCents;
    const p95Offset = note.p95Cents - note.medianCents;
    return `${index + 1}. ${(note.startTimeMs / 1000).toFixed(2)}–${(note.endTimeMs / 1000).toFixed(2)} с · ${note.medianFrequencyHz.toFixed(2)} Гц · P05 ${signedCents(p05Offset)} / P95 ${signedCents(p95Offset)} · ширина ${note.pitchSpreadCents.toFixed(1)}¢ · ${note.sampleCount} відліків`;
  }));
  addSection('Точки повороту · STA', components.stationaryPoints.map((point, index) =>
    `${index + 1}. ${(point.timeMs / 1000).toFixed(2)} с · ${point.extremum === 'maximum' ? 'локальний максимум' : 'локальний мінімум'} · ${point.frequencyHz.toFixed(2)} Гц · виразність ${point.prominenceCents.toFixed(1)}¢`,
  ));

  pitchContourComponents.replaceChildren(fragment);
  pitchContourStatus.textContent =
    `${components.constantPitchNotes.length} CPN · ${components.stationaryPoints.length} STA · ${components.gaps.length} пропусків`;
  pitchContourResults.hidden =
    components.constantPitchNotes.length === 0 &&
    components.stationaryPoints.length === 0 &&
    components.gaps.length === 0;
}

function renderOrnamentChart(
  points: ReturnType<PitchTraceRecorder['getPoints']>,
  analysis: ReturnType<typeof analyzeOrnamentTrace> | null,
  components: PitchContourComponents,
): void {
  if (points.length < 3 || analysis === null) {
    ornamentChartWrap.hidden = true;
    ornamentChartGrid.replaceChildren();
    ornamentChartTraces.replaceChildren();
    ornamentChartComponents.replaceChildren();
    return;
  }

  const chart = buildTraceChart(points, analysis.phases, { components });
  ornamentChartWrap.hidden = false;

  ornamentChartGrid.replaceChildren(...chart.gridLines.map((line) => {
    const rule = svgElement('line');
    rule.setAttribute('x1', '0');
    rule.setAttribute('x2', String(chart.width));
    rule.setAttribute('y1', line.y.toFixed(1));
    rule.setAttribute('y2', line.y.toFixed(1));
    rule.classList.add('ornament-chart-rule');
    return rule;
  }));

  ornamentChartTraces.replaceChildren(...chart.segments.map((segment) => {
    const path = svgElement('path');
    path.setAttribute('d', segmentPath(segment.points));
    path.classList.add('ornament-chart-trace', `is-${segment.kind}`);
    return path;
  }));

  const noteBands = chart.constantPitchNotes.map((note) => {
    const band = svgElement('rect');
    const exactHeight = Math.abs(note.p95Y - note.p05Y);
    // Keep a perfectly stable note visible as a one-unit hairline. The tooltip
    // still reports the exact, possibly zero-width, P05–P95 interval.
    const visibleHeight = Math.max(1, exactHeight);
    band.setAttribute('x', note.startX.toFixed(1));
    band.setAttribute('y', (Math.min(note.p05Y, note.p95Y) - (exactHeight === 0 ? 0.5 : 0)).toFixed(1));
    band.setAttribute('width', Math.max(1, note.endX - note.startX).toFixed(1));
    band.setAttribute('height', visibleHeight.toFixed(1));
    band.classList.add('ornament-chart-cpn');
    const title = svgElement('title');
    title.textContent =
      `Стала нота · P05 ${note.p05Cents.toFixed(1)} ¢ · P95 ${note.p95Cents.toFixed(1)} ¢`;
    band.append(title);
    return band;
  });

  const turningMarkers = chart.stationaryPoints.map((point) => {
    const marker = svgElement('circle');
    marker.setAttribute('cx', point.x.toFixed(1));
    marker.setAttribute('cy', point.y.toFixed(1));
    marker.setAttribute('r', '5');
    marker.classList.add('ornament-chart-sta', `is-${point.extremum}`);
    const title = svgElement('title');
    const label = point.extremum === 'maximum' ? 'Максимум' : 'Мінімум';
    title.textContent = `${label} · виразність ${point.prominenceCents.toFixed(1)} ¢`;
    marker.append(title);
    return marker;
  });

  ornamentChartComponents.replaceChildren(...noteBands, ...turningMarkers);
}

function renderOrnamentAnalysis(points: ReturnType<PitchTraceRecorder['getPoints']>): void {
  if (points.length < 3) {
    ornamentResults.hidden = true;
    ornamentChartWrap.hidden = true;
    ornamentPhaseDetails.hidden = true;
    pitchContourResults.hidden = true;
    ornamentPhrase.hidden = true;
    ornamentStatus.textContent = `Записано ${points.length} точок — замало для аналізу. Запишіть довше.`;
    return;
  }

  const analysis = analyzeOrnamentTrace(points);
  // The CPN/STA result is shared by the phrase summary and the chart overlays.
  // The component analyser requires four samples; the three-point trace can still
  // show its measured line and phases without pretending to have note components.
  const components: PitchContourComponents = points.length >= 4
    ? analyzePitchContourComponents(points)
    : { sampleCount: points.length, segmentCount: 0, constantPitchNotes: [], stationaryPoints: [], gaps: [] };
  renderOrnamentChart(points, analysis, components);
  renderOrnamentPhases(analysis);
  renderPitchContourComponents(components);
  renderOrnamentPhrase(components);
  ornamentResults.hidden = false;
  ornamentDuration.textContent = `${(analysis.durationMs / 1000).toFixed(2)} с`;
  ornamentSamples.textContent = String(analysis.sampleCount);
  ornamentInterval.textContent = `${analysis.intervalCents >= 0 ? '+' : ''}${analysis.intervalCents.toFixed(1)} ¢`;
  ornamentGlide.textContent = `${analysis.glideRateCentsPerSecond >= 0 ? '+' : ''}${analysis.glideRateCentsPerSecond.toFixed(0)} ¢/с`;
  ornamentMonotonicity.textContent = analysis.monotonicityPercent === null
    ? 'стаціонарно'
    : `${analysis.monotonicityPercent.toFixed(0)} %`;
  ornamentTurns.textContent = String(analysis.directionChanges);
  ornamentModulation.textContent = analysis.modulationRateHz === null
    ? 'не виявлено'
    : `${analysis.modulationRateHz.toFixed(1)} Гц · ${(analysis.modulationDepthCents ?? 0).toFixed(0)} ¢`;
  ornamentGaps.textContent = analysis.gapCount === 0
    ? 'немає'
    : `${analysis.gapCount} · ${(analysis.totalGapDurationMs / 1000).toFixed(2)} с`;
  ornamentPauses.textContent = analysis.pauseCount === 0
    ? 'немає'
    : String(analysis.pauseCount);
  ornamentPauseDuration.textContent = analysis.totalPauseDurationMs === 0
    ? '0 с'
    : `${(analysis.totalPauseDurationMs / 1000).toFixed(2)} с`;
  ornamentPeakGlide.textContent =
    `${analysis.peakLocalGlideRateCentsPerSecond.toFixed(0)}¢/с`;

  const rate = analysis.modulationRateHz;
  // Злам регістра рахуємо від основної ноти профілю: на циліндричному корпусі
  // він на дванадцятий, тому траєкторія, що проходить вище, перетинає межу, де
  // безперервне ковзання неможливе.
  const crossing = registerCrossing(points, activeProfile().tonicFrequencyHz);
  ornamentRegisterBreak.classList.toggle('is-crossing', crossing.crosses);
  ornamentRegisterBreak.textContent = crossing.crosses
    ? `Траєкторія перетинає злам регістра ≈${crossing.breakHz.toFixed(0)} Гц: ${crossing.pointsBelow} точок нижче, ${crossing.pointsAbove} вище. На циліндричному корпусі злам лежить на дванадцятий (19 півтонів), а не на октаву, тому безперервне ковзання через нього неможливе — це стрибок, і називати його meend не можна.`
    : `Траєкторія лишається в одному регістрі (злам ≈${crossing.breakHz.toFixed(0)} Гц, найближче наближення ${crossing.closestCents.toFixed(0)} ¢). Ковзання тут можливе.`;

  ornamentNote.textContent = rate === null
    ? 'Стійкої періодичної модуляції не виявлено в цьому записі. Це не доводить її відсутності: результат залежить від тривалості та якості вимірювання.'
    : `Кандидат періодичної модуляції: ${rate.toFixed(1)} Гц, глибина ${(analysis.modulationDepthCents ?? 0).toFixed(1)}¢. Це виміряна характеристика, а не автоматична назва прикраси чи діагноз причини коливань.`;
}


/**
 * Порівняння спроби з еталоном: DTW вирівнює дві траєкторії в часі, тож
 * повільніша спроба не карається за темп — порівнюється форма контуру.
 */
function renderOrnamentComparison(points: ReturnType<PitchTraceRecorder['getPoints']>): void {
  if (referenceTrace === null || points.length < 3) {
    ornamentCompare.hidden = true;
    return;
  }
  let comparison;
  try {
    comparison = comparePitchContoursDtw(referenceTrace, points);
  } catch (error) {
    // DTW відмовляє на траєкторії з великими пропусками. Це не привід падати —
    // це привід сказати, чому порівняння немає.
    ornamentCompare.hidden = false;
    ornamentCompareNote.textContent = `Порівняння неможливе: ${
      error instanceof Error ? error.message : 'невідома причина'
    }`;
    return;
  }

  ornamentCompare.hidden = false;
  ornamentCompareMean.textContent = `${comparison.meanAbsoluteDeviationCents.toFixed(1)} ¢`;
  ornamentCompareRms.textContent = `${comparison.rootMeanSquareDeviationCents.toFixed(1)} ¢`;
  ornamentCompareMax.textContent = `${comparison.maximumDeviationCents.toFixed(1)} ¢`;
  ornamentCompareDuration.textContent = `×${comparison.durationRatio.toFixed(2)}`;
  ornamentCompareOffset.textContent = `${comparison.startOffsetCents >= 0 ? '+' : ''}${comparison.startOffsetCents.toFixed(1)} ¢`;

  // Різниця між DTW і порівнянням «у той самий момент» показує, чим спроба
  // відрізняється: темпом чи формою. Це різні речі, і плутати їх легко.
  const warpGain = comparison.sameTimeMeanAbsoluteDeviationCents - comparison.meanAbsoluteDeviationCents;
  ornamentCompareNote.textContent = warpGain > 5
    ? `Вирівнювання в часі зменшило відхилення на ${warpGain.toFixed(1)} ¢: спроба відрізняється переважно темпом, а не формою.`
    : `Вирівнювання в часі майже не допомогло (${warpGain.toFixed(1)} ¢): різниця у формі контуру, а не в темпі.`;
}

function startOrnamentRecording(): Promise<void> {
  if (ornamentStartPromise) return ornamentStartPromise;
  const task = startOrnamentRecordingTask().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'невідома помилка';
    ornamentStatus.textContent = `Не вдалося підготувати запис: ${message}`;
    ornamentAudioStatus.textContent = 'Захоплення аудіо не запущено.';
    ornamentRecordButton.disabled = false;
  });
  ornamentStartPromise = task;
  void task.then(
    () => { if (ornamentStartPromise === task) ornamentStartPromise = null; },
    () => { if (ornamentStartPromise === task) ornamentStartPromise = null; },
  );
  return task;
}

async function startOrnamentRecordingTask(): Promise<void> {
  const context = audioContext;
  const source = microphoneSource;
  if (!context || !source || context.state !== 'running') {
    ornamentStatus.textContent = 'Спершу увімкніть мікрофон, а тоді починайте запис.';
    return;
  }

  const workletModuleUrl = new URL(
    `${import.meta.env.BASE_URL}worklets/pcm-capture-processor.js`,
    window.location.origin,
  ).href;
  const audioRecorder = new PcmAudioRecorder(context, source, {
    maxDurationMs: ORNAMENT_RECORDING_LIMIT_MS,
    workletModuleUrl,
  });

  ornamentRecordButton.disabled = true;
  ornamentAudioStatus.textContent = 'Підготовка захоплення аудіо…';
  try {
    await audioRecorder.start();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'невідома помилка';
    ornamentStatus.textContent = `Не вдалося почати запис WAV: ${message}`;
    ornamentAudioStatus.textContent = 'Запис аудіо недоступний у цьому браузері.';
    ornamentRecordButton.disabled = false;
    return;
  }

  // Microphone shutdown may have been requested while addModule() was pending.
  if (audioContext !== context || microphoneSource !== source || context.state !== 'running') {
    await audioRecorder.stop();
    ornamentRecordButton.disabled = false;
    return;
  }

  ornamentAudioRecorder = audioRecorder;
  ornamentRecordingStamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
  ornamentAudioBlob = null;
  ornamentAudioExportButton.disabled = true;
  const backendLabel = audioRecorder.backend === 'audio-worklet'
    ? 'AudioWorklet · окремий аудіопотік'
    : `резервний ScriptProcessor · ${audioRecorder.fallbackReason ?? 'AudioWorklet недоступний'}`;
  ornamentAudioStatus.textContent =
    `Запис моно PCM · ${audioRecorder.sampleRate} Гц · ${backendLabel} · максимум 15 с`;
  traceRecorder.start();
  traceStartedAt = performance.now();
  ornamentTraceOffsetMs = 0;
  ornamentRecordButton.textContent = 'Зупинити запис';
  ornamentRecordButton.disabled = false;
  ornamentExportButton.disabled = true;
  ornamentResults.hidden = true;
  ornamentChartWrap.hidden = true;
  ornamentPhaseDetails.hidden = true;
  pitchContourResults.hidden = true;
  ornamentStatus.textContent = 'Запис траєкторії та аудіо… грайте жест';
}

function saveOrnamentReference(): void {
  const points = traceRecorder.getPoints();
  if (points.length < 3) return;
  referenceTrace = points.map((point) => ({ ...point }));
  ornamentSaveReferenceButton.textContent = `Еталон: ${points.length} точок`;
  ornamentStatus.textContent = 'Еталон збережено. Наступний запис порівняється з ним.';
  renderOrnamentComparison(points);
}

function stopOrnamentRecording(): Promise<void> {
  if (ornamentStopPromise) return ornamentStopPromise;
  const task = stopOrnamentRecordingTask();
  ornamentStopPromise = task;
  void task.then(
    () => { if (ornamentStopPromise === task) ornamentStopPromise = null; },
    () => { if (ornamentStopPromise === task) ornamentStopPromise = null; },
  );
  return task;
}

async function stopOrnamentRecordingTask(): Promise<void> {
  ornamentTraceOffsetMs = traceRecorder.firstSampleOffsetMs ?? 0;
  const points = traceRecorder.stop();
  const audioRecorder = ornamentAudioRecorder;
  ornamentAudioRecorder = null;
  ornamentRecordButton.disabled = true;

  let audioStopError: string | null = null;
  try {
    ornamentAudioBlob = await audioRecorder?.stop() ?? null;
  } catch (error) {
    audioStopError = error instanceof Error ? error.message : 'невідома помилка';
    ornamentAudioBlob = null;
  }

  traceStartedAt = 0;
  ornamentRecordButton.textContent = 'Почати запис';
  ornamentRecordButton.disabled = false;
  ornamentExportButton.disabled = points.length === 0;
  ornamentAudioExportButton.disabled = ornamentAudioBlob === null;
  ornamentSaveReferenceButton.disabled = points.length < 3;

  if (audioStopError) {
    ornamentAudioStatus.textContent = `Помилка завершення WAV: ${audioStopError}`;
  } else if (ornamentAudioBlob && audioRecorder) {
    const seconds = (audioRecorder.durationMs / 1000).toFixed(2);
    const kilobytes = Math.round(ornamentAudioBlob.size / 1024);
    const stopNote = audioRecorder.stopWarningMessage ? ` · ${audioRecorder.stopWarningMessage}` : '';
    ornamentAudioStatus.textContent =
      `WAV · моно PCM 16-bit · ${audioRecorder.sampleRate} Гц · ${seconds} с · ${kilobytes} КБ${stopNote}`;
  } else {
    ornamentAudioStatus.textContent = 'Аудіо не записано: мікрофон не передав кадрів.';
  }

  if (audioRecorder?.backend === 'script-processor' && audioRecorder.fallbackReason) {
    ornamentAudioStatus.textContent += ` · Резервний режим: ${audioRecorder.fallbackReason}`;
  }

  ornamentStatus.textContent = points.length === 0
    ? (ornamentAudioBlob
      ? 'Аудіо збережено в пам’яті, але трекер не дав стабільних оцінок висоти.'
      : 'Запис порожній: не було стабільної оцінки висоти й аудіокадрів.')
    : `Записано ${points.length} точок.`;
  renderOrnamentAnalysis(points);
  renderOrnamentComparison(points);
}

function exportOrnamentTrace(): void {
  const points = traceRecorder.getPoints();
  if (points.length === 0) return;
  const blob = new Blob([serializePitchTraceCsv(points, ornamentTraceOffsetMs)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `natural-tuner-ornament-${ornamentRecordingStamp || 'capture'}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function exportOrnamentAudio(): void {
  if (!ornamentAudioBlob) return;
  const url = URL.createObjectURL(ornamentAudioBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `natural-tuner-ornament-${ornamentRecordingStamp || 'capture'}.wav`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function registerPwa(): void {
  updateConnectionStatus();
  window.addEventListener('online', updateConnectionStatus);
  window.addEventListener('offline', updateConnectionStatus);
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  const workerUrl = new URL('service-worker.js', baseUrl);
  navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname }).catch((error: unknown) => {
    console.warn('Не вдалося зареєструвати офлайн-кеш Natural Tuner.', error);
  });
}

registerPwa();
renderMeasurementHistory();
renderAll();
renderPitch(null);
renderBoreCalculator();
renderReferenceExplainer();
ornamentRecordButton.addEventListener('click', () => {
  if (traceRecorder.state === 'recording') {
    void stopOrnamentRecording();
  } else {
    void startOrnamentRecording();
  }
});
ornamentExportButton.addEventListener('click', exportOrnamentTrace);
ornamentAudioExportButton.addEventListener('click', exportOrnamentAudio);
ornamentSaveReferenceButton.addEventListener('click', saveOrnamentReference);
for (const input of [
  boreFundamentalInput,
  borePhysicalLengthInput,
  boreDiameterInput,
  boreHoleDiameterInput,
  boreWallInput,
  boreTemperatureInput,
]) {
  input.addEventListener('input', renderBoreCalculator);
}
