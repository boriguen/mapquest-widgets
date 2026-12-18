/**
 * Builds the API-response embed (embed/api-response) into static files for the MapQuest developer docs, which serve
 * it from their own origin under any base path: index.html, main.js, main.css, the MapLibre worker and the MapQuest
 * logo, all linked relatively (lib/publicAssetUrl.ts). No Next.js server and no app/api route is involved; the map
 * calls MapQuest directly with the key the docs post to it.
 *
 * Usage: npm run build:embed
 * Output: out/embed/api-response/ (replaced on every run)
 * Exit codes: 0 built, 1 build failed.
 */
import { build } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'embed/api-response');
const outdir = join(root, 'out/embed/api-response');
const maplibreDist = join(root, 'node_modules/maplibre-gl/dist');

rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });

try {
  const result = await build({
    entryPoints: { main: join(source, 'main.tsx') },
    outdir,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    jsx: 'automatic',
    minify: true,
    legalComments: 'none',
    metafile: true,
    logLevel: 'warning',
    // Next.js inlines these at build time; the embed always uses the vector road basemap.
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env.NEXT_PUBLIC_MAPQUEST_VECTOR_BASEMAP': '"1"',
    },
    // `'use client'` directives are for Next.js and mean nothing in this bundle.
    logOverride: { 'module-level-directive': 'silent' },
    // The worker loads maplibre-gl-shared.mjs too, so main.js imports the same copy instead of bundling a second one.
    plugins: [
      {
        name: 'maplibre-shared-chunk',
        setup(builder) {
          builder.onResolve({ filter: /maplibre-gl-shared\.mjs$/ }, () => ({
            path: './maplibre-gl-shared.mjs',
            external: true,
          }));
        },
      },
    ],
  });
  for (const [file, { bytes }] of Object.entries(result.metafile.outputs)) {
    console.log(`${file.replace(`${root}/`, '')}  ${(bytes / 1024).toFixed(0)} KiB`);
  }
} catch {
  console.error('build-embed: esbuild failed (see the errors above); fix them and run npm run build:embed again');
  process.exit(1);
}

copyFileSync(join(source, 'index.html'), join(outdir, 'index.html'));
// The worker imports the shared chunk relatively, so both sit next to main.js.
for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
  cpSync(join(maplibreDist, file), join(outdir, file));
}
mkdirSync(join(outdir, 'brand'));
for (const file of ['mapquest-footer-light.svg', 'mapquest-footer-dark.svg']) {
  copyFileSync(join(root, 'public/brand', file), join(outdir, 'brand', file));
}
console.log(`build-embed: wrote ${outdir.replace(`${root}/`, '')}/`);
