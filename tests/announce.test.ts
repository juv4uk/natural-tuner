import { describe, expect, it } from 'vitest';
import {
  ANNOUNCE_STEP_CENTS,
  IN_TUNE_CENTS,
  pitchAnnouncement,
  type PitchAnnouncementState,
} from '../src/core/announce';

function state(overrides: Partial<PitchAnnouncementState> = {}): PitchAnnouncementState {
  return { targetId: 'c4', outOfProfile: false, cents: 0, ...overrides };
}

describe('озвучення виміряної висоти', () => {
  it('мовчить, коли сигналу немає', () => {
    expect(pitchAnnouncement(null, state({ cents: null }))).toBeNull();
    expect(pitchAnnouncement(state(), state({ cents: null }))).toBeNull();
  });

  it('не озвучує старт, коли все гаразд', () => {
    // Читач екрана не має чути «нуль центів» одразу після завантаження.
    expect(pitchAnnouncement(null, state())).toBeNull();
  });

  it('озвучує старт, якщо висота вже поза профілем', () => {
    expect(pitchAnnouncement(null, state({ outOfProfile: true, cents: 61 }))).toContain(
      'Поза профілем',
    );
  });

  it('озвучує зміну цільової ноти одразу', () => {
    const said = pitchAnnouncement(state(), state({ targetId: 'd4', cents: 3 }));
    expect(said).toBe('Ціль змінена: +3.0 ¢');
  });

  it('озвучує появу попередження «поза профілем»', () => {
    const said = pitchAnnouncement(state({ cents: 40 }), state({ outOfProfile: true, cents: 62 }));
    expect(said).toContain('Поза профілем');
  });

  it('озвучує повернення в межі профілю', () => {
    const said = pitchAnnouncement(
      state({ outOfProfile: true, cents: 70 }),
      state({ outOfProfile: false, cents: 2 }),
    );
    expect(said).toContain('У межах профілю');
  });

  it('каже «на місці» один раз, коли висота вперше влучає в смугу', () => {
    const said = pitchAnnouncement(
      state({ cents: IN_TUNE_CENTS + 4 }),
      state({ cents: IN_TUNE_CENTS - 1 }),
    );
    expect(said).toBe('На місці');
  });

  it('не повторює «на місці» на кожен кадр', () => {
    const previous = state({ cents: 2 });
    expect(pitchAnnouncement(previous, state({ cents: 1 }))).toBeNull();
    expect(pitchAnnouncement(previous, state({ cents: -3 }))).toBeNull();
  });

  it('мовчить про дрібні коливання всередині цілі', () => {
    // Кадрове тремтіння на кілька центів не варте озвучення.
    expect(pitchAnnouncement(state({ cents: 6 }), state({ cents: 9 }))).toBeNull();
  });

  it('озвучує помітний зсув, коли він перевищує крок', () => {
    const said = pitchAnnouncement(
      state({ cents: 12 }),
      state({ cents: 12 + ANNOUNCE_STEP_CENTS }),
    );
    expect(said).toBe('+22.0 ¢');
  });

  it('не заливає слухача повідомленнями, поки висота поза профілем', () => {
    // Поза профілем значення коливається разом із сигналом; озвучується лише
    // сам факт виходу, а не кожне нове число.
    const previous = state({ outOfProfile: true, cents: 60 });
    expect(pitchAnnouncement(previous, state({ outOfProfile: true, cents: 75 }))).toBeNull();
  });

  it('озвучує те саме число, що й на екрані: один знак після коми, крапка, « ¢»', () => {
    expect(pitchAnnouncement(state({ cents: 0 }), state({ targetId: 'e4', cents: -4.25 }))).toBe(
      'Ціль змінена: -4.3 ¢',
    );
  });
});
