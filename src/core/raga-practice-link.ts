import type { TuningProfile } from './scale';

export interface RagaPracticeLink {
  href: string;
  /** Null means the tuner only has an A4-derived reference, not a chosen Sa. */
  saFrequencyHz: number | null;
  saSource: TuningProfile['saSource'] | null;
}

/**
 * Build the hand-off URL without turning the A4 anchor into a pretend Sa.
 *
 * The practice page intentionally requires an explicit tonic. A4-derived
 * reference frequencies are useful defaults for Western profiles, but they
 * are not a player's chosen Sa and must never be silently transferred.
 */
export function buildRagaPracticeLink(
  baseUrl: string | URL,
  profile: Pick<TuningProfile, 'id' | 'raga' | 'tonicFrequencyHz' | 'saSource'>,
): RagaPracticeLink {
  if (!profile.raga) {
    throw new TypeError('Практика раґ доступна лише для профілю раґи.');
  }

  const url = new URL('raga-practice.html', baseUrl);
  url.searchParams.set('raga', profile.id);

  const sa = profile.tonicFrequencyHz;
  const canTransferSa =
    profile.saSource !== 'a4-anchor' &&
    Number.isFinite(sa) &&
    sa >= 50 &&
    sa <= 1_000;

  if (canTransferSa) {
    url.searchParams.set('sa', sa.toFixed(2));
    url.searchParams.set('sa-source', profile.saSource);
  } else {
    url.searchParams.delete('sa');
    url.searchParams.delete('sa-source');
  }

  return {
    href: url.toString(),
    saFrequencyHz: canTransferSa ? sa : null,
    saSource: canTransferSa ? profile.saSource : null,
  };
}
