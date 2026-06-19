// ─────────────────────────────────────────────────────────────────────────────
// Build Script
// Uses esbuild to bundle TypeScript for the Chrome extension.
// Outputs:
//   dist/content/contentScript.js  (IIFE — self-contained content script)
//   dist/options.js                (ESM — loaded by options.html)
// Static files (manifest, options.html, icons) are copied to dist/.
// ─────────────────────────────────────────────────────────────────────────────

import * as esbuild from 'esbuild';
import {
  copyFileSync,
  mkdirSync,
  existsSync,
  writeFileSync,
} from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const distDir = resolve(root, 'dist');
const isWatch = process.argv.includes('--watch');

// Create output directories
mkdirSync(resolve(distDir, 'content'), { recursive: true });
mkdirSync(resolve(distDir, 'icons'), { recursive: true });

/** esbuild config for the content script — bundled as IIFE so it is fully
 *  self-contained and does not rely on browser module loading. */
const contentScriptConfig = {
  entryPoints: [resolve(root, 'src/content/contentScript.ts')],
  bundle: true,
  outfile: resolve(distDir, 'content/contentScript.js'),
  format: /** @type {const} */ ('iife'),
  target: ['chrome100'],
  tsconfig: resolve(root, 'tsconfig.json'),
  logLevel: /** @type {const} */ ('info'),
};

/** esbuild config for the options page script. */
const optionsConfig = {
  entryPoints: [resolve(root, 'src/options/options.ts')],
  bundle: true,
  outfile: resolve(distDir, 'options.js'),
  format: /** @type {const} */ ('esm'),
  target: ['chrome100'],
  tsconfig: resolve(root, 'tsconfig.json'),
  logLevel: /** @type {const} */ ('info'),
};

function copyStatics() {
  copyFileSync(resolve(root, 'manifest.json'), resolve(distDir, 'manifest.json'));
  copyFileSync(resolve(root, 'src/options/options.html'), resolve(distDir, 'options.html'));

  // Copy icons if they exist (placeholder SVG icons are created if missing)
  const icon48Src = resolve(root, 'icons/icon48.png');
  const icon128Src = resolve(root, 'icons/icon128.png');

  if (existsSync(icon48Src)) {
    copyFileSync(icon48Src, resolve(distDir, 'icons/icon48.png'));
  } else {
    // Write a minimal placeholder so the manifest does not error
    writePlaceholderIcon(resolve(distDir, 'icons/icon48.png'));
  }

  if (existsSync(icon128Src)) {
    copyFileSync(icon128Src, resolve(distDir, 'icons/icon128.png'));
  } else {
    writePlaceholderIcon(resolve(distDir, 'icons/icon128.png'));
  }

  console.log('[build] Static files copied to dist/');
}

/** Write a minimal 1×1 transparent PNG as a placeholder icon. */
function writePlaceholderIcon(outPath) {
  // Minimal valid PNG bytes for a 1×1 transparent pixel
  const png = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489' +
    '0000000a49444154789c6260000000000200013de8575b0000000049454e44ae426082',
    'hex'
  );
  writeFileSync(outPath, png);
}

if (isWatch) {
  console.log('[build] Starting watch mode...');
  const csCtx = await esbuild.context(contentScriptConfig);
  const optCtx = await esbuild.context(optionsConfig);
  await Promise.all([csCtx.watch(), optCtx.watch()]);
  copyStatics();
  console.log('[build] Watching for changes — reload extension in chrome://extensions after each change');
} else {
  await Promise.all([
    esbuild.build(contentScriptConfig),
    esbuild.build(optionsConfig),
  ]);
  copyStatics();
  console.log('[build] ✅ Build complete → dist/');
}
