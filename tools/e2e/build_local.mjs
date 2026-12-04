/**
 * Notfall-Build für den Ende-zu-Ende-Test, wenn `npm ci` nicht geht (kein Zugriff auf npm):
 * bündelt die App mit einem vorhandenen esbuild nach <ziel>/melodiediktat/.
 *
 *   node tools/e2e/build_local.mjs [ziel=/home/claude/site]   (esbuild: Umgebungsvariable ESBUILD)
 *
 * Unterschiede zum Vite-Build: kein Service Worker, abcjs fehlt ggf. (Notenbild wird dann nicht
 * gezeichnet), pitchy ggf. als Platzhalter (Mikrofon-Test). Maßgeblich bleibt der Build in GitHub Actions.
 */
import { createRequire } from 'node:module';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '../..');
const out = join(process.argv[2] ?? '/home/claude/site', 'melodiediktat');
const esbuild = await import(process.env.ESBUILD ?? '/opt/npm-tools/node_modules/esbuild/lib/main.js');
const require = createRequire(join(repo, 'package.json'));
const has = (m) => {
  try {
    require.resolve(m);
    return true;
  } catch {
    return false;
  }
};
const stubs = {
  name: 'stubs',
  setup(b) {
    b.onResolve({ filter: /^virtual:pwa-register$/ }, () => ({ path: 'pwa', namespace: 'stub' }));
    if (!has('pitchy')) b.onResolve({ filter: /^pitchy$/ }, () => ({ path: 'pitchy', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({
      loader: 'js',
      contents:
        a.path === 'pwa'
          ? 'export function registerSW() { return async () => {}; }'
          : 'export class PitchDetector { static forFloat32Array() { return new PitchDetector(); } get inputLength() { return 2048; } findPitch() { return [0, 0]; } }',
    }));
  },
};
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });
const define = { __BUILD_ID__: JSON.stringify('lokal-e2e'), 'import.meta.env.BASE_URL': JSON.stringify('/melodiediktat/') };
const common = { bundle: true, format: 'esm', target: 'es2022', define, sourcemap: true, logLevel: 'warning' };
await esbuild.build({ ...common, entryPoints: [join(repo, 'src/main.ts')], outfile: join(out, 'assets/main.js'), plugins: [stubs], external: has('abcjs') ? [] : ['abcjs'] });
// new URL('./worker.ts', import.meta.url) zeigt auf assets/worker.ts (serve.py liefert .ts als JavaScript)
await esbuild.build({ ...common, entryPoints: [join(repo, 'src/worker.ts')], outfile: join(out, 'assets/worker.ts') });
const html = readFileSync(join(repo, 'index.html'), 'utf8')
  .replaceAll('href="/icon', 'href="./icon')
  .replace('<script type="module" src="/src/main.ts"></script>', '<link rel="stylesheet" href="./assets/main.css" /><script type="module" src="./assets/main.js"></script>');
writeFileSync(join(out, 'index.html'), html);
cpSync(join(repo, 'public'), out, { recursive: true });
console.log(`Gebaut: ${out}`);
