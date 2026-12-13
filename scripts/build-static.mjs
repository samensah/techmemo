// Publish the techBible frontend; cloud functions and the companion stay separate.
import { cp, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
await mkdir(output, { recursive: true });
const staging = await mkdtemp(path.join(root, '.static-build-'));
try {
  // Materialize generated assets before copying the frontend. This also lets
  // local static previews serve the source directory after npm run build.
  const whisperAssets = path.join(root, 'assets', 'whisper');
  await mkdir(whisperAssets, { recursive: true });
  for (const file of ['transformers.min.js', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) {
    await cp(path.join(root, 'node_modules', '@huggingface', 'transformers', 'dist', file), path.join(whisperAssets, file));
  }
  await cp(path.join(root, 'node_modules', '@huggingface', 'transformers', 'LICENSE'), path.join(whisperAssets, 'LICENSE-transformers'));
  for (const item of ['index.html', 'workspace.html', 'assets', 'sw.js', 'manifest.webmanifest']) {
    await cp(path.join(root, item), path.join(staging, item), { recursive: true });
  }
  await rm(output, { recursive: true, force: true });
  await rename(staging, output);
} finally {
  await rm(staging, { recursive: true, force: true });
}
console.log('techBible frontend built in dist/');
