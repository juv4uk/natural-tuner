import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

function read(relativePath: string): string {
  return readFileSync(`${root}/${relativePath}`, 'utf8');
}

describe('UI contract', () => {
  const html = read('index.html');
  const main = read('src/main.ts');
  const measurement = read('src/core/measurement.ts');
  const css = read('src/styles.css');

  const referenced = [...main.matchAll(/byId<[^>]*>\('([^']+)'\)/g)].map((match) => match[1]!);
  const declared = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));

  it('finds every element that main.ts looks up', () => {
    expect(referenced.length).toBeGreaterThan(20);
    const missing = referenced.filter((id) => !declared.has(id));
    expect(missing).toEqual([]);
  });

  it('declares connection state for the base-aware PWA runtime', () => {
    expect(html).toContain('id="connection-status"');
    expect(main).toMatch(/updateConnectionStatus\(\);/);
    expect(main).toContain("window.addEventListener('offline', updateConnectionStatus)");
  });
  it('links the Bansax passport to the standalone experiment lab with a Pages-aware base URL', () => {
    expect(html).toContain('href="%BASE_URL%bansax-lab.html"');
    expect(html).toContain('Відкрити лабораторію контрольованих експериментів Бансакса');
  });

  it('keeps the document language and microphone hint in place', () => {
    expect(html).toContain('<html lang="uk">');
    expect(html).toContain('localhost');
  });

  it('uses a full 360-degree octave dial instead of the linear cents meter', () => {
    expect(html).toContain('id="pitch-dial"');
    expect(html).toContain('id="dial-note-markers"');
    expect(html).toContain('id="dial-needle"');
    expect(html).not.toContain('class="meter-track"');
    // The dial is built from the display profile: the active profile with the
    // notes the user can actually select. Asserting the old literal pinned the
    // call shape rather than the behaviour.
    expect(main).toMatch(/buildDialPositions\(displayProfile\)/);
    expect(main).toMatch(/const displayProfile = \{ \.\.\.profile, notes: selectableNotes\(profile\) \}/);
    expect(main).toContain('frequencyToDialAngle(frequencyHz, dialReferenceC4Hz)');
  });

  it('provides profile JSON import and export controls', () => {
    expect(html).toContain('id="export-profile"');
    expect(html).toContain('id="import-profile"');
    expect(html).toContain('id="profile-file"');
    expect(main).toContain('parseProfileDefinition(await file.text())');
    expect(main).toContain('serializeProfileDefinition(definition)');
    expect(main).toContain('importedProfileDefinitions.push(definition)');
    expect(main).toContain('profiles = resolveProfiles(referenceA4Hz)');
  });

  it('requires a stable measured Sa candidate and explicit acceptance', () => {
    expect(html).toContain('id="capture-sa"');
    expect(html).toContain('id="accept-sa-candidate"');
    expect(html).toContain('id="sa-capture-status"');
    expect(html).toContain('id="reset-sa"');
    expect(main).toContain('measureSa(saMeasurementFrames)');
    expect(main).toContain("acceptSaCandidateButton.addEventListener('click'");
    expect(main).toContain("applyManualSa(String(candidate.frequencyHz), 'measured')");
    expect(main).toContain('persistSaSetting()');
    expect(main).toContain('SA_STORAGE_KEY');
  });

  it('records the active movable Sa and its provenance in measurement history', () => {
    expect(main).toContain('measurementSaSnapshot(profile)');
    expect(main).toContain('...saSnapshot');
    expect(main).toContain("Sa ${formatHz(record.saFrequencyHz)} Hz");
    expect(measurement).toContain("'saFrequencyHz'");
    expect(measurement).toContain("'saSource'");
    expect(measurement).toMatch(/hasMovableSa\(/);
  });

  it('keeps the raga practice hint CSS rule closed', () => {
    expect(css).toMatch(/\.raga-practice-hint\s*\{[^}]*line-height:\s*1\.45;[^}]*\}/);
  });

  it('keeps the swara readout CSS rule closed', () => {
    expect(css).toMatch(/\.swara-readout\s*\{[^}]*min-height:\s*1\.2em;[^}]*\}/);
  });

  it('lets the player set the output level of the tones', () => {
    expect(html).toContain('id="tone-level"');
    expect(html).toContain('type="range"');
    expect(main).toContain('toneLevelToGain(Number(toneLevelInput.value))');
  });

  it('declares the Indian drone controls', () => {
    expect(html).toContain('id="play-drone"');
    expect(html).toContain('id="drone-companion"');
  });

  it('keeps imported profiles across a reload', () => {
    expect(main).toContain('IMPORTED_PROFILES_STORAGE_KEY');
    expect(main).toContain('persistImportedProfiles()');
    expect(main).toContain('loadImportedProfiles()');
  });

  it('shows which degrees keep missing', () => {
    expect(html).toContain('id="practice-summary"');
    expect(html).toContain('id="practice-summary-rows"');
    expect(main).toContain('summarisePractice(measurementHistory');
    expect(main).toContain('renderPracticeSummary()');
    expect(html).toContain('id="practice-instrument"');
    expect(main).toContain('practiceInstruments(measurementHistory)');
    expect(html).toContain('id="practice-window"');
    expect(main).toContain('sinceIso');
    expect(html).toContain('id="export-practice"');
    expect(main).toContain('serializePracticeSummaryCsv(lastPracticeSummaries');
  });

  it('provides arbitrary CSV tuning table import', () => {
    expect(html).toContain('id="import-table"');
    expect(html).toContain('id="table-file"');
    expect(html).toContain('accept=".csv,text/csv"');
    expect(main).toContain('importTuningTable(text');
    expect(main).toContain('findTableDrift(parseTuningTableCsv(text))');
    expect(main).toContain('importedProfileDefinitions.push(definition)');
  });

  it('collects instrument conditions and provides persistent CSV history controls', () => {
    for (const id of [
      'context-instrument',
      'context-fingering',
      'context-mouthpiece',
      'context-reed',
      'context-reed-strength',
      'context-temperature',
      'context-humidity',
      'context-notes',
      'measurement-count',
      'measurement-storage-status',
      'export-measurements',
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(main).toContain('localStorage.getItem(MEASUREMENT_STORAGE_KEY)');
    expect(main).toContain('localStorage.setItem(MEASUREMENT_STORAGE_KEY');
    expect(main).toContain('serializeMeasurementCsv(measurementHistory)');
    expect(measurement).toContain("'targetRatioNumerator'");
    expect(measurement).toContain("'mpmFrequencyHz'");
  });

  it('exposes exact interval comparison and simultaneous playback controls', () => {
    for (const id of [
      'interval-first',
      'interval-second',
      'interval-ratio',
      'interval-cents',
      'interval-deviation',
      'interval-beat',
      'interval-frequencies',
      'interval-direction',
      'interval-description',
      'play-interval',
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(main).toContain('compareNotes(first, second)');
    expect(main).toContain('comparison.ratioText');
    expect(main).toContain('comparison.beatHz');
    expect(main).toContain('playTones(`');
  });

  it('exposes three-voice chord harmonic convergence controls', () => {
    for (const id of [
      'chord-first',
      'chord-second',
      'chord-third',
      'chord-common-ratio',
      'chord-common-frequency',
      'chord-partials',
      'chord-status',
      'play-chord',
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(main).toContain('analyzeChordHarmonicConvergence(selected, profile.tonicFrequencyHz)');
    expect(main).toContain('tone.partialNumber');
    expect(main).toContain('chord.map((note) => note.frequencyHz)');
  });

  it('defaults to the chromatic 5-limit profile and filters routine note choices', () => {
    expect(main).toContain("const CHROMATIC_PROFILE_ID = 'c-major-5-limit-chromatic'");
    expect(main).toContain("12 півтонів");
    expect(main).toContain('selectableNotes(profile)');
    expect(main).toContain('buildDialPositions(displayProfile)');
  });

  it('provides separate Stop controls for interval and chord playback', () => {
    for (const id of [
      'stop-interval',
      'interval-playback-status',
      'stop-chord',
      'chord-playback-status',
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(main).toContain("stopIntervalButton.addEventListener('click', stopTones)");
    expect(main).toContain("stopChordButton.addEventListener('click', stopTones)");
    expect(main).toContain('tonePlaybackGeneration += 1');
  });

  it('integrates autocorrelation as a third independent estimator', () => {
    expect(main).toContain("import { detectPitchAutocorrelation } from './audio/autocorrelation'");
    expect(main).toContain('if (now - lastAnalysisAt >= 30)');
    expect(main).toContain('analysisFrameCounter += 1');
    expect(main).toContain('analysisFrameCounter % 2 === 0');
    expect(main).toContain('lastAutocorrelationFrequency = autocorrelation?.frequencyHz ?? null');
    expect(main).toContain('lastAutocorrelationFrequency = null');
    expect(main).toContain('YIN ${formatHz(measuredHz)} Hz');
    expect(measurement).toContain("'autocorrelationFrequencyHz'");
    expect(measurement).toContain("'autocorrelationPeriodicity'");
    expect(html).toContain('YIN · MPM · автокореляція');
  });

  it('allows pointer and keyboard selection of a specific dial intonation', () => {
    expect(main).toContain("marker.setAttribute('role', 'button')");
    // A marker must still be reachable by keyboard — through the roving tab stop,
    // not by putting every marker in the tab order.
    expect(main).toContain("marker.setAttribute('tabindex', '-1')");
    expect(main).toMatch(/setRovingTabStop\(/);
    expect(main).toContain("marker.addEventListener('click', activate)");
    expect(main).toContain("marker.addEventListener('keydown'");
    // Enter and Space are handled by resolveDialKey now, not by comparing key
    // names in the handler — see tests/dial-keyboard.test.ts for the behaviour.
    expect(main).toContain('resolveDialKey(');
    expect(main).toContain('lastStableFrequency ?? currentTarget.frequencyHz');
    expect(main).toContain('marker.setAttribute(\'aria-pressed\', String(isTarget))');
  });
});

describe('доступність живого показу', () => {
  const html = read('index.html');
  const css = read('src/styles.css');
  const main = read('src/main.ts');

  function tagWithId(id: string): string {
    const match = new RegExp(`<[^>]*\\sid="${id}"[^>]*>`).exec(html);
    expect(match, `елемент #${id} має існувати`).not.toBeNull();
    return match![0];
  }

  it('не робить показник центів живим регіоном', () => {
    // Він оновлюється на кожен кадр; aria-live на ньому перетворює читання
    // екраном на безперервне бурмотіння, і корисне повідомлення тоне в ньому.
    expect(tagWithId('cents-value')).not.toContain('aria-live');
  });

  it('має окремий регіон для озвучення висоти', () => {
    const region = tagWithId('pitch-announcement');
    expect(region).toContain('aria-live="polite"');
    expect(region).toContain('role="status"');
    expect(region).toContain('visually-hidden');
  });

  it('озвучує стан мікрофона, а не лише показує його', () => {
    const status = tagWithId('audio-status');
    expect(status.includes('aria-live') || status.includes('role="status"')).toBe(true);
  });

  it('ховає регіон озвучення візуально, але не через display:none', () => {
    // display:none прибирає елемент і з дерева доступності — тоді його не
    // прочитають взагалі.
    expect(css).toContain('.visually-hidden');
    const rule = css.slice(css.indexOf('.visually-hidden'));
    expect(rule.slice(0, 400)).not.toContain('display: none');
  });

  it('озвучує висоту через чисту функцію, а не з кожного кадру', () => {
    expect(main).toContain("from './core/announce'");
    expect(main).toContain('pitchAnnouncement(');
  });
});

describe('keyboard access outside the dial', () => {
  // The roadmap item says the dial markers are keyboard-reachable but the rest of the
  // controls are only "native elements, not tested". This makes the claim checkable.
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');

  const interactive = new Set(['button', 'select', 'input', 'a', 'textarea']);

  function tagOf(id: string): string | null {
    const match = new RegExp(`<(\\w+)[^>]*\\sid="${id}"`).exec(html);
    return match ? match[1]!.toLowerCase() : null;
  }

  it('never uses an inline onclick handler', () => {
    // An inline handler is invisible to this test and to the keyboard.
    expect(html).not.toMatch(/\sonclick=/i);
  });

  it('binds click handlers only to elements the keyboard can reach', () => {
    // Handlers are attached to variables, not to byId(...) inline, so the variable has
    // to be resolved back to its id before the element can be checked.
    const variableIds = new Map(
      [...main.matchAll(/const\s+(\w+)\s*=\s*byId<[^>]*>\('([^']+)'\)/g)]
        .map((match) => [match[1]!, match[2]!] as const),
    );
    const boundVariables = [...main.matchAll(/(\w+)\.addEventListener\('click'/g)]
      .map((match) => match[1]!);

    const boundIds = boundVariables
      .map((name) => variableIds.get(name))
      .filter((id): id is string => id !== undefined);

    expect(boundIds.length).toBeGreaterThan(5);
    for (const id of boundIds) {
      const tag = tagOf(id);
      expect(tag, `no element with id "${id}"`).not.toBeNull();
      expect(interactive.has(tag!), `#${id} is a <${tag}> and cannot be focused`).toBe(true);
    }
  });

  it('gives every button a type, so none of them submit a form by accident', () => {
    const buttons = [...html.matchAll(/<button\b[^>]*>/g)].map((match) => match[0]);
    expect(buttons.length).toBeGreaterThan(5);
    for (const button of buttons) {
      expect(button).toMatch(/type="(button|submit)"/);
    }
  });

  it('keeps the dial markers focusable and named', () => {
    // Властивість, а не літерал. Раніше тут стояло tabindex '0' на кожному
    // маркері — тобто тест закріплював саме ту поведінку, яку потім виправили
    // (один tab-stop на групу). Після виправлення цей рядок став червоним, і
    // main поїхав із зеленим CI у червоне.
    expect(main).toContain("marker.setAttribute('tabindex', '-1')");
    expect(main).toContain('setRovingTabStop');
    expect(main).toContain("marker.addEventListener('keydown'");
    expect(main).toContain("marker.setAttribute('role', 'button')");
  });
});


describe('свара-відлік у розмітці', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');

  it('має окремий рядок для свары, поруч із 12-TET', () => {
    expect(html).toContain('id="swara-readout"');
  });

  it('заповнюється лише для профілів зі свара-назвами', () => {
    // Для західної гами рядок мусить лишатися порожнім: свара-назв для неї
    // не існує, і вигадувати їх означало б обманювати.
    expect(main).toContain('swaraReadout(profile, frequencyHz');
    expect(main).toMatch(/swara === null \? '' : formatSwaraReadout\(swara\)/);
  });

  it('очищується, коли сигнал зник', () => {
    expect(main).toMatch(/swaraLine\.textContent = '';/);
  });
});

describe('частота відсікання в калькуляторі отворів', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');

  it('показує межу, до якої отвори керують висотою', () => {
    expect(main).toContain('cutoffFrequencyHz');
    expect(main).toContain('Отвори керують висотою до');
  });

  it('попереджає, коли верхня ціль вища за відсікання', () => {
    expect(main).toContain('ВИЩЕ відсікання');
  });

  it('бере крок із фактичних позицій, а не зі сталої', () => {
    expect(main).toContain('medianGapMm');
    expect(main).toMatch(/halfSpacingM: medianGapMm \/ 2000/);
  });
});

describe('злам регістра в панелі орнаментики', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');

  it('має окремий рядок для попередження про злам', () => {
    expect(html).toContain('id="ornament-register-break"');
  });

  it('попереджає про злам і не лякає, коли ковзання можливе', () => {
    // Одне читання замість пʼяти. Текстом варто тримати те, що бачить гравець:
    // причину (дванадцятий, а не октава) і спокійний випадок — попередження,
    // яке мовчить про норму, читається як заборона грати. Імена функції й класу
    // (`registerCrossing`, `is-crossing`) гарантує компілятор, перевіряти їх
    // текстом — марно.
    expect(main).toMatch(/перетинає злам регістра[\s\S]*дванадцятий \(19 півтонів\)[\s\S]*Ковзання тут можливе/);
  });
});

describe('накладання піків на непарну серію в лабораторії', () => {
  const html = readFileSync(new URL('../bansax-lab.html', import.meta.url), 'utf8');
  const lab = readFileSync(new URL('../src/bansax-lab.ts', import.meta.url), 'utf8');

  it('має окремий рядок для результату', () => {
    expect(html).toContain('id="series-fit"');
  });

  it('показує числа, а не вердикт', () => {
    expect(lab).toContain('rankSeriesFits');
    expect(lab).toContain('Кандидат F₀');
    expect(lab).toContain('середнє відхилення');
  });

  it('каже прямо, коли доказів замало', () => {
    expect(lab).toContain('Доказів замало');
    expect(lab).toContain('hasEnoughEvidence');
  });
});

describe('Reference pitch explainer', () => {
  const html = read('index.html');
  const main = read('src/main.ts');

  it('declares the explainer next to the reference control', () => {
    expect(html).toContain('id="reference-explainer"');
    expect(main).toContain("'reference-explainer'");
  });

  it('re-renders when the reference changes, not only on load', () => {
    const applyFn = main.slice(main.indexOf('function applyReference'));
    expect(applyFn.slice(0, 600)).toContain('renderReferenceExplainer');
  });

  it('tells the user what does not change', () => {
    expect(main).toContain('describeReferencePitch');
    expect(read('src/core/reference-pitch.ts')).toContain('Інтервали від цього не змінюються');
  });
});

describe('Practice trend line', () => {
  const html = read('index.html');
  const main = read('src/main.ts');

  it('declares the trend line inside the practice summary', () => {
    expect(html).toContain('id="practice-trend"');
    expect(main).toContain("'practice-trend'");
  });

  it('renders it from the history, filtered by the chosen instrument', () => {
    expect(main).toContain('summariseTrend');
    expect(main).toMatch(/instrument: chosen \|\| undefined/);
  });

  it('carries the verdict as data so the style can differ per case', () => {
    expect(main).toContain('dataset.verdict = trend.verdict');
    expect(read('src/styles.css')).toContain("data-verdict='drifting-sharp'");
  });
});

describe('Live radial pitch history', () => {
  const html = read('index.html');
  const main = read('src/main.ts');

  it('declares separate accuracy paths and a latest-sample marker on the dial', () => {
    expect(html).toContain('id="pitch-history-layer"');
    expect(html).toContain('id="pitch-history-in-tune"');
    expect(html).toContain('id="pitch-history-near"');
    expect(html).toContain('id="pitch-history-off"');
    expect(html).toContain('id="pitch-history-latest"');
  });

  it('uses the existing stabilized tracker and the target captured with each sample', () => {
    expect(main).toContain("import { RadialPitchHistory } from './core/radial-pitch-history'");
    expect(main).toContain('const pitchHistory = new RadialPitchHistory()');
    expect(main).toContain('pitchHistory.add(performance.now(), smoothed, note.frequencyHz)');
    expect(main).toContain('pitchHistory.getGeometry(nowMs, dialReferenceC4Hz)');
    expect(main).toContain('pitchHistory.clear()');
  });

  it('keeps path aging on a monotonic display clock, not a second microphone loop', () => {
    expect(main).toContain('const pitchHistoryNow = performance.now()');
    expect(main).toContain('pitchHistoryNow - lastPitchHistoryRenderAt >= 80');
    // main.ts законно володіє одним AudioContext для мікрофона тюнера.
    // Стерегти треба інше: живий показ не відкриває ДРУГЕ джерело звуку.
    const visualisations = read('src/ui/live-audio-visualizations.ts');
    expect(visualisations).not.toContain('new AudioContext()');
  });
});

describe('Test hygiene', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));

  it('does not assert on function declarations in the source', () => {
    // `expect(main).toContain('function foo(')` proves the code is *written* a
    // certain way, not that it *does* anything. It breaks on a rename and passes
    // when the function is never called. Behaviour belongs in a test of the
    // module; wiring may assert that the call exists, not how it is spelled.
    const offenders: string[] = [];
    for (const name of readdirSync(`${root}/tests`).filter((file) => file.endsWith('.test.ts'))) {
      const body = readFileSync(`${root}/tests/${name}`, 'utf8');
      for (const line of body.split('\n')) {
        const code = line.trim();
        // Коментарі й сам цей тест не є порушенням.
        if (code.startsWith('//') || code.startsWith('*')) continue;
        if (/^expect\(\w+\)\.toContain\(\s*['"]function \w+\(/.test(code)) {
          offenders.push(`${name}: ${code}`);
        }
      }
    }
    expect(offenders, offenders.join('\n')).toEqual([]);
  });
});
