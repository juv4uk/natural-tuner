import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(`${root}/${path}`, 'utf8');

describe('PWA shell and GitHub Pages deployment', () => {
  const html = read('index.html');
  const practiceHtml = read('raga-practice.html');
  const bansaxLabHtml = read('bansax-lab.html');
  const bansaxAnalysisHtml = read('bansax-analysis.html');
  const main = read('src/main.ts');
  const practice = read('src/raga-practice.ts');
  const bansaxLab = read('src/bansax-lab.ts');
  const bansaxAnalysis = read('src/bansax-analysis.ts');
  const bansaxComparison = read('src/core/bansax-comparison.ts');
  const handoff = read('src/core/raga-practice-link.ts');
  const bansaxExperiment = read('src/core/bansax-experiment.ts');
  const resonanceFit = read('src/core/resonance-fit.ts');
  const manifest = JSON.parse(read('public/manifest.webmanifest')) as { name: string; description: string; start_url: string; scope: string; display: string; icons: Array<{ src: string; sizes: string; type: string }>; shortcuts?: Array<{ name: string; url: string }> };
  const worker = read('public/service-worker.js');
  const vite = read('vite.config.ts');
  const packageJson = JSON.parse(read('package.json')) as { scripts: Record<string, string> };

  it('has a standalone manifest with installable PNG icon sizes', () => {
    expect(html).toContain('rel="manifest" href="%BASE_URL%manifest.webmanifest"');
    expect(practiceHtml).toContain('rel="manifest" href="%BASE_URL%manifest.webmanifest"');
    expect(bansaxLabHtml).toContain('rel="manifest" href="%BASE_URL%manifest.webmanifest"');
    expect(manifest.name).toBe('Natural Tuner');
    expect(manifest.description).toContain('натурального строю');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.display).toBe('standalone');
    expect(manifest.shortcuts).toContainEqual(expect.objectContaining({
      name: 'Практика раґ',
      url: './raga-practice.html',
    }));
    expect(manifest.shortcuts).toContainEqual(expect.objectContaining({
      name: 'Лабораторія Бансакса',
      url: './bansax-lab.html',
    }));
    expect(manifest.shortcuts).toContainEqual(expect.objectContaining({
      name: 'Порівняння Бансакса',
      url: './bansax-analysis.html',
    }));
    expect(manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }),
    ]));
  });

  it('registers the service worker only in production secure contexts and respects base path', () => {
    expect(main).toContain('!import.meta.env.PROD');
    expect(main).toContain("!window.isSecureContext");
    expect(main).toContain("new URL('service-worker.js', baseUrl)");
    expect(main).toContain('navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname })');
    expect(main).toContain('import.meta.env.BASE_URL');
  });

  it('lets the practice page register the service worker when opened directly', () => {
    expect(practice).toContain("new URL('service-worker.js', baseUrl)");
    expect(practice).toContain('navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname })');
    expect(practice).toContain("url.searchParams.set('raga', ragaSelect.value)");
    expect(practice).toContain("url.searchParams.set('sa', rawSa)");
  });

  it('offers a movable-Sa drone and independent Stop control on the practice page', () => {
    expect(practiceHtml).toContain('id="drone-companion"');
    expect(practiceHtml).toContain('id="drone-upper-sa"');
    expect(practiceHtml).toContain('id="start-drone"');
    expect(practiceHtml).toContain('id="stop-drone"');
    expect(practice).toContain("import { buildDrone, type DroneCompanion } from './core/drone'");
    expect(practice).toContain("import { TonePlayer } from './audio/tone'");
    expect(practice).toContain("new TonePlayer()");
    expect(practice).toContain("startDroneButton.addEventListener('click'");
    expect(practice).toContain("stopDroneButton.addEventListener('click'");
    expect(practice).toContain("stopDrone('Sa або раґу змінено — дрон зупинено.')");
    expect(practice).toContain('droneStarting || dronePlayer.isPlaying');
  });


  it('preserves Sa provenance when opening a raga practice link', () => {
    expect(practiceHtml).toContain('id="sa-source-badge"');
    expect(practice).toContain("url.searchParams.get('sa-source')");
    expect(practice).toContain("currentSaSource = requestedSource");
    expect(practice).toContain("saSource: currentSaSource");
    expect(practice).toContain("currentSaSource = 'manual'");
    expect(practice).toContain("url.searchParams.set('sa-source', currentSaSource)");
  });

  it('links the selected raga panel to practice and explains when Sa is not set', () => {
    expect(html).toContain('id="raga-practice-link"');
    expect(html).toContain('id="raga-practice-hint"');
    expect(main).toContain("import { buildRagaPracticeLink } from './core/raga-practice-link'");
    expect(main).toContain('buildRagaPracticeLink(baseUrl, profile)');
    expect(main).toContain('handoff.saFrequencyHz === null');
    expect(main).toContain('Частота A4 не підставляється замість обраної тоніки.');
    expect(handoff).toContain("profile.saSource !== 'a4-anchor'");
    expect(handoff).toContain("url.searchParams.set('sa-source', profile.saSource)");
    expect(handoff).toContain("url.searchParams.delete('sa')");
  });

  it('pre-caches all app pages and their referenced assets for offline navigation', () => {
    expect(worker).toContain('precacheAppShell');
    expect(worker).toContain("new URL('raga-practice.html', APP_ROOT).href");
    expect(worker).toContain("new URL('bansax-lab.html', APP_ROOT).href");
    expect(worker).toContain("new URL('bansax-analysis.html', APP_ROOT).href");
    expect(worker).toContain("request.mode === 'navigate'");
    expect(worker).toContain('documentUrl.search =');
    expect(worker).toContain('documentUrl.hash =');
    expect(worker).toContain('cache.match(documentUrl.href)');
    expect(worker).toContain('cache.put(documentUrl.href');
    expect(worker).toContain('cache.match(APP_ROOT.href)');
    expect(worker).toContain('self.clients.claim()');
    expect(worker).toContain('natural-tuner-shell-');
    expect(worker).toContain("cache: 'reload'");
    expect(worker).toContain("new URL('worklets/pcm-capture-processor.js', APP_ROOT).href");
    expect(worker).toContain("natural-tuner-shell-v8");
  });

  it('keeps the Bansax module entrypoint relative for GitHub Pages base rewriting', () => {
    expect(bansaxLabHtml).toContain('<script type="module" src="./src/bansax-lab.ts"></script>');
    expect(bansaxAnalysisHtml).toContain('<script type="module" src="./src/bansax-analysis.ts"></script>');
    expect(bansaxLabHtml).not.toContain('src="/src/bansax-lab.ts"');
  });

  it('builds all HTML entry points using the GitHub Pages project-site base path', () => {
    expect(vite).toContain("resolve(process.cwd(), 'index.html')");
    expect(vite).toContain("resolve(process.cwd(), 'raga-practice.html')");
    expect(vite).toContain("resolve(process.cwd(), 'bansax-lab.html')");
    expect(vite).toContain("resolve(process.cwd(), 'bansax-analysis.html')");
    expect(packageJson.scripts['build:pages']).toContain('--base=/natural-tuner/');
  });

  it('serves a self-contained Bansax experiment lab and registers PWA offline support', () => {
    expect(bansaxLabHtml).toContain('id="geometry-body"');
    expect(bansaxLabHtml).toContain('id="trial-form"');
    expect(bansaxLabHtml).toContain('id="summary-cards"');
    expect(bansaxLabHtml).toContain('id="export-json"');
    expect(bansaxLabHtml).toContain('id="delete-session"');
    expect(bansaxLab).toContain('removeBansaxSession');
    expect(bansaxLab).toContain("deleteSessionButton.addEventListener('click'");
    expect(bansaxLab).toContain('window.confirm');
    expect(bansaxExperiment).toContain('export function removeBansaxSession');
    expect(bansaxLab).toContain('BANSAX_LAB_STORAGE_KEY');
    expect(bansaxLab).toContain('localStorage.setItem(BANSAX_LAB_STORAGE_KEY');
    expect(bansaxLab).toContain("navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname })");
    expect(bansaxLab).toContain('summarizeBansaxTrials');
    expect(bansaxLab).toContain('estimatorConsensusHz(trial)');
    expect(bansaxLab).toContain('estimatorSpreadCents(trial)');
    expect(bansaxExperiment).toContain('Архів уже містить 50 сесій');
    expect(bansaxExperiment).toContain('estimator_median_hz');
    expect(bansaxLab).toContain('newSessionButton.addEventListener');
    expect(bansaxLab).toContain('setStatus(');
    expect(bansaxLab).toContain('newSessionButton.addEventListener');
    expect(bansaxLab).toContain('setStatus(');
    expect(bansaxLabHtml).toContain('Медіана оцінювачів, Гц');
    expect(bansaxLabHtml).toContain('Розбіжність, ¢');
  });

  it('compares Bansax factor groups without crossing playing modes', () => {
    expect(bansaxAnalysisHtml).toContain('id="analysis-session"');
    expect(bansaxAnalysisHtml).toContain('id="comparison-results"');
    expect(bansaxAnalysis).toContain('parseBansaxLabArchive');
    expect(bansaxAnalysis).toContain('compareBansaxFactorGroups');
    expect(bansaxComparison).toContain('1200 * Math.log2');
    expect(bansaxComparison).toContain("'ambiguous-baseline'");
    expect(bansaxAnalysisHtml).toContain('Знімок умов рахується як наявність об\'єкта знімка');
  });

  it('captures Bansax repeats through the shared microphone estimators', () => {
    const capture = read('src/core/bansax-capture.ts');
    expect(bansaxLabHtml).toContain('id="capture-microphone"');
    expect(bansaxLabHtml).toContain('id="cancel-capture"');
    expect(bansaxLabHtml).toContain('id="capture-status"');
    expect(bansaxLab).toContain("navigator.mediaDevices.getUserMedia");
    expect(bansaxLab).toContain('echoCancellation: false');
    expect(bansaxLab).toContain('noiseSuppression: false');
    expect(bansaxLab).toContain('autoGainControl: false');
    expect(bansaxLab).toContain('analyser.fftSize = 8192');
    expect(bansaxLab).toContain('detectPitchYin');
    expect(bansaxLab).toContain('detectPitchMpm');
    expect(bansaxLab).toContain('detectPitchAutocorrelation');
    expect(bansaxLab).toContain('averageBansaxSpectra');
    expect(bansaxLab).toContain('findBansaxSpectrumPeaks');
    expect(bansaxLab).toContain('F₀ не змінено');
    expect(bansaxLab).toContain('summary.yinQuality');
    expect(bansaxLab).toContain('summary.mpmQuality');
    expect(bansaxLab).toContain('summary.autocorrelationQuality');
    expect(capture).toContain('YIN_PERIODICITY_MIN = 0.55');
    expect(capture).toContain('MPM_CLARITY_MIN = 0.55');
    expect(capture).toContain('AUTOCORRELATION_PERIODICITY_MIN = 0.65');
    expect(capture).toContain('export function findBansaxSpectrumPeaks');
  });

  it('preserves microphone capture provenance and reports actual processing settings', () => {
    const model = read('src/core/bansax-experiment.ts');
    expect(bansaxLab).toContain('stream.getAudioTracks()[0]?.getSettings()');
    expect(bansaxLab).toContain('captureProvenance: pendingCaptureProvenance');
    expect(bansaxLab).toContain('measurementsEdited: false');
    expect(bansaxLab).toContain('measurementsEdited: true');
    expect(bansaxLab).toContain('echoCancellationApplied');
    expect(bansaxLab).toContain('noiseSuppressionApplied');
    expect(bansaxLab).toContain('autoGainControlApplied');
    expect(bansaxLab).toContain('function formatCaptureQuality');
    expect(bansaxLab).toContain('clearCapturedMeasurements();');
    expect(model).toContain('captureProvenance: validateCaptureProvenance(trial.captureProvenance)');
    expect(model).toContain('capture_provenance_json');
    expect(model).toContain('if (value === null || value === undefined) return null;');
  });

  it('allows full-precision fractional values from automatic Bansax estimators', () => {
    for (const id of ['trial-yin', 'trial-mpm', 'trial-autocorrelation']) {
      expect(bansaxLabHtml).toMatch(new RegExp('<input id="' + id + '"[^>]*step="any"'));
    }
    expect(bansaxLabHtml).toMatch(/<input id="trial-fundamental"[^>]*step="0\.01"/);
  });

  it('shows immutable per-trial conditions separately from microphone provenance', () => {
    expect(bansaxLab).toContain('function formatConditionsSnapshot');
    expect(bansaxLab).toContain('trial.conditionsSnapshot');
    expect(bansaxLab).toContain('Умови на момент повтору');
    expect(bansaxLab).toContain('Умови на момент повтору не зафіксовані (старий архів)');
    expect(bansaxLab).toContain('lab-conditions-snapshot');
  });

  it('shows saved microphone provenance in the repeat journal without guessing legacy origin', () => {
    expect(bansaxLab).toContain('function formatCaptureProvenance');
    expect(bansaxLab).toContain('lab-capture-provenance');
    expect(bansaxLab).toContain('Походження не зафіксовано (ручний ввід або старий архів)');
    expect(bansaxLabHtml).toContain('Сирий PCM/WAV не записується й не зберігається');
  });

  it('keeps every Bansax lab controller lookup represented in the HTML', () => {
    const referenced = [...bansaxLab.matchAll(/byId<[^>]*>\('([^']+)'\)/g)].map((match) => match[1]!);
    const declared = new Set([...bansaxLabHtml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
    expect(referenced.length).toBeGreaterThan(35);
    expect(referenced.filter((id) => !declared.has(id))).toEqual([]);
  });

  it('labels a missing fundamental as an inferred candidate rather than a measured F0', () => {
    expect(resonanceFit).toContain('peak.frequencyHz / partial');
    expect(bansaxLab).toContain('fundamentalObserved');
    expect(bansaxLab).toContain('Пік F₀ не виявлений: кандидат математично виведений');
    expect(bansaxLab).toContain('trialFftInput.addEventListener');
    expect(bansaxLab).toContain('F₀ лишається на ручному підтвердженні');
  });

  it('keeps the Bansax repeatability model versioned and bounded', () => {
    expect(bansaxExperiment).toContain('BANSAX_LAB_SCHEMA_VERSION = 1');
    expect(bansaxExperiment).toContain('BANSAX_REPEAT_TARGET = 3');
    expect(bansaxExperiment).toContain('export function summarizeBansaxTrials');
    expect(bansaxExperiment).toContain('export function estimatorSpreadCents');
    expect(bansaxExperiment).toContain('export function parseFftPeakList');
    expect(bansaxExperiment).toContain('export function bansaxSessionToCsv');
  });

  it('includes valid PNG icon signatures in public assets', () => {
    const icon192 = readFileSync(`${root}/public/icons/icon-192.png`);
    const icon512 = readFileSync(`${root}/public/icons/icon-512.png`);
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(icon192.subarray(0, 8)).toEqual(signature);
    expect(icon512.subarray(0, 8)).toEqual(signature);
  });
});
