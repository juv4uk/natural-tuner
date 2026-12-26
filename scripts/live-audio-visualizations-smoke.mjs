#!/usr/bin/env node
/**
 * Exercise the live oscillogram and spectrogram against Chromium's fake mic.
 * This verifies UI wiring and render cost, not physical microphone quality.
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { npmCommand } from './npm-command.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');
const OUT = resolve('.live-audio-visualizations-smoke');
const REFERENCE_A4_HZ = 432;
const SECOND_HARMONIC_HZ = REFERENCE_A4_HZ * 2;
const VIEWPORTS = [
  { name: '320', width: 320, height: 720, deviceScaleFactor: 2 },
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '1280', width: 1280, height: 900, deviceScaleFactor: 1 },
];
const failures = [];
const results = [];

function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }
  throw new Error('Chromium is unavailable. Set CHROMIUM_PATH to its executable.');
}

function check(condition, message) {
  if (!condition) failures.push(message);
}

execFileSync(npmCommand, ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });

function writeFakeMicrophoneWav(filename) {
  const sampleRate = 48_000;
  const frames = sampleRate * 60;
  const dataBytes = frames * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  for (let index = 0; index < frames; index += 1) {
    const time = index / sampleRate;
    // Keep the fixture continuously voiced. The test injects a deterministic
    // silence transition into the analyser after a fixed number of PCM reads below;
    // relying on the WAV playback clock made parallel viewport runs race each other.
    const sample = (
      0.42 * Math.sin(2 * Math.PI * REFERENCE_A4_HZ * time)
      + 0.08 * Math.sin(2 * Math.PI * SECOND_HARMONIC_HZ * time)
    );
    wav.writeInt16LE(Math.max(-1, Math.min(1, sample)) * 32_767 | 0, 44 + index * 2);
  }
  writeFileSync(filename, wav);
}

const fakeMicrophoneWav = join(OUT, 'fake-microphone-harmonics-and-silence.wav');
writeFakeMicrophoneWav(fakeMicrophoneWav);

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};
const distRoot = resolve('dist');
const server = createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  const relative = pathname.startsWith('/') ? pathname.slice(1) || 'index.html' : pathname || 'index.html';
  const filename = resolve(distRoot, relative);
  if (filename !== distRoot && !filename.startsWith(distRoot + sep)) {
    response.writeHead(403).end();
    return;
  }
  try {
    // Read first: if the asset is absent, headers have not been sent and the
    // 404 below remains valid. Writing 200 before readFileSync can throw would
    // make the catch path attempt a second writeHead() and crash Node.
    const body = readFileSync(filename);
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(filename)] ?? 'application/octet-stream',
    });
    response.end(body);
  } catch {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    response.writeHead(404).end('Not found');
  }
});

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=' + fakeMicrophoneWav,
    '--autoplay-policy=no-user-gesture-required',
  ],
});

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not start static smoke server.');
  const origin = 'http://127.0.0.1:' + address.port;

  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    await page.evaluateOnNewDocument(() => {
      const stats = {
        rafFrames: 0,
        firstRafAt: 0,
        lastRafAt: 0,
        canvases: {},
        timeDomainRms: 0,
        timeDomainReads: 0,
        audioContextConstructions: 0,
      };
      const NativeAudioContext = window.AudioContext;
      window.AudioContext = new Proxy(NativeAudioContext, {
        construct(target, args, newTarget) {
          stats.audioContextConstructions += 1;
          return Reflect.construct(target, args, newTarget);
        },
      });
      Object.defineProperty(window, '__liveVisualStats', { value: stats });
      const nativeRaf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => nativeRaf((time) => {
        stats.rafFrames += 1;
        if (!stats.firstRafAt) stats.firstRafAt = time;
        stats.lastRafAt = time;
        callback(time);
      });

      const analyserPrototype = AnalyserNode.prototype;
      const nativeTimeDomain = analyserPrototype.getFloatTimeDomainData;
      analyserPrototype.getFloatTimeDomainData = function(buffer) {
        stats.timeDomainReads += 1;
        const result = nativeTimeDomain.call(this, buffer);
        // Inject silence only after the UI has had ample time to lock onto reference A4 = 432 Hz.
        // This is deliberately per-page and read-count based: all viewport runs get
        // the same voiced -> silent transition regardless of browser scheduling.
        if (stats.timeDomainReads >= 600) {
          buffer.fill(0);
          stats.silenceInjected = true;
        }
        let sumSquares = 0;
        for (let index = 0; index < buffer.length; index += 1) {
          sumSquares += buffer[index] * buffer[index];
        }
        stats.timeDomainRms = Math.sqrt(sumSquares / buffer.length);
        return result;
      };

      const prototype = CanvasRenderingContext2D.prototype;
      for (const method of ['stroke', 'putImageData', 'drawImage', 'lineTo']) {
        const nativeMethod = prototype[method];
        prototype[method] = function(...args) {
          const id = this.canvas?.id || 'other';
          const record = stats.canvases[id] || (stats.canvases[id] = {
            calls: 0,
            lineToCalls: 0,
            totalMs: 0,
            maxMs: 0,
          });
          const started = performance.now();
          try {
            return nativeMethod.apply(this, args);
          } finally {
            const elapsed = performance.now() - started;
            if (method === 'lineTo') record.lineToCalls += 1;
            else record.calls += 1;
            record.totalMs += elapsed;
            record.maxMs = Math.max(record.maxMs, elapsed);
          }
        };
      }
    });

    const pageErrors = [];
    const httpErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/favicon\.ico.*404/i.test(message.text())) {
        pageErrors.push(message.text());
      }
    });
    page.on('response', (response) => {
      if (response.status() >= 400 && !/favicon\.ico(?:\?|$)/i.test(response.url())) {
        httpErrors.push(response.status() + ' ' + response.url());
      }
    });

    await page.goto(origin + '/index.html', { waitUntil: 'networkidle0', timeout: 60_000 });
    const initial = await page.evaluate(() => ({
      status: document.querySelector('#audio-status')?.textContent.trim(),
      oscillogram: document.querySelector('#oscillogram-status')?.textContent.trim(),
      spectrogram: document.querySelector('#spectrogram-status')?.textContent.trim(),
      pitchHistorySamples: Number(document.querySelector('#pitch-history-layer')?.dataset.sampleCount ?? 0),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      canvases: Boolean(document.querySelector('#oscillogram-canvas') && document.querySelector('#spectrogram-canvas') && document.querySelector('#pitch-history-layer')),
      oscillogramCanvas: (() => {
        const canvas = document.querySelector('#oscillogram-canvas');
        const rect = canvas?.getBoundingClientRect();
        return rect ? { width: rect.width, height: rect.height } : null;
      })(),
      dialCaptionHeight: (() => {
        const caption = document.querySelector('.dial-mini-caption');
        return caption?.getBoundingClientRect().height ?? 0;
      })(),
      overflowElements: [...document.querySelectorAll('body *')]
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.right > window.innerWidth + 1;
        })
        .slice(0, 12)
        .map((element) => ({
          tag: element.tagName,
          id: element.id,
          className: typeof element.className === 'string' ? element.className : '',
          left: Math.round(element.getBoundingClientRect().left),
          right: Math.round(element.getBoundingClientRect().right),
          width: Math.round(element.getBoundingClientRect().width),
          scrollWidth: element.scrollWidth,
          clientWidth: element.clientWidth,
        })),
      livePanelOverflow: (() => {
        const panel = document.querySelector('#live-visual-title')?.closest('section');
        return panel ? panel.scrollWidth > panel.clientWidth + 1 : true;
      })(),
    }));
    check(initial.status === 'Мікрофон вимкнено',
      viewport.name + ': microphone should start disabled');
    check(initial.livePanelOverflow === false,
      viewport.name + ': live visual panel overflows before capture');

    check(initial.canvases,
      viewport.name + ': live visual canvases are missing');
    check(initial.oscillogramCanvas &&
      Math.abs(initial.oscillogramCanvas.width - initial.oscillogramCanvas.height) <= 1.5 &&
      initial.oscillogramCanvas.width >= 160,
    viewport.name + ': circular oscillogram canvas must be square and large enough: ' + JSON.stringify(initial.oscillogramCanvas));
    check(initial.dialCaptionHeight >= 6,
      viewport.name + ': cents/octave dial captions are too small to read: ' + initial.dialCaptionHeight + ' CSS px');
    check(initial.pitchHistorySamples === 0,
      viewport.name + ': pitch history must start empty');
    check(/Увімкни мікрофон/.test(initial.oscillogram ?? '') &&
      /Увімкни мікрофон/.test(initial.spectrogram ?? ''),
    viewport.name + ': initial no-signal guidance is missing');

    await page.click('#start-button');
    try {
      await page.waitForFunction(() => {
        const status = document.querySelector('#audio-status');
        return status?.classList.contains('status-live')
          && status.textContent.includes('Мікрофон активний');
      }, { timeout: 12_000 });
    } catch {
      const status = await page.$eval('#audio-status', (node) => node.textContent);
      check(false, viewport.name + ': fake microphone did not start: ' + status);
    }

    try {
      await page.waitForFunction(() => {
        const canvas = document.querySelector('#spectrogram-canvas');
        return Number(canvas?.dataset.frameCount ?? 0) >= 3;
      }, { timeout: 8_000 });
    } catch {
      const diagnostics = await page.evaluate(() => {
        const canvas = document.querySelector('#spectrogram-canvas');
        return {
          status: document.querySelector('#spectrogram-status')?.textContent,
          frames: canvas?.dataset.frameCount ?? 'missing',
          lastFrameAtMs: canvas?.dataset.lastFrameAtMs ?? 'missing',
          lastSpectrumError: canvas?.dataset.lastSpectrumError ?? 'none',
          audioStatus: document.querySelector('#audio-status')?.textContent,
          timeDomainRms: window.__liveVisualStats?.timeDomainRms ?? 0,
          timeDomainReads: window.__liveVisualStats?.timeDomainReads ?? 0,
        };
      });
      check(false, viewport.name + ': live spectrum history did not advance: ' + JSON.stringify(diagnostics));
    }

    const frequencyAxis = await page.$eval('#spectrogram-canvas', (canvas) => ({
      orientation: canvas.dataset.frequencyAxisOrientation,
      frequencyRangeHz: canvas.dataset.frequencyRangeHz,
      levelScale: canvas.dataset.levelScale,
      levelRangeDb: canvas.dataset.levelRangeDb,
      rangeLabel: canvas.parentElement?.querySelector('.tag')?.textContent?.trim() ?? '',
      peakHz: Number(canvas.dataset.peakFrequencyHz ?? 0),
      peakDb: Number(canvas.dataset.peakLevelDb ?? -100),
      profileGuideCount: Number(canvas.dataset.profileGuideCount ?? 0),
    }));
    check(frequencyAxis.orientation === 'low-left-high-right-log',
      viewport.name + ': spectrum frequency orientation is not explicit: ' + JSON.stringify(frequencyAxis));
    check(frequencyAxis.frequencyRangeHz === '20-20000',
      viewport.name + ': spectrum must span 20 Hz to 20 kHz: ' + JSON.stringify(frequencyAxis));
    check(frequencyAxis.rangeLabel === '20–20 000 Hz',
      viewport.name + ': visible range label does not match the spectrum axis: ' + JSON.stringify(frequencyAxis));
    check(frequencyAxis.levelScale === 'dBFS' && frequencyAxis.levelRangeDb === '-100-0',
      viewport.name + ': spectrum must show the dBFS scale: ' + JSON.stringify(frequencyAxis));
    check(frequencyAxis.peakHz >= 410 && frequencyAxis.peakHz <= 455,
      viewport.name + ': live spectrum peak must match the 432 Hz fixture: ' + JSON.stringify(frequencyAxis));
    check(frequencyAxis.peakDb > -30,
      viewport.name + ': live spectrum peak is too close to the noise floor: ' + JSON.stringify(frequencyAxis));
    check(frequencyAxis.profileGuideCount > 0,
      viewport.name + ': active profile frequency guides were not drawn');
    const spectralTraceSegments = await page.$eval(
      '#spectrogram-canvas',
      (canvas) => Number(canvas.dataset.traceSegments ?? 0),
    );
    check(spectralTraceSegments > 100,
      viewport.name + ': spectrum trace did not render enough points: ' + spectralTraceSegments);

    try {
      await page.waitForFunction(() => {
        const layer = document.querySelector('#pitch-history-layer');
        return Number(layer?.dataset.sampleCount ?? 0) >= 3;
      }, { timeout: 8_000 });
    } catch {
      const history = await page.evaluate(() => ({
        count: document.querySelector('#pitch-history-layer')?.dataset.sampleCount ?? 'missing',
        latestCents: document.querySelector('#pitch-history-layer')?.dataset.latestCents ?? 'missing',
        audioStatus: document.querySelector('#audio-status')?.textContent,
      }));
      check(false, viewport.name + ': live pitch history did not advance: ' + JSON.stringify(history));
    }
    const pitchHistoryPaint = await page.evaluate(() => {
      const layer = document.querySelector('#pitch-history-layer');
      const paths = ['pitch-history-in-tune', 'pitch-history-near', 'pitch-history-off']
        .map((id) => document.getElementById(id)?.getAttribute('d') ?? '');
      const measuredText = document.querySelector('#measured-frequency')?.textContent ?? '';
      const measuredHz = Number(measuredText.match(/[0-9]+(?:[.,][0-9]+)?/)?.[0]?.replace(',', '.') ?? NaN);
      return {
        count: Number(layer?.dataset.sampleCount ?? 0),
        latestVisible: document.querySelector('#pitch-history-latest')?.getAttribute('visibility') === 'visible',
        latestCents: Number(layer?.dataset.latestCents),
        measuredHz,
        paintedSegments: paths.some((path) => path.includes('M')),
        audioContextConstructions: window.__liveVisualStats.audioContextConstructions,
      };
    });
    check(pitchHistoryPaint.count >= 3 && pitchHistoryPaint.latestVisible &&
      Number.isFinite(pitchHistoryPaint.latestCents) && pitchHistoryPaint.paintedSegments,
      viewport.name + ': live pitch history points were not actually painted: ' + JSON.stringify(pitchHistoryPaint));
    check(Number.isFinite(pitchHistoryPaint.measuredHz) && pitchHistoryPaint.measuredHz > 0,
      viewport.name + ': live pitch display did not expose a positive measured frequency: ' + JSON.stringify(pitchHistoryPaint));
    // The app's in-tune threshold is 12 cents. A rounded integer Hz label may
    // differ by >1 Hz at 432 Hz even while the underlying pitch is in tune.
    check(Number.isFinite(pitchHistoryPaint.latestCents) && Math.abs(pitchHistoryPaint.latestCents) <= 12,
      viewport.name + ': 432 Hz fixture was outside the app in-tune threshold (12 cents): ' + JSON.stringify(pitchHistoryPaint));
    check(pitchHistoryPaint.audioContextConstructions === 1,
      viewport.name + ': expected exactly one capture AudioContext, got ' + pitchHistoryPaint.audioContextConstructions);

    // Check the polar mode first (it needs signal, not a pitch lock).
    await page.select('#oscillogram-mode', 'polar');
    await new Promise((resolve) => setTimeout(resolve, 700));
    const polar = await page.evaluate(() => ({
      status: document.querySelector('#oscillogram-status')?.textContent.trim(),
      frames: Number(window.__liveVisualStats.rafFrames),
      timeDomainRms: window.__liveVisualStats.timeDomainRms,
      timeDomainReads: window.__liveVisualStats.timeDomainReads,
      canvases: window.__liveVisualStats.canvases,
      oscillogramLineToCalls: Number(window.__liveVisualStats.canvases['oscillogram-canvas']?.lineToCalls ?? 0),
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      livePanelOverflow: (() => {
        const panel = document.querySelector('#live-visual-title')?.closest('section');
        return panel ? panel.scrollWidth > panel.clientWidth + 1 : true;
      })(),
    }));
    check(!/Увімкни мікрофон/.test(polar.status ?? ''),
      viewport.name + ': polar oscillogram did not leave its initial state');
    check((polar.canvases['oscillogram-canvas']?.calls ?? 0) > 0,
      viewport.name + ': oscillogram draw calls were not observed');
    check(polar.oscillogramLineToCalls > 100,
      viewport.name + ': polar mode rendered axes but no visible waveform trace (' + polar.oscillogramLineToCalls + ' line segments)');
    check((polar.canvases['spectrogram-canvas']?.calls ?? 0) > 0,
      viewport.name + ': spectrogram draw calls were not observed');
    check(polar.timeDomainRms > 0.01,
      viewport.name + ': fake WAV microphone did not deliver a usable PCM signal (RMS ' + polar.timeDomainRms + ')');
    check(!polar.livePanelOverflow,
      viewport.name + ': live visual panel overflows after microphone start');

    // The fixture is a stable 432 Hz tone and the assertions above require the
    // detector to have locked. Each phase mode must therefore draw its own trace,
    // not merely switch the status message while leaving axes on the canvas.
    const modeResults = [];
    for (const mode of ['phase-locked', 'portrait']) {
      const before = await page.evaluate(() =>
        Number(window.__liveVisualStats.canvases['oscillogram-canvas']?.lineToCalls ?? 0));
      await page.select('#oscillogram-mode', mode);
      await new Promise((resolve) => setTimeout(resolve, 180));
      const state = await page.evaluate(() => ({
        status: document.querySelector('#oscillogram-status')?.textContent.trim() ?? '',
        lineToCalls: Number(window.__liveVisualStats.canvases['oscillogram-canvas']?.lineToCalls ?? 0),
      }));
      const expectedStatus = mode === 'phase-locked'
        ? /Фаза прив’язана до впевненої виміряної основної частоти/
        : /Фазовий портрет:/;
      check(expectedStatus.test(state.status),
        viewport.name + ': ' + mode + ' did not enter its confident-pitch state: ' + state.status);
      const traceSegments = state.lineToCalls - before;
      check(traceSegments > 100,
        viewport.name + ': ' + mode + ' did not draw a waveform/portrait trace (' + traceSegments + ' line segments)');
      modeResults.push({ mode, status: state.status, traceSegments });
    }

    await new Promise((resolve) => setTimeout(resolve, 1_000));
    const metrics = await page.evaluate(() => {
      const stats = window.__liveVisualStats;
      const spanMs = Math.max(1, stats.lastRafAt - stats.firstRafAt);
      const rate = stats.rafFrames > 1 ? (stats.rafFrames - 1) * 1000 / spanMs : 0;
      return {
        rafFrames: stats.rafFrames,
        observedRafFps: Number(rate.toFixed(1)),
        timeDomainRms: stats.timeDomainRms,
        timeDomainReads: stats.timeDomainReads,
        canvases: stats.canvases,
        spectrumStatus: document.querySelector('#spectrogram-status')?.textContent.trim(),
      };
    });
    check(metrics.rafFrames > 10,
      viewport.name + ': too few animation frames were observed');
    check(metrics.timeDomainReads > 100,
      viewport.name + ': audio analysis loop made too few PCM reads: ' + metrics.timeDomainReads);
    check(metrics.timeDomainRms > 0.01,
      viewport.name + ': audio input is silent during render measurement');
    check((metrics.canvases['spectrogram-canvas']?.calls ?? 0) > 1,
      viewport.name + ': spectrogram did not redraw over time');
    const visibleSpectrogramFrames = Number(
      /кадрів:\s*(\d+)/.exec(metrics.spectrumStatus ?? '')?.[1] ?? 0,
    );
    check(visibleSpectrogramFrames >= 3,
      viewport.name + ': fewer than three spectral columns were retained (' + visibleSpectrogramFrames + ')');

    // Preserve a visual proof while the 432 Hz fixture is still sounding; the later screenshot
    // remains the intentional silence-state proof after the fake analyser injects zeros.
    await page.screenshot({ path: join(OUT, viewport.name + '-live-spectrum.png'), fullPage: true });

    // The fake analyser injects silence after 600 PCM reads. Wait for that
    // explicit transition first, then let the detector's 900 ms hold window expire.
    // The independent time-frequency clock must keep appending blank columns.
    try {
      await page.waitForFunction(() => {
        const stats = window.__liveVisualStats;
        const measuredNote = document.querySelector('#measured-note')?.textContent.trim() ?? '';
        const rms = stats?.timeDomainRms ?? 1;
        return stats?.silenceInjected === true
          && measuredNote === 'Очікування сигналу'
          && rms < 0.01;
      }, { timeout: 15_000 });
    } catch {
      const noPitch = await page.evaluate(() => ({
        spectrumStatus: document.querySelector('#spectrum-status')?.textContent.trim(),
        measuredNote: document.querySelector('#measured-note')?.textContent.trim(),
        measuredFrequency: document.querySelector('#measured-frequency')?.textContent.trim(),
        silenceInjected: window.__liveVisualStats?.silenceInjected ?? false,
        timeDomainReads: window.__liveVisualStats?.timeDomainReads ?? 0,
        rms: window.__liveVisualStats?.timeDomainRms ?? null,
        frames: document.querySelector('#spectrogram-canvas')?.dataset.frameCount ?? null,
      }));
      check(false, viewport.name + ': silence did not release the pitch tracker: ' + JSON.stringify(noPitch));
    }

    const beforeSilentFrames = await page.$eval(
      '#spectrogram-canvas',
      (canvas) => Number(canvas.dataset.frameCount ?? 0),
    );
    await page.waitForFunction((previous) => {
      const canvas = document.querySelector('#spectrogram-canvas');
      return Number(canvas?.dataset.frameCount ?? 0) >= previous + 2;
    }, { timeout: 2_500 }, beforeSilentFrames);
    const afterSilentFrames = await page.evaluate(() => ({
      frames: Number(document.querySelector('#spectrogram-canvas')?.dataset.frameCount ?? 0),
      status: document.querySelector('#spectrum-status')?.textContent.trim(),
      measuredNote: document.querySelector('#measured-note')?.textContent.trim(),
      rms: window.__liveVisualStats?.timeDomainRms ?? null,
    }));
    check(afterSilentFrames.frames >= beforeSilentFrames + 2,
      viewport.name + ': spectrogram stopped advancing when f0 was unavailable');
    check(afterSilentFrames.measuredNote === 'Очікування сигналу',
      viewport.name + ': silent input unexpectedly retained a confident f0');
    check((afterSilentFrames.rms ?? 1) < 0.01,
      viewport.name + ': fake silence still contained significant PCM energy');

    await page.screenshot({ path: join(OUT, viewport.name + '-live.png'), fullPage: true });

    await page.click('#stop-button');
    try {
      await page.waitForFunction(
        () => document.querySelector('#audio-status')?.textContent.includes('Мікрофон вимкнено'),
        { timeout: 5_000 },
      );
    } catch {
      check(false, viewport.name + ': Stop did not close the microphone session');
    }

    const stopped = await page.evaluate(() => ({
      micStatus: document.querySelector('#audio-status')?.textContent.trim(),
      spectrumStatus: document.querySelector('#spectrogram-status')?.textContent.trim(),
      oscillogramStatus: document.querySelector('#oscillogram-status')?.textContent.trim(),
      stopDisabled: document.querySelector('#stop-button')?.disabled,
      pitchHistorySamples: Number(document.querySelector('#pitch-history-layer')?.dataset.sampleCount ?? 0),
    }));
    check(stopped.stopDisabled === true,
      viewport.name + ': Stop control remained enabled after closing capture');
    check(/Увімкни мікрофон/.test(stopped.spectrumStatus ?? ''),
      viewport.name + ': spectrogram history was not cleared on capture Stop (' + (stopped.spectrumStatus ?? 'missing status') + ')');
    check(stopped.pitchHistorySamples === 0,
      viewport.name + ': pitch history was not cleared on capture Stop');
    check(/Сигнал відсутній|Увімкни мікрофон|потребує впевненої виміряної f₀/.test(stopped.oscillogramStatus ?? ''),
      viewport.name + ': oscillogram did not return to its no-signal state');


    check(pageErrors.length === 0,
      viewport.name + ': browser errors: ' + pageErrors.join(' | '));
    check(httpErrors.length === 0,
      viewport.name + ': HTTP errors: ' + httpErrors.join(' | '));

    results.push({ viewport: viewport.name, initial, polar, modeResults, metrics, stopped, pageErrors, httpErrors });
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

writeFileSync(join(OUT, 'result.json'), JSON.stringify({ results, failures }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ viewportCount: results.length, failures }, null, 2) + '\n');
if (failures.length > 0) process.exitCode = 1;
