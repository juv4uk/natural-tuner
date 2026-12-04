import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const packageJson = JSON.parse(readFileSync(`${root}/package.json`, 'utf8')) as {
  version: string;
  scripts: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const packageLock = JSON.parse(readFileSync(`${root}/package-lock.json`, 'utf8')) as {
  packages: Record<string, {
    version?: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  }>;
};
const androidBuild = readFileSync(`${root}/android/app/build.gradle`, 'utf8');
const debugRunner = readFileSync(`${root}/scripts/android-debug.mjs`, 'utf8');
const androidWorkflow = readFileSync(`${root}/.github/workflows/android.yml`, 'utf8');

describe('Android Capacitor toolchain', () => {
  it('declares matching Capacitor 9 runtime and CLI dependencies', () => {
    expect(packageJson.dependencies).toMatchObject({
      '@capacitor/android': '9.0.0',
      '@capacitor/app': '9.0.2',
      '@capacitor/core': '9.0.0',
    });
    expect(packageJson.devDependencies?.['@capacitor/cli']).toBe('9.0.0');
  });

  it('keeps npm lockfile root and Android versionName in sync with package.json', () => {
    expect(packageLock.packages['']?.version).toBe(packageJson.version);
    const versionName = androidBuild.match(/versionName\s+"([^"]+)"/u)?.[1];
    expect(versionName).toBe(packageJson.version);
  });

  it('increments Android versionCode beyond the last published APK', () => {
    // The published v0.5.5 APK used versionCode 7; Android updates must be monotonic.
    const lastPublishedVersionCode = 7;
    const versionCode = Number(androidBuild.match(/versionCode\s+(\d+)/u)?.[1]);

    expect(Number.isSafeInteger(versionCode)).toBe(true);
    expect(versionCode).toBeGreaterThan(lastPublishedVersionCode);

    const releaseWorkflow = readFileSync(`${root}/.github/workflows/release.yml`, 'utf8');
    const ciWorkflow = readFileSync(`${root}/.github/workflows/ci.yml`, 'utf8');
    expect(releaseWorkflow).toContain('node scripts/verify-release-version.mjs');
    expect(ciWorkflow).toContain('node scripts/verify-release-version.mjs');
  });

  it('provides working scripts for sync, open and a cross-platform debug build', () => {
    expect(packageJson.scripts['cap:sync']).toBe('npm run build && cap sync android');
    expect(packageJson.scripts['cap:open']).toBe('cap open android');
    expect(packageJson.scripts['android:debug']).toBe('npm run cap:sync && node scripts/android-debug.mjs');
    expect(debugRunner).toContain('gradlew.bat assembleDebug');
    expect(debugRunner).toContain("'./gradlew', 'assembleDebug'");
    expect(debugRunner).toContain('app/build/outputs/apk/debug/app-debug.apk');
  });

  it('builds Android in CI and retains the APK as an artifact rather than git content', () => {
    expect(androidWorkflow).toContain('java-version: \'21\'');
    expect(androidWorkflow).toContain("packages: 'platform-tools'");
    const releaseWorkflow = readFileSync(`${root}/.github/workflows/release.yml`, 'utf8');
    const stableSdkInstall = 'sdkmanager --install "platforms;android-37.0" "build-tools;36.0.0"';
    expect(androidWorkflow).toContain(stableSdkInstall);
    expect(releaseWorkflow).toContain(stableSdkInstall);
    expect(androidWorkflow).not.toContain('--channel=3');
    expect(releaseWorkflow).not.toContain('--channel=3');
    expect(androidWorkflow).toContain('npm ci');
    expect(androidWorkflow).toContain('npm run android:debug');
    expect(androidWorkflow).toContain('actions/upload-artifact@v4');
    expect(androidWorkflow).toContain('workflow_dispatch:');

    const bundleInputs = [
      'src/**',
      'public/**',
      '*.html',
      'vite.config.ts',
      'tsconfig*.json',
      '.nvmrc',
      '*.js',
      '*.css',
    ];

    // Every bundle input must trigger the same APK build on push and pull_request.
    for (const input of bundleInputs) {
      expect(androidWorkflow.split(`- '${input}'`)).toHaveLength(3);
    }
  });
});
