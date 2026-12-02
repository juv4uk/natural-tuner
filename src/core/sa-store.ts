export const SA_STORAGE_KEY = 'natural-tuner.sa.v1';

export type StoredSaSource = 'manual' | 'measured';

export interface StoredSaSetting {
  frequencyHz: number;
  source: StoredSaSource;
  savedAt: string;
}

const FORMAT_ID = 'natural-tuner-sa';
const FORMAT_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateSetting(value: unknown): StoredSaSetting {
  if (!isRecord(value)) throw new TypeError('Sa setting must be an object.');
  const allowed = ['format', 'version', 'frequencyHz', 'source', 'savedAt'];
  const unexpected = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unexpected.length > 0) throw new TypeError(`Unsupported Sa setting field(s): ${unexpected.join(', ')}.`);
  if (value.format !== FORMAT_ID) throw new TypeError('Unsupported Sa setting format.');
  if (value.version !== FORMAT_VERSION) throw new TypeError('Unsupported Sa setting version.');
  if (typeof value.frequencyHz !== 'number' || !Number.isFinite(value.frequencyHz) || value.frequencyHz <= 0) {
    throw new RangeError('Sa frequency must be a positive finite number.');
  }
  if (value.source !== 'manual' && value.source !== 'measured') {
    throw new TypeError('Sa source must be manual or measured.');
  }
  if (typeof value.savedAt !== 'string' || !Number.isFinite(Date.parse(value.savedAt))) {
    throw new TypeError('Sa savedAt must be a valid date string.');
  }
  return { frequencyHz: value.frequencyHz, source: value.source, savedAt: value.savedAt };
}

export function serializeSaSetting(setting: StoredSaSetting, space = 2): string {
  const validated = validateSetting({ format: FORMAT_ID, version: FORMAT_VERSION, ...setting });
  return JSON.stringify({ format: FORMAT_ID, version: FORMAT_VERSION, ...validated }, null, space);
}

export function parseSaSetting(json: string): StoredSaSetting {
  let value: unknown;
  try {
    value = JSON.parse(json) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown JSON parse error';
    throw new SyntaxError(`Invalid Sa setting JSON: ${detail}`);
  }
  return validateSetting(value);
}
