import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

describe('Android screen behavior', () => {
  it('keeps the display awake while the main Activity is visible', () => {
    const activity = readFileSync(
      `${root}/android/app/src/main/java/com/juv4uk/naturaltuner/MainActivity.java`,
      'utf8',
    );

    expect(activity).toContain(
      'getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)',
    );
  });
});
