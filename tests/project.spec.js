// The Android settings and the scripts. The finished APK is checked again in GitHub Actions.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const res = 'android/app/src/main/res';
const manifest = () => read('android/app/src/main/AndroidManifest.xml').replace(/<!--.*?-->/gs, '');
const config = () => JSON.parse(read('capacitor.config.json'));

// The ID itself may change before publishing (see README), but every place must then change together
test('name and ID are the same everywhere', () => {
  expect(config()).toMatchObject({ appName: 'Blocks Stack', webDir: 'www' });
  const id = config().appId, java = 'android/app/src/main/java';
  expect(id).toMatch(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);
  const gradle = read('android/app/build.gradle'), strings = read(`${res}/values/strings.xml`);
  expect(gradle).toContain(`namespace = "${id}"`);
  expect(gradle).toContain(`applicationId "${id}"`);
  expect(strings).toContain('<string name="app_name">Blocks Stack</string>');
  expect(strings).toContain('<string name="title_activity_main">Blocks Stack</string>');
  expect(strings).toContain(`<string name="package_name">${id}</string>`);
  expect(strings).toContain(`<string name="custom_url_scheme">${id}</string>`);
  const code = readdirSync(java, { recursive: true }).filter(f => f.endsWith('.java')).map(f => f.replaceAll('\\', '/'));
  expect(code).toEqual([`${id.replaceAll('.', '/')}/MainActivity.java`]);
  expect(read(`${java}/${code[0]}`)).toMatch(new RegExp(`^package ${id.replaceAll('.', '\\.')};`));
});

test('portrait only', () => {
  const activity = manifest().match(/<activity[^>]*>/s)[0];
  expect(activity).toContain('android:name=".MainActivity"');
  expect(activity).toContain('android:screenOrientation="portrait"');
  // Android 16 and newer ignore "portrait" on big screens, except for games
  expect(manifest().match(/<application[^>]*>/s)[0]).toContain('android:appCategory="game"');
});

test('VIBRATE is the only permission', () => {
  const asked = [...manifest().matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map(m => m[1]);
  expect(asked).toEqual(['android.permission.VIBRATE']);
  expect(manifest()).not.toContain('INTERNET');
});

test('the game is inside the app and never comes from a website', () => {
  expect(config().server?.url).toBeUndefined();
  expect(JSON.stringify(config())).not.toMatch(/https?:/);
  expect(read('index.html')).not.toMatch(/https?:|<link|<script[^>]*src|@import|url\(/);
});

test('the splash screen and icon use the sky colour', () => {
  expect(read(`${res}/values/colors.xml`)).toMatch(/<color name="sky">#bfe5f5</i);
  expect(config().backgroundColor).toBe('#bfe5f5');
  const styles = read(`${res}/values/styles.xml`);
  expect(styles).toContain('<item name="windowSplashScreenBackground">@color/sky</item>');
  expect(styles).toContain('<item name="windowSplashScreenAnimatedIcon">@drawable/ic_launcher_foreground</item>');
  for (const icon of ['ic_launcher', 'ic_launcher_round']) {
    const xml = read(`${res}/mipmap-anydpi-v26/${icon}.xml`);
    expect(xml).toContain('<background android:drawable="@color/sky"/>');
    expect(xml).toContain('<foreground android:drawable="@drawable/ic_launcher_foreground"/>');
  }
});

// Runs a script in a temporary copy, so the real files never change
function runCopy(script, needs, testInfo) {
  const dir = testInfo.outputPath('copy');
  mkdirSync(dir, { recursive: true });
  for (const path of [script, ...needs]) cpSync(path, `${dir}/${path}`, { recursive: true });
  execFileSync(process.execPath, [`${dir}/${script}`]);
  return dir;
}

test('the web folder is an exact copy of index.html', ({}, testInfo) => {
  const dir = runCopy('scripts/build-web.mjs', ['index.html'], testInfo);
  expect(readdirSync(`${dir}/www`)).toEqual(['index.html']);
  expect(readFileSync(`${dir}/www/index.html`).equals(readFileSync('index.html'))).toBe(true);
});

test('the Android icons match assets/icon.svg', ({}, testInfo) => {
  const dir = runCopy('scripts/make-icons.mjs', ['assets/icon.svg'], testInfo);
  const files = readdirSync(`${dir}/${res}/drawable`).sort();
  expect(files).toEqual(['ic_launcher_foreground.xml', 'ic_launcher_monochrome.xml']);
  for (const file of files) expect(read(`${dir}/${res}/drawable/${file}`)).toBe(read(`${res}/drawable/${file}`));
});

test('no packages, built apps, signing files or second copy of the game in Git', () => {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n');
  expect(files).toContain('package-lock.json');
  expect(files.filter(f => /(^|\/)(node_modules|www|build)\/|\.(apk|aab|jks|keystore|p12)$|(^|\/)(\.env|local\.properties|keystore\.properties)/.test(f))).toEqual([]);
  expect(files.filter(f => /\.html$/.test(f))).toEqual(['index.html']);
});

test('the signing key and password only come from GitHub secrets', () => {
  const gradle = read('android/app/build.gradle');
  expect(gradle).toContain("System.getenv('SIGNING_KEY_FILE')");
  expect([...gradle.matchAll(/(?:storePassword|keyPassword) (.+)/g)].map(m => m[1]))
    .toEqual(["System.getenv('SIGNING_PASSWORD')", "System.getenv('SIGNING_PASSWORD')"]);
  // Pull requests must never see the real key
  expect(read('.github/workflows/android.yml')).not.toContain('secrets.');
  const release = read('.github/workflows/release.yml');
  expect(release).toMatch(/^on:\n  workflow_dispatch:\n\n/m);
  expect(release).toContain("github.ref == 'refs/heads/main'");
  const order = ['npm test', 'secrets.SIGNING_KEY', 'assembleRelease', 'check-release.sh', 'upload-artifact'].map(s => release.indexOf(s));
  expect(Math.min(...order)).toBeGreaterThan(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

test('GitHub Actions runs the tests and uploads the APK', () => {
  const steps = read('.github/workflows/android.yml');
  expect(steps).toMatch(/^on:\n  pull_request:\n  workflow_dispatch:\n/m);
  const order = ['npm ci', 'npm test', 'gradlew assembleDebug', 'name: blocks-stack-debug-apk'].map(s => steps.indexOf(s));
  expect(Math.min(...order)).toBeGreaterThan(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});
