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
    expect(main).toContain('buildDialPositions(profile)');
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
    expect(main).toContain("marker.setAttribute('tabindex', '0')");
    expect(main).toContain("marker.addEventListener('click', activate)");
    expect(main).toContain("marker.addEventListener('keydown'");
    expect(main).toContain("event.key === 'Enter' || event.key === ' '");
    expect(main).toContain('lastStableFrequency ?? currentTarget.frequencyHz');
    expect(main).toContain("marker.setAttribute('aria-pressed', String(isTarget))");
  });

  it('exposes polite live regions for pitch status without whole-meter chatter', () => {
    // Point live regions on the values that change, not the entire dial container
    expect(html).toContain('id="audio-status"');
    expect(html).toMatch(/id="audio-status"[^>]*role="status"/);
    expect(html).toMatch(/id="audio-status"[^>]*aria-live="polite"/);
    expect(html).toMatch(/id="audio-status"[^>]*aria-atomic="true"/);

    expect(html).toMatch(/id="measured-note"[^>]*role="status"/);
    expect(html).toMatch(/id="measured-note"[^>]*aria-live="polite"/);

    expect(html).toMatch(/id="detected-note"[^>]*role="status"/);
    expect(html).toMatch(/id="detected-note"[^>]*aria-live="polite"/);

    expect(html).toMatch(/id="cents-value"[^>]*role="status"/);
    expect(html).toMatch(/id="cents-value"[^>]*aria-live="polite"/);
    expect(html).toMatch(/id="cents-value"[^>]*aria-atomic="true"/);

    // Whole meter-wrap must NOT be a live region (avoids constant announcements)
    expect(html).not.toMatch(/class="meter-wrap"[^>]*aria-live/);
  });
});
