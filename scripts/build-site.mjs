import { cp, copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const destination = 'dist/site';
const assets = join(destination, 'assets');
const screenshots = {
  'library-dark': '16.25.03',
  'commit-dark': '16.26.25',
  'game-dark': '16.26.29',
  'about-dark': '16.26.47',
  'library-light': '16.27.22',
  'game-light': '16.30.11',
  'commit-light': '16.31.07',
  'about-light': '16.33.55',
};

await mkdir(assets, { recursive: true });
await cp('website', destination, { recursive: true });
await Promise.all([
  copyFile('src/main/assets/app-icon.png', join(assets, 'app-icon.png')),
  ...Object.entries(screenshots).map(([name, time]) =>
    copyFile(`public/Screenshot 2026-12-18 at ${time}.png`, join(assets, name + '.png')),
  ),
]);
