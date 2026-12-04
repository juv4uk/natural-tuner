import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const page = readFileSync(`${root}/prototypes/sound-views.html`, 'utf8');

/**
 * Сторінка з трьома поданнями мусить мати живий вхід.
 *
 * Синтетика показує, що подання роблять із **відомим** сигналом. Мікрофон
 * показує, що вони роблять із **вашим** — а саме це від сторінки й потрібно,
 * коли її приміряють до інструмента.
 */
describe('Sound views page', () => {
  it('offers a microphone path next to the synthetic signals', () => {
    expect(page).toContain('getUserMedia');
    expect(page).toContain('id="live-mic"');
  });

  it('asks the browser not to process the signal', () => {
    // Echo cancellation and noise suppression alter the timbre the page is
    // supposed to show.
    expect(page).toContain('echoCancellation: false');
    expect(page).toContain('noiseSuppression: false');
    expect(page).toContain('autoGainControl: false');
  });

  it('says which source is active, so a silent graph is not a mystery', () => {
    expect(page).toContain('id="live-note"');
    expect(page).toContain('джерело: синтетичний сигнал');
  });

  it('falls back to the synthetic signal instead of going blank on refusal', () => {
    // A denied microphone must leave the page usable.
    expect(page).toContain('live.enabled = false');
    expect(page).toContain('liveSampleAt');
  });

  it('keeps the three views in one page, since they answer different questions', () => {
    for (const id of ['history-canvas', 'osc-mode', 'tab-spectrogram']) {
      expect(page, id).toContain(id);
    }
  });
});
