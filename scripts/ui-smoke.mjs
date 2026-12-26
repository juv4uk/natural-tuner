#!/usr/bin/env node
/**
 * Drive the built app the way a player would, and fail if it misbehaves.
 *
 * Why this exists: on 2026-12-02 a merge left conflict markers in `src/main.ts`
 * and `main` stopped compiling. The suite stayed green through it, because no
 * test imported that file — 328 tests, none of which touched the one module the
 * whole app is built from. A green suite that never loads the app proves nothing
 * about the app.
 *
 * This script loads the real build in headless Chromium, interacts with the
 * controls, and asserts the behaviour a player would notice. It also fails on
 * any page error, which is the cheapest possible guard against a broken bundle.
 *
 * Usage: npm run ui:smoke
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { npmCommand } from './npm-command.mjs';

const require = createRequire(import.meta.url);
const puppeteer = require('puppeteer-core');

const OUT = '.ui-smoke';

function findChromium() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      /* next */
    }
  }
  throw new Error('No Chromium found. Set CHROMIUM_PATH to a Chromium binary.');
}


const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

execFileSync(npmCommand, ['run', 'build'], { stdio: 'inherit' });
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});

let staticServer;
try {
  const distRoot = resolve('dist');
  const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
  };
  staticServer = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const relative = pathname.startsWith('/') ? pathname.slice(1) || 'index.html' : pathname || 'index.html';
    const filename = resolve(distRoot, relative);
    if (filename !== distRoot && !filename.startsWith(distRoot + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const bytes = readFileSync(filename);
      response.writeHead(200, { 'Content-Type': contentTypes[extname(filename)] ?? 'application/octet-stream' });
      response.end(bytes);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  await new Promise((resolve, reject) => {
    staticServer.once('error', reject);
    staticServer.listen(0, '127.0.0.1', resolve);
  });
  const address = staticServer.address();
  if (!address || typeof address === 'string') throw new Error('Could not start the UI smoke server.');
  const origin = 'http://127.0.0.1:' + address.port;

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto(origin + '/index.html', { waitUntil: 'networkidle0', timeout: 60_000 });

  // 1. The bundle loaded at all. Conflict markers or a syntax error land here.
  check(errors.length === 0, `the page reported errors: ${errors.join(' | ')}`);

  const options = await page.$$eval('#profile-select option', (nodes) =>
    nodes.map((node) => ({ value: node.value, text: node.textContent.trim() })),
  );
  check(options.length >= 11, `expected at least 11 profiles in the selector, found ${options.length}`);

  const ragas = options.filter((option) => option.value.startsWith('raga-'));
  check(ragas.length === 3, `expected 3 raga profiles, found ${ragas.length}`);

  // 2. The tuner drone plays each selected companion and changes live when the
  // selector changes. This is behaviour: the UI must route the choice into audio,
  // not merely contain a select element or a source-code string.
  const defaultCompanion = await page.$eval('#drone-companion', (node) => node.value);
  check(defaultCompanion === 'pa', `the default drone companion should be Pa, found ${defaultCompanion}`);

  const droneChoices = [
    { value: 'pa', expected: "Sa + Pa + Sa'" },
    { value: 'ma', expected: "Sa + Ma + Sa'" },
    { value: 'none', expected: "Sa + Sa'" },
  ];
  await page.click('#play-drone');
  for (const [index, choice] of droneChoices.entries()) {
    // The first choice is already active; the next two change it while playback
    // is running and must restart the drone without another Play click.
    if (index > 0) await page.select('#drone-companion', choice.value);
    try {
      await page.waitForFunction((expected) => {
        const status = document.querySelector('#tone-status');
        return status?.classList.contains('is-playing') && status.textContent.includes(expected);
      }, { timeout: 5_000 }, choice.expected);
    } catch {
      const status = await page.$eval('#tone-status', (node) => node.textContent);
      check(false, `drone companion ${choice.value} did not become audible in the UI: ${status}`);
      break;
    }
  }
  await page.click('#stop-tone');
  try {
    await page.waitForFunction(() => {
      const status = document.querySelector('#tone-status');
      return !status?.classList.contains('is-playing') && status?.textContent.includes('Звук зупинено');
    }, { timeout: 3_000 });
  } catch {
    check(false, 'the tuner drone did not stop through the Stop control');
  }

  // 3. Every raga can be selected, and selecting it reveals its panel.
  for (const raga of ragas) {
    await page.select('#profile-select', raga.value);
    const state = await page.evaluate(() => ({
      panelHidden: document.querySelector('#raga-panel').hidden,
      saHidden: document.querySelector('#sa-field').hidden,
      aroha: document.querySelector('#raga-aroha').textContent,
      avaroha: document.querySelector('#raga-avaroha').textContent,
      vaadi: document.querySelector('#raga-vaadi').textContent,
      targetRatio: document.querySelector('#target-ratio').textContent,
    }));
    check(!state.panelHidden, `${raga.value}: the raga panel stayed hidden`);
    check(!state.saHidden, `${raga.value}: the Sa field stayed hidden on a raga profile`);
    check(state.aroha.includes('S'), `${raga.value}: aroha is empty`);
    check(state.avaroha.includes('S'), `${raga.value}: avaroha is empty`);
    check(state.vaadi.length > 0, `${raga.value}: vaadi is empty`);
  }

  // 3. A manual Sa moves the pitches and leaves the intervals alone.
  await page.select('#profile-select', ragas[0].value);
  const before = await page.evaluate(() => ({
    target: document.querySelector('#target-frequency').textContent,
    ratio: document.querySelector('#target-ratio').textContent,
  }));

  await page.evaluate(() => {
    const input = document.querySelector('#sa-custom');
    input.value = '300';
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const after = await page.evaluate(() => ({
    target: document.querySelector('#target-frequency').textContent,
    ratio: document.querySelector('#target-ratio').textContent,
    source: document.querySelector('#sa-source').textContent,
  }));
  check(after.target !== before.target, 'a manual Sa did not change the target frequency');
  check(after.ratio === before.ratio, 'a manual Sa changed the interval ratio');
  check(after.source.includes('вручну'), `the Sa provenance badge says "${after.source}", expected "вручну"`);

  // 4. The selected raga and explicit Sa travel from the tuner to practice.
  const practiceHref = await page.$eval('#raga-practice-link', (node) => node.href);
  const practiceUrl = new URL(practiceHref);
  check(practiceUrl.pathname.endsWith('/raga-practice.html'), 'the raga practice link points to the wrong page');
  check(practiceUrl.searchParams.get('raga') === ragas[0].value, 'the hand-off lost the selected raga');
  check(practiceUrl.searchParams.get('sa') === '300.00', 'the hand-off lost the manual Sa');
  check(practiceUrl.searchParams.get('sa-source') === 'manual', 'the hand-off lost Sa provenance');

  await page.goto(practiceHref, { waitUntil: 'networkidle0', timeout: 60_000 });
  const handedOffSa = await page.evaluate(() => ({
    readout: document.querySelector('#sa-readout').textContent,
    source: document.querySelector('#sa-source-badge').textContent,
    steps: document.querySelectorAll('#sequence-steps .sequence-step').length,
  }));
  check(handedOffSa.readout.includes('300.00'), `practice did not receive the selected Sa: ${handedOffSa.readout}`);
  check(handedOffSa.source.includes('вручну'), `practice did not preserve Sa provenance: ${handedOffSa.source}`);
  check(handedOffSa.steps === 7, `Yaman aroha should show 7 swaras after hand-off, found ${handedOffSa.steps}`);

  // Sa persists per browser by design. Clear only this setting before testing the
  // genuinely unassigned state; otherwise the previous manual Sa survives reload.
  await page.evaluate(() => localStorage.removeItem('natural-tuner.sa.v1'));
  // Without an explicit Sa, the tuner must not substitute the A4 anchor.
  await page.goto(origin + '/index.html', { waitUntil: 'networkidle0', timeout: 60_000 });
  await page.select('#profile-select', ragas[0].value);
  const unassignedSaHref = await page.$eval('#raga-practice-link', (node) => node.href);
  const unassignedSaUrl = new URL(unassignedSaHref);
  check(!unassignedSaUrl.searchParams.has('sa'), 'the hand-off silently substituted the A4 anchor for Sa');
  check((await page.$eval('#raga-practice-hint', (node) => node.textContent)).includes('A4'), 'the no-Sa hint does not distinguish A4 from Sa');

  // 5. A Western profile hides the Sa field again: it has no movable Sa.
  await page.select('#profile-select', 'c-major-5-limit');
  const western = await page.evaluate(() => ({
    saHidden: document.querySelector('#sa-field').hidden,
    panelHidden: document.querySelector('#raga-panel').hidden,
    markers: document.querySelectorAll('.dial-note-dot').length,
  }));
  check(western.saHidden, 'the Sa field is still visible on a Western profile');
  check(western.panelHidden, 'the raga panel is still visible on a Western profile');
  check(western.markers >= 6, `expected dial markers on a Western profile, found ${western.markers}`);

  // 4b. The shruti lattice needs Sa even more than a raga does. It has no raga
  // metadata, and the field used to be gated on exactly that, so it vanished.
  const shruti = options.find((option) => option.value === 'indian-22-shruti');
  if (shruti) {
    await page.select('#profile-select', shruti.value);
    const state = await page.evaluate(() => ({
      saHidden: document.querySelector('#sa-field').hidden,
      markers: document.querySelectorAll('.dial-note-dot').length,
    }));
    check(!state.saHidden, `${shruti.value}: the Sa field is hidden on a shruti profile`);
    check(state.markers > 12, `${shruti.value}: expected more than 12 markers, found ${state.markers}`);
  }

  // 5. Nothing threw while we clicked through all of that.
  check(errors.length === 0, `interaction produced page errors: ${errors.join(' | ')}`);

  await page.screenshot({ path: join(OUT, 'ui-smoke.png'), fullPage: true });

  // 6. Open the second production entry point from the same static server.
  // This catches missing chunks, incorrect base paths and runtime-only errors.
    await page.goto(origin + '/raga-practice.html', { waitUntil: 'networkidle0', timeout: 60_000 });
    const practiceOptions = await page.$$eval('#raga-select option', (nodes) =>
      nodes.map((node) => node.value),
    );
    check(practiceOptions.length === 3, `raga practice should offer 3 researched ragas, found ${practiceOptions.length}`);

    await page.select('#raga-select', 'raga-yaman-5lim');
    await page.$eval('#sa-frequency', (input) => {
      input.value = '177.5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const practiceReady = await page.evaluate(() => ({
      sa: document.querySelector('#sa-readout').textContent,
      steps: document.querySelectorAll('#sequence-steps .sequence-step').length,
      playDisabled: document.querySelector('#play-aroha').disabled,
      droneDisabled: document.querySelector('#start-drone').disabled,
      pakadDisabled: document.querySelector('#play-pakad').disabled,
    }));
    check(practiceReady.sa.includes('177.50'), `practice did not apply entered Sa: ${practiceReady.sa}`);
    check(practiceReady.steps === 7, `Yaman aroha should show 7 swaras, found ${practiceReady.steps}`);
    check(!practiceReady.playDisabled, 'aroha playback stayed disabled after Sa was entered');
    check(!practiceReady.pakadDisabled, 'pakad playback stayed disabled for Yaman');
    check(!practiceReady.droneDisabled, 'drone stayed disabled after Sa was entered');

    // The continuous drone uses the chosen pure Ma (4:3), then stops independently.
    await page.select('#drone-companion', 'ma');
    await page.click('#start-drone');
    try {
      await page.waitForFunction(
        () => document.querySelector('#drone-status').classList.contains('is-playing'),
        { timeout: 5_000 },
      );
      const droneMessage = await page.$eval('#drone-status', (node) => node.textContent);
      check(droneMessage.includes('Ма (4:3)'), `the selected Ma drone was not reflected in status: ${droneMessage}`);
    } catch {
      check(false, 'the continuous drone did not reach the playing state');
    }
    await page.click('#stop-drone');
    await page.waitForFunction(
      () => document.querySelector('#drone-status').textContent.includes('Дрон зупинено'),
      { timeout: 3_000 },
    );

    // Sequence playback also starts, highlights a current swara and responds to Stop.
    await page.click('#play-aroha');
    await page.waitForFunction(
      () => document.querySelector('#sequence-steps .sequence-step.is-active') !== null,
      { timeout: 3_000 },
    );
    await page.click('#stop-sequence');
    check((await page.$eval('#playback-status', (node) => node.textContent)).includes('зупинено'), 'sequence Stop did not update its status');

    await page.setViewport({ width: 390, height: 844 });
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(!mobileOverflow, 'raga practice page overflows horizontally at 390px');
    await page.screenshot({ path: join(OUT, 'raga-practice-mobile.png'), fullPage: true });
    check(errors.length === 0, `raga practice reported page errors: ${errors.join(' | ')}`);

    // The Bansax lab stores measured repeats and their conditions locally.
    await page.goto(origin + '/bansax-lab.html', { waitUntil: 'networkidle0', timeout: 60_000 });
    check((await page.$eval('h1', (node) => node.textContent)).includes('Бансакса'), 'Bansax experiment lab did not load');

    await page.$eval('#geometry-body', (input) => {
      input.value = '440';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // The fake Chromium microphone exercises the real local capture flow.
    await page.click('#capture-microphone');
    await page.waitForFunction(
      () => {
        const status = document.querySelector('#capture-status').textContent;
        return status.startsWith('Готово:') || status.startsWith('Не вдалося отримати');
      },
      { timeout: 12_000 },
    );
    const captured = await page.evaluate(() => ({
      status: document.querySelector('#capture-status').textContent,
      yin: document.querySelector('#trial-yin').value,
      mpm: document.querySelector('#trial-mpm').value,
      autocorrelation: document.querySelector('#trial-autocorrelation').value,
      fft: document.querySelector('#trial-fft').value,
      selectedFundamental: document.querySelector('#trial-fundamental').value,
      stopDisabled: document.querySelector('#cancel-capture').disabled,
    }));
    check(captured.status.startsWith('Готово:'), 'Bansax microphone capture failed: ' + captured.status);
    check(captured.status.includes('YIN ') && captured.status.includes('MPM ') && captured.status.includes('AC '),
      'Bansax capture did not report per-estimator frame support');
    check([captured.yin, captured.mpm, captured.autocorrelation].some((value) => Number(value) > 0),
      'Bansax capture did not populate any pitch estimator');
    check(captured.fft.trim().length > 0, 'Bansax capture did not populate raw FFT peaks');
    check(captured.selectedFundamental === '', 'Bansax capture must not silently choose F₀ from a spectral peak');
    check(captured.stopDisabled, 'Bansax capture Stop remained enabled after the capture completed');
    const captureFormValidity = await page.$eval('#trial-form', (form) => ({
      valid: form.checkValidity(),
      invalidFields: [...form.elements]
        .filter((field) => field instanceof HTMLInputElement && !field.validity.valid)
        .map((field) => ({ id: field.id, value: field.value, stepMismatch: field.validity.stepMismatch })),
    }));
    check(captureFormValidity.valid,
      'Bansax form must remain valid after microphone capture: ' + JSON.stringify(captureFormValidity.invalidFields));

    // Confirm F₀ by hand, save this microphone-derived repeat with its provenance.
    await page.$eval('#trial-repeat', (input) => { input.value = '1'; });
    await page.$eval('#trial-fundamental', (input) => { input.value = '177.5'; });
    const formValidity = await page.$eval('#trial-form', (form) => ({
      valid: form.checkValidity(),
      invalid: [...form.elements]
        .filter((element) => typeof element.checkValidity === 'function' && !element.checkValidity())
        .map((element) => ({
          id: element.id,
          value: element.value,
          message: element.validationMessage,
        })),
    }));
    check(formValidity.valid, 'Bansax repeat form is blocked by native validation: ' + JSON.stringify(formValidity.invalid));
    await page.click('#trial-form button[type="submit"]');
    const microphoneSaveStatus = await page.$eval('#trial-status', (node) => node.textContent);
    check(microphoneSaveStatus.startsWith('Повтор збережено.'), 'Bansax microphone repeat was not saved: ' + microphoneSaveStatus);

    // Change the session geometry after repeat 1. Its saved snapshot must stay at 440 mm.
    await page.$eval('#geometry-body', (input) => {
      input.value = '452';
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // The new geometry starts a fresh repeat sequence.
    check(await page.$eval('#trial-repeat', (input) => input.value) === '1',
      'Bansax repeat numbering did not restart for the new geometry snapshot');
    for (const [index, value] of ['177.4', '177.8'].entries()) {
      const suggestedRepeat = await page.$eval('#trial-repeat', (input) => input.value);
      check(suggestedRepeat === String(index + 1),
        `Bansax did not auto-select repeat ${index + 1} for the current conditions: ${suggestedRepeat}`);
      await page.$eval('#trial-repeat', (input, repeat) => { input.value = String(repeat); }, index + 1);
      await page.$eval('#trial-fundamental', (input, hz) => { input.value = hz; }, value);
      await page.$eval('#trial-yin', (input, hz) => { input.value = hz; }, value);
      await page.$eval('#trial-mpm', (input, hz) => { input.value = hz; }, value);
      await page.$eval('#trial-autocorrelation', (input, hz) => { input.value = hz; }, value);
      await page.click('#trial-form button[type="submit"]');
      const saveStatus = await page.$eval('#trial-status', (node) => node.textContent);
      check(saveStatus.startsWith('Повтор збережено.'), `Bansax repeat ${index + 1} was not saved: ${saveStatus}`);
    }
    const labSaved = await page.evaluate(() => {
      const raw = localStorage.getItem('natural-tuner.bansax-lab.v1');
      const archive = raw ? JSON.parse(raw) : null;
      const firstTrial = archive?.sessions?.[0]?.trials?.[0];
      return {
        summary: document.querySelector('#summary-cards').textContent,
        summaryGroups: [...document.querySelectorAll('#summary-cards .lab-summary-card')].map((card) => ({
          count: card.querySelector('.lab-completion')?.textContent ?? '',
          text: card.textContent ?? '',
        })),
        rows: document.querySelectorAll('#trial-rows tr').length,
        firstRowText: document.querySelector('#trial-rows tr')?.textContent ?? '',
        bodyLength: archive?.sessions?.[0]?.geometry?.straightBodyLengthMm,
        snapshotLengths: archive?.sessions?.[0]?.trials?.map((trial) => trial.conditionsSnapshot?.geometry.straightBodyLengthMm ?? null),
        rowTexts: [...document.querySelectorAll('#trial-rows tr')].map((row) => row.textContent ?? ''),
        storedRepeats: archive?.sessions?.[0]?.trials?.length,
        captureProvenance: firstTrial?.captureProvenance,
        manualMetadata: archive?.sessions?.[0]?.trials?.[1]?.captureProvenance,
      };
    });
    check(labSaved.rows === 3, `Bansax lab should list three repeats, found ${labSaved.rows}`);
    check(labSaved.summaryGroups.length === 2,
      'Bansax lab should split different geometry into two summary groups');
    const summaryCounts = labSaved.summaryGroups.map((group) => group.count);
    check(summaryCounts.includes('1/3') && summaryCounts.includes('2/3'),
      'Bansax lab did not preserve 1/3 and 2/3 completion within separate condition groups: ' + summaryCounts.join(', '));
    const summaryGroupTexts = labSaved.summaryGroups.map((group) => group.text);
    check(summaryGroupTexts.some((text) => text.includes('корпус 440 мм'))
      && summaryGroupTexts.some((text) => text.includes('корпус 452 мм')),
      'Bansax summary cards did not identify the geometry for each group: ' + summaryGroupTexts.join(' | '));
    check(labSaved.bodyLength === 452, `Bansax session geometry was not updated: ${labSaved.bodyLength}`);
    check(labSaved.storedRepeats === 3, `Bansax local archive has ${labSaved.storedRepeats} repeats`);
    check(labSaved.captureProvenance?.audioContextSampleRateHz > 0, 'Bansax repeat lost its audio-context sample rate');
    check(labSaved.captureProvenance?.measurementsEdited === false, 'Choosing F₀ manually incorrectly marked estimator/FFT provenance as edited');
    check(labSaved.manualMetadata === null, 'Manual Bansax repeat inherited microphone provenance');
    check(labSaved.firstRowText.includes('Мікрофон'), 'Bansax journal does not display microphone provenance');
    check(labSaved.firstRowText.includes('YIN'), 'Bansax journal does not display estimator quality');
    check(JSON.stringify(labSaved.snapshotLengths) === JSON.stringify([440, 452, 452]),
      'Bansax per-trial conditions were not preserved: ' + JSON.stringify(labSaved.snapshotLengths));
    check(labSaved.rowTexts[0]?.includes('корпус 440 мм'),
      'First Bansax row did not show its historical 440 mm body length');
    check(labSaved.rowTexts[1]?.includes('корпус 452 мм'),
      'Second Bansax row did not show the updated 452 mm body length');
    await page.reload({ waitUntil: 'networkidle0', timeout: 60_000 });
    check((await page.$eval('#trial-count', (node) => node.textContent)).includes('3'), 'Bansax repeats did not survive reload');
    const reloadedSummaryCounts = await page.$$eval('#summary-cards .lab-completion', (nodes) => nodes.map((node) => node.textContent ?? ''));
    check(reloadedSummaryCounts.includes('1/3') && reloadedSummaryCounts.includes('2/3'),
      'Bansax condition-separated summaries did not survive reload: ' + reloadedSummaryCounts.join(', '));
    check((await page.$eval('#trial-rows tr', (node) => node.textContent)).includes('Мікрофон'),
      'Bansax capture provenance did not survive reload into the journal');
    const reloadedRowTexts = await page.$$eval('#trial-rows tr', (rows) => rows.map((row) => row.textContent ?? ''));
    check(reloadedRowTexts[0]?.includes('корпус 440 мм'),
      'First Bansax trial condition snapshot did not survive reload');
    check(reloadedRowTexts[1]?.includes('корпус 452 мм'),
      'Second Bansax trial condition snapshot did not survive reload');
    check(await page.$eval('#delete-session', (node) => node.disabled), 'delete-session must be disabled while only one session exists');

    // Creating and deleting a separate session must not erase the measured one.
    await page.click('#new-session');
    await page.waitForFunction(() => document.querySelector('#session-select').options.length === 2);
    check(!(await page.$eval('#delete-session', (node) => node.disabled)), 'delete-session stayed disabled with two sessions');
    page.once('dialog', (dialog) => dialog.accept());
    await page.click('#delete-session');
    await page.waitForFunction(() => document.querySelector('#session-select').options.length === 1);
    check((await page.$eval('#trial-count', (node) => node.textContent)).includes('3'), 'deleting another session removed the measured repeats');

    const labOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(!labOverflow, 'Bansax lab overflows horizontally at 390px');
    await page.screenshot({ path: join(OUT, 'bansax-lab-mobile.png'), fullPage: true });
    check(errors.length === 0, `Bansax lab reported page errors: ${errors.join(' | ')}`);
} finally {
  await browser.close();
  if (staticServer?.listening) {
    await new Promise((resolve) => staticServer.close(resolve));
  }
}

writeFileSync(join(OUT, 'result.json'), JSON.stringify({ failures }, null, 2) + '\n', 'utf8');

if (failures.length) {
  console.error('\nUI smoke failed:');
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nUI smoke passed: the tuner loads, raga practice opens, Sa moves pitches, the drone and swara player start/stop, and mobile layout fits.');
