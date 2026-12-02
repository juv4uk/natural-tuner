import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const twa = JSON.parse(readFileSync(join(root, "android/twa-manifest.json"), "utf8"));
const webManifest = JSON.parse(
  readFileSync(join(root, "public/manifest.webmanifest"), "utf8"),
);
const workflow = readFileSync(join(root, ".github/workflows/android-apk.yml"), "utf8");
const doc = readFileSync(join(root, "docs/ANDROID_APK.md"), "utf8");

describe("Android packaging", () => {
  it("wraps the published PWA, not a local bundle", () => {
    expect(twa.host).toBe("juv4uk.github.io");
    expect(twa.startUrl).toBe("/natural-tuner/");
    expect(twa.fullScopeUrl).toBe("https://juv4uk.github.io/natural-tuner/");
  });

  it("agrees with the web manifest on the parts a launcher shows", () => {
    expect(twa.name).toBe(webManifest.name);
    expect(twa.themeColor.toLowerCase()).toBe(webManifest.theme_color.toLowerCase());
    expect(twa.backgroundColor.toLowerCase()).toBe(
      webManifest.background_color.toLowerCase(),
    );
    expect(twa.display).toBe(webManifest.display);
  });

  it("uses an application id that cannot collide with someone else's", () => {
    expect(twa.packageId).toMatch(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);
    expect(twa.packageId).toContain("juv4uk");
  });

  it("keeps the version code an integer, because Play refuses a repeat", () => {
    expect(Number.isInteger(twa.appVersionCode)).toBe(true);
    expect(twa.appVersionCode).toBeGreaterThan(0);
    expect(twa.appVersionName).toBe(
      JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version,
    );
  });

  it("never commits the Android project or an APK", () => {
    const ignore = readFileSync(join(root, ".gitignore"), "utf8");
    expect(ignore).toContain("android/dist");
    expect(ignore).toMatch(/\*\.apk/);
    expect(ignore).toMatch(/\*\.aab/);
  });

  it("builds without signing in CI and says so", () => {
    expect(workflow).toContain("--skipSigning");
    expect(workflow).toContain("if-no-files-found: error");
    expect(workflow).not.toMatch(/keystore/i);
  });

  it("states the asset-links obstacle rather than pretending it is solved", () => {
    expect(doc).toContain("https://juv4uk.github.io/.well-known/assetlinks.json");
    expect(doc).toContain("juv4uk.github.io`");
    expect(doc.toLowerCase()).toContain("адресним рядком");
  });
});
