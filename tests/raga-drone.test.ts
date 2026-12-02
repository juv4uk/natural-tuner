import { describe, expect, it } from 'vitest';
import { buildDrone } from '../src/core/drone';
import { buildProfile } from '../src/core/scale';
import { ragaProfiles } from '../src/data/ragas';

function yamanAtSa(saFrequencyHz: number) {
  const definition = ragaProfiles.find((raga) => raga.id === 'raga-yaman-5lim');
  if (!definition) throw new Error('Профіль Яман відсутній.');
  return buildProfile(definition, 432, {
    saFrequencyHz,
    saSource: 'manual',
  });
}

describe('опорний дрон від рухомої Sa', () => {
  it('будує Sa–Pa–верхню Sa від фактичної частоти Sa', () => {
    const tones = buildDrone(yamanAtSa(177.5), {
      companion: 'pa',
      upperSa: true,
    });

    expect(tones.map((tone) => tone.role)).toEqual(['sa', 'pa', 'sa-upper']);
    expect(tones[0]?.frequencyHz).toBeCloseTo(177.5, 10);
    expect(tones[1]?.frequencyHz).toBeCloseTo(266.25, 10);
    expect(tones[2]?.frequencyHz).toBeCloseTo(355, 10);
    expect(tones[1]!.frequencyHz / tones[0]!.frequencyHz).toBeCloseTo(3 / 2, 12);
    expect(tones[2]!.frequencyHz / tones[0]!.frequencyHz).toBeCloseTo(2, 12);
  });

  it('може використати чисту Ма замість Па', () => {
    const tones = buildDrone(yamanAtSa(177.5), { companion: 'ma' });
    expect(tones.map((tone) => tone.role)).toEqual(['sa', 'ma']);
    expect(tones[1]!.frequencyHz / tones[0]!.frequencyHz).toBeCloseTo(4 / 3, 12);
  });

  it('підтримує лише Са без верхньої октави', () => {
    const tones = buildDrone(yamanAtSa(177.5), {
      companion: 'none',
      upperSa: false,
    });
    expect(tones).toEqual([{ role: 'sa', frequencyHz: 177.5 }]);
  });
});
