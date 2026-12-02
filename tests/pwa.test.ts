import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path: string) => readFileSync(`${root}/${path}`, 'utf8');

describe('PWA shell and GitHub Pages deployment', () => {
  const html = read('index.html');
  const practiceHtml = read('raga-practice.html');
  const main = read('src/main.ts');
  const practice = read('src/raga-practice.ts');
  const handoff = read('src/core/raga-practice-link.ts');
  const manifest = JSON.parse(read('public/manifest.webmanifest')) as { name: string; description: string; start_url: string; scope: string; display: string; icons: Array<{ src: string; sizes: string; type: string }>; shortcuts?: Array<{ name: string; url: string }> };
  const worker = read('public/service-worker.js');
  const vite = read('vite.config.ts');
  const packageJson = JSON.parse(read('package.json')) as { scripts: Record<string, string> };

  it('has a standalone manifest with installable PNG icon sizes', () => {
    expect(html).toContain('rel="manifest" href="%BASE_URL%manifest.webmanifest"');
    expect(practiceHtml).toContain('rel="manifest" href="%BASE_URL%manifest.webmanifest"');
    expect(manifest.name).toBe('Natural Tuner');
    expect(manifest.description).toContain('натурального строю');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.display).toBe('standalone');
    expect(manifest.shortcuts).toContainEqual(expect.objectContaining({
      name: 'Практика раґ',
      url: './raga-practice.html',
    }));
    expect(manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }),
    ]));
  });

  it('registers the service worker only in production secure contexts and respects base path', () => {
    expect(main).toContain('!import.meta.env.PROD');
    expect(main).toContain("!window.isSecureContext");
    expect(main).toContain("new URL('service-worker.js', baseUrl)");
    expect(main).toContain('navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname })');
    expect(main).toContain('import.meta.env.BASE_URL');
  });

  it('lets the practice page register the service worker when opened directly', () => {
    expect(practice).toContain("new URL('service-worker.js', baseUrl)");
    expect(practice).toContain('navigator.serviceWorker.register(workerUrl, { scope: baseUrl.pathname })');
    expect(practice).toContain("url.searchParams.set('raga', ragaSelect.value)");
    expect(practice).toContain("url.searchParams.set('sa', rawSa)");
    expect(practice).toContain("url.searchParams.set('sa-source', currentSaSource)");
  });

  it('links a selected raga to practice and only transfers an explicit Sa', () => {
    expect(html).toContain('id="raga-practice-link"');
    expect(html).toContain('id="raga-practice-hint"');
    expect(main).toContain("import { buildRagaPracticeLink } from './core/raga-practice-link'");
    expect(main).toContain('buildRagaPracticeLink(baseUrl, profile)');
    expect(main).toContain('handoff.saFrequencyHz === null');
    expect(handoff).toContain("profile.saSource !== 'a4-anchor'");
    expect(handoff).toContain("url.searchParams.set('sa-source', profile.saSource)");
    expect(handoff).toContain("url.searchParams.delete('sa')");
  });

  it('preserves Sa provenance on the practice page', () => {
    expect(practiceHtml).toContain('id="sa-source-badge"');
    expect(practice).toContain("url.searchParams.get('sa-source')");
    expect(practice).toContain("currentSaSource = requestedSource");
    expect(practice).toContain("saSource: currentSaSource");
    expect(practice).toContain("currentSaSource = 'manual'");
  });


  it('links a selected raga to practice and only transfers an explicit Sa', () => {
    expect(html).toContain('id="raga-practice-link"');
    expect(html).toContain('id="raga-practice-hint"');
    expect(main).toContain("import { buildRagaPracticeLink } from './core/raga-practice-link'");
    expect(main).toContain('buildRagaPracticeLink(baseUrl, profile)');
    expect(main).toContain('handoff.saFrequencyHz === null');
    expect(handoff).toContain("profile.saSource !== 'a4-anchor'");
    expect(handoff).toContain("url.searchParams.set('sa-source', profile.saSource)");
    expect(handoff).toContain("url.searchParams.delete('sa')");
  });

  it('preserves Sa provenance on the practice page', () => {
    expect(practiceHtml).toContain('id="sa-source-badge"');
    expect(practice).toContain("url.searchParams.get('sa-source')");
    expect(practice).toContain("currentSaSource = requestedSource");
    expect(practice).toContain("saSource: currentSaSource");
    expect(practice).toContain("currentSaSource = 'manual'");
  });

  it('offers a movable-Sa drone and independent Stop control on the practice page', () => {
    expect(practiceHtml).toContain('id="drone-companion"');
    expect(practiceHtml).toContain('id="drone-upper-sa"');
    expect(practiceHtml).toContain('id="start-drone"');
    expect(practiceHtml).toContain('id="stop-drone"');
    expect(practice).toContain("import { buildDrone, type DroneCompanion } from './core/drone'");
    expect(practice).toContain("import { TonePlayer } from './audio/tone'");
    expect(practice).toContain("new TonePlayer()");
    expect(practice).toContain("startDroneButton.addEventListener('click'");
    expect(practice).toContain("stopDroneButton.addEventListener('click'");
    expect(practice).toContain("stopDrone('Sa або раґу змінено — дрон зупинено.')");
    expect(practice).toContain('droneStarting || dronePlayer.isPlaying');
  });

  it('pre-caches both app pages and their referenced assets for offline navigation', () => {
    expect(worker).toContain('precacheAppShell');
    expect(worker).toContain("new URL('raga-practice.html', APP_ROOT).href");
    expect(worker).toContain("request.mode === 'navigate'");
    expect(worker).toContain('documentUrl.search =');
    expect(worker).toContain('documentUrl.hash =');
    expect(worker).toContain('cache.match(documentUrl.href)');
    expect(worker).toContain('cache.put(documentUrl.href');
    expect(worker).toContain('cache.match(APP_ROOT.href)');
    expect(worker).toContain('self.clients.claim()');
    expect(worker).toContain('natural-tuner-shell-');
    expect(worker).toContain("cache: 'reload'");
  });

  it('builds both HTML entry points using the GitHub Pages project-site base path', () => {
    expect(vite).toContain("resolve(process.cwd(), 'index.html')");
    expect(vite).toContain("resolve(process.cwd(), 'raga-practice.html')");
    expect(packageJson.scripts['build:pages']).toContain('--base=/natural-tuner/');
  });

  it('includes valid PNG icon signatures in public assets', () => {
    const icon192 = readFileSync(`${root}/public/icons/icon-192.png`);
    const icon512 = readFileSync(`${root}/public/icons/icon-512.png`);
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(icon192.subarray(0, 8)).toEqual(signature);
    expect(icon512.subarray(0, 8)).toEqual(signature);
  });
});
