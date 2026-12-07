// Copies the ffmpeg.wasm core into public/ so video tools work offline and without a CDN.
import { cpSync, mkdirSync, existsSync } from 'node:fs';
const src = 'node_modules/@ffmpeg/core/dist/esm/';
if (existsSync(src)) {
  mkdirSync('public/ffmpeg', { recursive: true });
  for (const f of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) cpSync(src + f, 'public/ffmpeg/' + f);
}
