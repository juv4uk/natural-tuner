import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const androidDirectory = resolve(process.cwd(), 'android');
const launcher = process.platform === 'win32' ? 'gradlew.bat' : 'gradlew';
const launcherPath = resolve(androidDirectory, launcher);
const apkPath = resolve(androidDirectory, 'app/build/outputs/apk/debug/app-debug.apk');

if (!existsSync(launcherPath)) {
  throw new Error(`Gradle wrapper not found: ${launcherPath}`);
}

const command = process.platform === 'win32'
  ? (process.env.ComSpec ?? 'cmd.exe')
  : 'bash';
const args = process.platform === 'win32'
  ? ['/d', '/s', '/c', 'gradlew.bat assembleDebug']
  : ['./gradlew', 'assembleDebug'];

const build = spawnSync(command, args, {
  cwd: androidDirectory,
  stdio: 'inherit',
  windowsHide: true,
});

if (build.error) throw build.error;
if (build.signal) {
  throw new Error(`Gradle build was stopped by signal ${build.signal}.`);
}
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

if (!existsSync(apkPath) || statSync(apkPath).size === 0) {
  throw new Error(`Gradle reported success but the APK is missing or empty: ${apkPath}`);
}

console.log(`Debug APK created: ${apkPath}`);
