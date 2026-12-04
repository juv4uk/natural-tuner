#!/usr/bin/env node
/**
 * Перевіряє, що версії вебпакета й Android узгоджені, а versionCode
 * суворо зростає відносно попереднього релізного Git-тегу.
 *
 * Запускається і в CI, і перед публікацією. У CI аргумент версії не потрібен:
 * джерелом є package.json. Release workflow передає версію з тега або input.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const expected = process.argv[2] ?? JSON.parse(readFileSync('package.json', 'utf8')).version;
if (!/^\d+\.\d+\.\d+$/.test(expected)) {
  throw new Error('Release version must be a stable SemVer value: ' + expected);
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const gradle = readFileSync('android/app/build.gradle', 'utf8');

if (pkg.version !== expected || lock.version !== expected || lock.packages?.['']?.version !== expected) {
  throw new Error('package.json and package-lock.json versions must match the release version');
}
if (!gradle.includes('versionName "' + expected + '"')) {
  throw new Error('Android versionName must match package.json');
}

const versionCode = Number(gradle.match(/versionCode\s+(\d+)/)?.[1]);
if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
  throw new Error('Android versionCode must be a positive safe integer');
}

const currentTag = process.env.GITHUB_REF_TYPE === 'tag'
  ? process.env.GITHUB_REF_NAME
  : 'v' + expected;
const tags = execFileSync('git', ['tag', '--list', 'v*', '--sort=-version:refname'], { encoding: 'utf8' })
  .trim().split(/\r?\n/).filter(Boolean);
const previousTag = tags.find((tag) => tag !== currentTag);

if (previousTag) {
  const previousGradle = execFileSync('git', ['show', previousTag + ':android/app/build.gradle'], { encoding: 'utf8' });
  const previousCode = Number(previousGradle.match(/versionCode\s+(\d+)/)?.[1]);
  if (!Number.isSafeInteger(previousCode) || previousCode < 1) {
    throw new Error('Could not read a valid Android versionCode from previous release ' + previousTag);
  }
  if (versionCode <= previousCode) {
    throw new Error('Android versionCode must increase: ' + versionCode + ' <= ' + previousCode + ' (' + previousTag + ')');
  }
  console.log('Android versionCode ' + versionCode + ' > ' + previousCode + ' (' + previousTag + ')');
} else {
  console.log('Android versionCode ' + versionCode + ' is positive; no previous v* tag found.');
}

console.log('Release version ' + expected + ' is consistent across web and Android.');
