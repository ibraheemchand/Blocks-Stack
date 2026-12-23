// Turns assets/icon.svg into the two Android drawings used for the icon and the splash screen.
// Only understands <path data-alpha="…" fill="#rrggbb" d="…"/>. The background is the "sky" colour in colors.xml.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const svg = readFileSync(new URL('../assets/icon.svg', import.meta.url), 'utf8');
const out = new URL('../android/app/src/main/res/drawable/', import.meta.url);

const paths = [...svg.matchAll(/<path\s[^>]*>/g)].map(([tag]) => {
  const get = name => {
    const value = tag.match(new RegExp(`\\s${name}="([^"]+)"`))?.[1];
    if (!value) throw new Error(`Missing ${name} in ${tag}`);
    return value;
  };
  return { alpha: get('data-alpha'), fill: get('fill').toUpperCase(), d: get('d') };
});
if (!paths.length) throw new Error('No <path> found in assets/icon.svg');

function write(name, attributes) {
  const body = paths.map(p => `    <path\n        ${attributes(p).join('\n        ')} />\n`).join('');
  writeFileSync(new URL(name, out), `<?xml version="1.0" encoding="utf-8"?>
<!-- Made from assets/icon.svg by "npm run icons". Do not edit here. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
${body}</vector>
`);
}

mkdirSync(out, { recursive: true });
// The thin outline hides hairline gaps between the faces
write('ic_launcher_foreground.xml', p => [
  `android:fillColor="${p.fill}"`, `android:strokeColor="${p.fill}"`, 'android:strokeWidth="0.4"', `android:pathData="${p.d}"`,
]);
// One colour, for phones that tint all icons to match the wallpaper
write('ic_launcher_monochrome.xml', p => [
  'android:fillColor="#FFFFFF"', `android:fillAlpha="${p.alpha}"`, `android:pathData="${p.d}"`,
]);
console.log('Wrote the icon drawings to android/app/src/main/res/drawable/');
