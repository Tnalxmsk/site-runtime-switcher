import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

async function build() {
  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  await esbuild.build({
    bundle: true,
    entryPoints: {
      background: path.join(rootDir, 'src/background/index.ts'),
      popup: path.join(rootDir, 'src/popup/index.ts'),
    },
    format: 'esm',
    logLevel: 'info',
    outdir: distDir,
    platform: 'browser',
    sourcemap: false,
    target: 'chrome120',
  });

  await cp(path.join(rootDir, 'manifest.json'), path.join(distDir, 'manifest.json'));
  await cp(path.join(rootDir, 'src/popup/popup.html'), path.join(distDir, 'popup.html'));
  await cp(path.join(rootDir, 'src/popup/popup.css'), path.join(distDir, 'popup.css'));
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
