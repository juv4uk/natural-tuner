import { readFileSync } from 'node:fs';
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

  const referenced = [...main.matchAll(/byId<[^>]*>\('([^']+)'\)/g)].map((match) => match[1]!);
  const declared = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));

  it('finds every element that main.ts looks up', () => {
    expect(referenced.length).toBeGreaterThan(20);
    const missing = referenced.filter((id) => !declared.has(id));
    expect(missing).toEqual([]);
  });

  it('declares connection state for the base-aware PWA runtime', () => {
    expect(html).toContain('id="connection-status"');
    expect(main).toContain('function updateConnectionStatus()');
    expect(main).toContain("window.addEventListener('offline', updateConnectionStatus)");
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
    expect(main).toContain('buildDialPositions(displayProfile)');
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

  it('lets the player capture a measured Sa', () => {
    expect(html).toContain('id="capture-sa"');
    expect(html).toContain('id="reset-sa"');
    expect(main).toContain('capturedSaHz = lastStableFrequency');
    expect(main).toContain('retuneProfileToBase');
    expect(main).toContain('capturedSaHz = null');
  });

  it('provides an Indian drone control', () => {
    expect(html).toContain('id="play-drone"');
    expect(main).toContain('buildDrone(activeProfile()');
    expect(main).toContain("upperSa: true");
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
      'stop-interval',
      'interval-playback-status',
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(main).toContain('compareNotes(first, second)');
    expect(main).toContain('comparison.ratioText');
    expect(main).toContain('comparison.beatHz');
    expect(main).toContain('playTones(`');
    expect(main).toContain("stopIntervalButton.addEventListener('click', stopTones)");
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
      'stop-chord',
      'chord-playback-status',
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(main).toContain('analyzeChordHarmonicConvergence(selected, profile.tonicFrequencyHz)');
    expect(main).toContain('tone.partialNumber');
    expect(main).toContain('chord.map((note) => note.frequencyHz)');
    expect(main).toContain("stopChordButton.addEventListener('click', stopTones)");
  });

  it('integrates autocorrelation as a third independent estimator', () => {
    expect(main).toContain("import { detectPitchAutocorrelation } from './audio/autocorrelation'");
    expect(main).toContain('frameCounter % 4 === 0');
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
    expect(main).toContain('function setRovingTabStop(');
    expect(main).toContain("marker.addEventListener('click', activate)");
    expect(main).toContain("marker.addEventListener('keydown'");
    expect(main).toContain("event.key === 'Enter' || event.key === ' '");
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



describe('хроматичний режим і зупинка відтворення', () => {
  const html = read('index.html');
  const main = read('src/main.ts');
  const tone = read('src/audio/tone.ts');
  it('відкриває хроматичний профіль із 12 півтонами за замовчуванням', () => {
    expect(main).toContain("const CHROMATIC_PROFILE_ID = 'c-major-5-limit-chromatic'");
    expect(main).toContain('profileDefinitions.some((item) => item.id === CHROMATIC_PROFILE_ID)');
    expect(main).toContain('let activeProfileId = profileDefinitions.some');
    expect(main).toContain('12 півтонів');
  });

  it('не показує альтернативні інтонації в тюнері, селекторах і циферблаті', () => {
    expect(main).toContain('function selectableNotes(');
    expect(main).toContain('profile.notes.filter((note) => !note.isAlternative)');
    expect(main).toContain('nearestDegree(selectableNotes(profile), frequencyHz)');
    expect(main).toContain('buildDialPositions(displayProfile)');
    expect(main).not.toContain("isAlternative ? ' · альтернатива'");
  });

  it('надає окрему зупинку для опорних тонів, інтервалів та акордів', () => {
    for (const id of ['stop-tone', 'stop-interval', 'stop-chord']) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(main).toContain('tonePlaybackGeneration');
    expect(main).toContain("stopToneButton.addEventListener('click', stopTones)");
    expect(main).toContain("stopIntervalButton.addEventListener('click', stopTones)");
    expect(main).toContain("stopChordButton.addEventListener('click', stopTones)");
  });

  it('скасовує відкладений запуск AudioContext після натискання Stop', () => {
    expect(tone).toContain('private playRequest = 0');
    expect(tone).toContain('const request = ++this.playRequest');
    expect(tone).toContain('if (request !== this.playRequest) return;');
    expect(tone).toContain('this.playRequest += 1');
  });
});
