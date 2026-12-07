import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ignoredDirs = new Set(['.git', 'node_modules', 'dist', 'test-results', 'playwright-report', '.vercel']);
const extensions = new Set(['.html', '.css', '.js', '.mjs', '.json', '.ts']);
const findings = [];
const vercelConfig = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const sharedAssets = new Map([
  ['/assets/app.css', new Set()],
  ['/assets/auth-client.js', new Set()],
  ['/assets/app.js', new Set()]
]);

function walk(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ignoredDirs.has(entry.name)) walk(join(dir, entry.name));
      continue;
    }
    if (extensions.has(entry.name.slice(entry.name.lastIndexOf('.')))) {
      inspect(join(dir, entry.name));
    }
  }
}

function validatePublicReference(ref, rel) {
  let cleanRef;
  try {
    cleanRef = decodeURIComponent(ref.split('?')[0].split('#')[0]);
  } catch {
    findings.push(`${rel}: invalid URL encoding in reference: ${ref}`);
    return;
  }
  if (!cleanRef || cleanRef.startsWith('/api/')) return;
  if (cleanRef === '/preview' || cleanRef.startsWith('/preview/')) return;

  let current = join(root, 'public');
  for (const segment of cleanRef.replace(/^\/+/, '').split('/').filter(Boolean)) {
    if (!existsSync(current) || !statSync(current).isDirectory()) {
      findings.push(`${rel}: missing public asset or page: ${ref}`);
      return;
    }
    const names = readdirSync(current);
    const exactName = names.find((name) => name === segment);
    if (!exactName) {
      const caseInsensitiveName = names.find((name) => name.toLowerCase() === segment.toLowerCase());
      findings.push(caseInsensitiveName
        ? `${rel}: case mismatch for: ${ref}`
        : `${rel}: missing public asset or page: ${ref}`);
      return;
    }
    current = join(current, exactName);
  }
}

function inspect(file) {
  const text = readFileSync(file, 'utf8');
  const rel = relative(root, file).replace(/\\/g, '/');
  if (/(?:localhost|127\.0\.0\.1|:[3-8]000\b)/i.test(text)
      && !rel.startsWith('scripts/')
      && !rel.startsWith('docs/')
      && !rel.startsWith('.github/')
      && rel !== 'playwright.config.ts') {
    findings.push(`${rel}: contains a localhost or local-port reference`);
  }

  for (const match of text.matchAll(/\bfetch\s*\(\s*(["'])(\/[^"']*)\1/g)) {
    validatePublicReference(match[2], rel);
  }

  if (!file.endsWith('.html')) return;
  if (!/localStorage\.getItem\(['"]cp_theme['"]\)/.test(text)) {
    findings.push(`${rel}: missing the pre-render theme bootstrap.`);
  }
  if (!/id=["']site-header["']/.test(text)) {
    findings.push(`${rel}: missing the shared navbar mount.`);
  }
  if (!/\/assets\/app\.js(?:\?[^"']*)?["']/.test(text)) {
    findings.push(`${rel}: missing the shared script that renders navbar/theme controls.`);
  }

  for (const match of text.matchAll(/(?:href|src)=(["'])([^"'#]+)\1/gi)) {
    let ref;
    try {
      ref = new URL(match[2], 'https://parity.invalid');
    } catch {
      continue;
    }
    const versions = sharedAssets.get(ref.pathname);
    if (!versions) continue;
    const version = ref.searchParams.get('v');
    if (version) versions.add(version);
    else findings.push(`${rel}: shared asset ${ref.pathname} is missing its version query.`);
  }

  const refs = [...text.matchAll(/(?:href|src)=(["'])([^"'#]+)\1/gi)]
    .map((match) => match[2])
    .filter((ref) => ref.startsWith('/') && !ref.startsWith('//'));

  for (const ref of refs) validatePublicReference(ref, rel);
}

walk(root);

for (const [asset, versions] of sharedAssets) {
  if (versions.size !== 1) {
    findings.push(`${asset}: expected one shared cache version across public HTML pages; found ${versions.size}.`);
  }
}

if (vercelConfig.outputDirectory !== 'public') {
  findings.push('vercel.json: outputDirectory must be public so Vercel serves the same frontend as Express.');
}
if (vercelConfig.framework !== null) {
  findings.push('vercel.json: framework must be null so Vercel treats the Express app as Other.');
}
if (vercelConfig.cleanUrls !== true) {
  findings.push('vercel.json: cleanUrls must be enabled for local/Vercel URL parity.');
}

const expectedPreviewRewrites = new Map([
  ['/preview', '/api/local-preview-page'],
  ['/preview.html', '/api/local-preview-page'],
  ['/preview/:role', '/api/local-preview/:role']
]);
const rewrites = new Map((vercelConfig.rewrites || []).map(({ source, destination }) => [source, destination]));
for (const [source, destination] of expectedPreviewRewrites) {
  if (rewrites.get(source) !== destination) {
    findings.push(`vercel.json: preview route ${source} must rewrite to ${destination}.`);
  }
}

const apiFunction = vercelConfig.functions?.['api/**/*.mjs'];
if (apiFunction?.includeFiles !== 'public/**') {
  findings.push('vercel.json: API functions must include public/** for shared static-page routes.');
}

const htmlCacheRule = (vercelConfig.headers || []).find(({ source }) => source === '/(.*)\\.html');
if (!htmlCacheRule?.headers?.some(({ key, value }) =>
  key.toLowerCase() === 'cache-control' && value === 'public, max-age=0, must-revalidate')) {
  findings.push('vercel.json: HTML pages must use revalidation cache headers.');
}

if (findings.length) {
  console.error('Parity audit failed:');
  findings.forEach((finding) => console.error(`- ${finding}`));
  process.exit(1);
}

console.log('Parity audit passed: Vercel serves public/, preview routes are mapped, HTML revalidates, and public asset references are valid.');
