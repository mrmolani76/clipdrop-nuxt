import { mkdir, copyFile } from 'node:fs/promises';
const dir = new URL('../public/ffmpeg/', import.meta.url);
await mkdir(dir, { recursive: true });
for (const name of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) {
  await copyFile(new URL('../node_modules/@ffmpeg/core/dist/esm/' + name, import.meta.url), new URL(name, dir));
}
