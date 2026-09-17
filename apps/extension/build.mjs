import {build} from 'esbuild';
import {mkdir, copyFile} from 'node:fs/promises';

await mkdir('dist', {recursive: true});

await build({
  entryPoints: [
    'src/service-worker.ts',
    'src/content.ts',
    'src/popup.ts',
    'src/floating.ts',
    'src/ncrp-autofill.ts',
    'src/interceptor.ts'
  ],
  outdir: 'dist',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'chrome120'
});

await copyFile('manifest.json', 'dist/manifest.json');
await copyFile('src/popup.html', 'dist/popup.html');
await copyFile('src/floating.html', 'dist/floating.html');
await copyFile('src/content.css', 'dist/content.css');
