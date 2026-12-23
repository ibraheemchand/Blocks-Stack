// Copies the game into www/, the folder that Capacitor puts inside the app.
// index.html in the main folder is the only copy to edit.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const www = new URL('www/', root);

rmSync(www, { recursive: true, force: true });
mkdirSync(www);
cpSync(fileURLToPath(new URL('index.html', root)), fileURLToPath(new URL('index.html', www)));
console.log('Copied index.html to www/');
