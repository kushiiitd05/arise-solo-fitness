/** Browser-visible chapter navigation only. No API payload decoding or login bypass. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { accessProblem, buildCatalog, launchOptions, nextPagerTarget } from './source_lib.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARISE_PLAYWRIGHT_MODULE || '@playwright/test');
const flags = Object.fromEntries(process.argv.slice(3).map((arg, i, all) => arg.startsWith('--') ? [arg.slice(2), all[i + 1]] : null).filter(Boolean));
const operation = process.argv[2];
const config = JSON.parse(await fs.readFile(flags.config, 'utf8'));
const root = path.resolve(config.data_root);
const log = (event, details = {}) => process.stderr.write(JSON.stringify({ time: new Date().toISOString(), event, ...details }) + '\n');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function atomic(file, value) { await fs.mkdir(path.dirname(file), { recursive: true }); const temp = file + `.part-${process.pid}`; await fs.writeFile(temp, JSON.stringify(value, null, 2)); await fs.rename(temp, file); }
function sourceUrl(value) { const url = new URL(value); if (url.protocol !== 'https:' || url.hostname !== 'comix.to' || url.username || url.password || !url.pathname.startsWith('/title/')) throw new Error('Unexpected chapter origin/path'); return url.href; }
function imageUrl(value) { const url = new URL(value); const allowed = config.image_hosts || ['kkplayer.wtf', 'comix.to']; if (url.protocol !== 'https:' || !allowed.some(host => url.hostname === host || url.hostname.endsWith('.' + host)) || url.username || url.password) throw new Error('Unapproved image origin'); return url.href; }
async function usedBytes(dir) { let total = 0; for (const item of await fs.readdir(dir, { withFileTypes: true })) { const file = path.join(dir, item.name); if (item.isSymbolicLink()) continue; if (item.isDirectory()) total += await usedBytes(file); else total += (await fs.stat(file)).size; } return total; }
async function storageCheck(extra = 0) { const stat = await fs.statfs(root); if (stat.bavail * stat.bsize < config.min_free_bytes + extra) throw new Error('STORAGE_PAUSED: free-space reserve reached'); if (await usedBytes(root) + extra > config.max_data_bytes) throw new Error('STORAGE_PAUSED: corpus byte budget reached'); }
async function digest(file) { return crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex'); }
async function download(url, file, referer) {
  const maximum = config.max_image_bytes || 12 * 1024 * 1024;
  await storageCheck(maximum);
  let response;
  for (let redirects = 0; redirects <= 3; redirects++) {
    imageUrl(url);
    response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(45000), headers: { Referer: referer, 'User-Agent': 'Mozilla/5.0' } });
    if (response.status >= 300 && response.status < 400) { const location = response.headers.get('location'); await response.body?.cancel(); if (!location) throw new Error('Missing image redirect location'); url = new URL(location, url).href; continue; }
    break;
  }
  if (!response?.ok) throw new Error(`Image HTTP ${response?.status}`);
  const contentType = response.headers.get('content-type') || '';
  if (!/^image\/(webp|png|jpeg|avif)/i.test(contentType)) { await response.body?.cancel(); throw new Error('Response is not an approved image type'); }
  if (Number(response.headers.get('content-length')) > maximum) { await response.body?.cancel(); throw new Error('Image exceeds byte limit'); }
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = file + `.part-${process.pid}`;
  const handle = await fs.open(temporary, 'w'); let bytes = 0; const hash = crypto.createHash('sha256');
  try {
    for await (const chunk of response.body) { bytes += chunk.length; if (bytes > maximum) throw new Error('Image stream exceeds byte limit'); hash.update(chunk); await handle.write(chunk); }
    if (!bytes) throw new Error('Empty image');
    await handle.sync(); await handle.close(); await fs.rename(temporary, file);
  } catch (error) { await handle.close().catch(() => {}); await fs.unlink(temporary).catch(() => {}); throw error; }
  return { bytes, sha256: hash.digest('hex'), content_type: contentType };
}
async function pageReady(page) { if (/Just a moment|Verify you are human|Access denied/i.test(await page.title())) throw new Error('Source challenge; manual access required'); }
async function readEntry() { const entry = JSON.parse(await fs.readFile(flags.entry, 'utf8')); if (entry.ambiguous) throw new Error('Edition has ambiguous duplicate releases; review required'); sourceUrl(entry.url); return entry; }
async function stageChapter(entry, open) {
  const directory = path.join(root, 'chapters', entry.key); const manifestPath = path.join(directory, 'source.json');
  let old = {}; try { old = JSON.parse(await fs.readFile(manifestPath, 'utf8')); } catch {}
  const reader = await open();
  const total = reader.total; if (!Number.isInteger(total) || total < 1 || total > (config.max_pages_per_chapter || 500) || new Set(reader.numbers).size !== total) throw new Error('Reader page count is missing, non-contiguous or exceeds limit');
  const wanted = Number(flags['max-pages'] || 0) ? Math.min(total, Number(flags['max-pages'])) : total;
  const pages = [];
  const manifest = { schema: 1, chapter: entry, total_pages: total, requested_pages: wanted, complete: false, pages, permission: config.permission, inventoried_at: new Date().toISOString() };
  for (let number = 1; number <= wanted; number++) {
    const image = await reader.imageFor(number); imageUrl(image.url);
    const relative = `chapters/${entry.key}/pages/${String(number).padStart(4, '0')}.img`; const destination = path.join(root, relative);
    const previous = (old.pages || []).find(p => p.number === number && p.path === relative && p.url === image.url);
    let record;
    if (previous && await digest(destination).catch(() => '') === previous.sha256) record = previous;
    else record = { ...image, path: relative, ...await download(image.url, destination, entry.url) };
    pages.push(record); await atomic(manifestPath, manifest); log('page_staged', { chapter: entry.number, page: number, total, bytes: record.bytes });
    await sleep(config.source_delay_ms || 500);
  }
  manifest.complete = wanted === total; await atomic(manifestPath, manifest);
  console.log(JSON.stringify({ ok: true, manifest: manifestPath, pages: pages.length, total, complete: manifest.complete }));
}
function failure(message, retryAfter = null) {
  const code = ['SOURCE_CHALLENGE', 'SOURCE_ACCESS_REQUIRED', 'SOURCE_RATE_LIMITED', 'STORAGE_PAUSED'].find(item => message.includes(item)) || 'SOURCE_ERROR';
  log('source_error', { code, message }); console.log(JSON.stringify({ ok: false, code, message, retry_after_seconds: retryAfter })); process.exitCode = 1;
}
if (operation === 'finalize') {
  try {
    const progress = JSON.parse(await fs.readFile(path.join(root, 'catalog-progress.json'), 'utf8'));
    const result = buildCatalog(progress.releases, progress.expected, config);
    await atomic(path.join(root, 'catalog.json'), result);
    console.log(JSON.stringify({ ok: true, chapters: result.chapters.length, available_end: result.available_end, unlisted_releases: result.unlisted_releases, missing_requested: result.missing_requested }));
    process.exit(0);
  } catch (error) { console.log(JSON.stringify({ ok: false, code: 'SOURCE_ERROR', message: error.message })); process.exit(1); }
}
const options = launchOptions(config, operation);
let browser = null;
const context = config.browser_profile ? await chromium.launchPersistentContext(config.browser_profile, options) : await (browser = await chromium.launch(options)).newContext();
let accessBlock = null;
let retryAfterSeconds = null;
try {
  await fs.mkdir(root, { recursive: true });
  const page = context.pages()[0] || await context.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  const checkAccess = async () => { if (await page.locator('.wafcap__frame').count()) throw new Error('SOURCE_CHALLENGE: the source requires human verification; automated download stops here'); if (accessBlock) throw new Error(accessBlock); if (operation !== 'login' && await page.locator('.auth__backdrop').isVisible().catch(() => false)) throw new Error('SOURCE_ACCESS_REQUIRED: sign in through the normal browser session'); }; 
  page.on('response', response => {
    const problem = accessProblem(response.url(), response.status());
    if (!problem) return;
    const retryHeader = response.headers()['retry-after'];
    retryAfterSeconds = retryHeader ? (/^\d+$/.test(retryHeader) ? Number(retryHeader) : Math.max(0, Math.ceil((Date.parse(retryHeader) - Date.now()) / 1000))) : 60;
    if (!Number.isFinite(retryAfterSeconds)) retryAfterSeconds = 60;
    accessBlock = problem;
    log('source_http_error', { status: response.status(), page: new URL(response.url()).searchParams.get('page'), retry_after: retryHeader || null });
  });
  if (operation !== 'login') await page.route('**/*', route => ['image', 'media', 'font'].includes(route.request().resourceType()) ? route.abort() : route.continue());
  if (operation === 'login') {
    if (!config.browser_profile) throw new Error('Configure a dedicated private browser_profile for sign-in');
    await page.goto(sourceUrl(config.series_url), { waitUntil: 'domcontentloaded', timeout: 30000 });
    log('normal_sign_in_window_open', { instruction: 'Sign in manually in this dedicated browser window, then close it. Credentials are not inspected or logged.' });
    // Closing the last window does not quit the app on macOS, so treat it as finished too.
    await new Promise(resolve => {
      const watch = opened => opened.on('close', () => { if (!context.pages().length) resolve(); });
      context.pages().forEach(watch); context.on('page', watch); context.on('close', resolve);
    });
    await atomic(path.join(root, 'source-access-updated.json'), { updated_at: new Date().toISOString(), basis: 'Normal browser session closed by user; authentication still checked on next request' });
  } else if (operation === 'catalog') {
    const response = await page.goto(sourceUrl(config.series_url), { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (!response?.ok()) throw new Error(`Series HTTP ${response?.status()}`);
    await pageReady(page); await checkAccess();
    const allGroups = page.getByRole('button', { name: 'All groups', exact: true });
    if (await allGroups.count()) {
      await allGroups.evaluate(button => button.click()); await checkAccess();
      await page.getByRole('menuitemradio', { name: config.edition_name, exact: true }).evaluate(button => button.click()); await checkAccess();
    }
    await page.waitForFunction(group => { const rows = [...document.querySelectorAll('.mchap-row')]; return rows.length && rows.every(row => row.querySelector('.mchap-row__group')?.getAttribute('href') === `/groups/${group}`); }, config.edition_group, { timeout: 20000 });
    const variants = new Map(); let expected = null; let lastFingerprint = ''; let exhausted = false;
    let progress = null;
    try { await fs.access(path.join(root, 'catalog.json')); } catch { try { progress = JSON.parse(await fs.readFile(path.join(root, 'catalog-progress.json'), 'utf8')); } catch {} }
    if (progress?.releases?.every(row => row.edition_group === config.edition_group)) {
      for (const row of progress.releases) variants.set(row.release_id, row);
      const jump = page.locator('.mchap-foot .npager__num').filter({ hasText: new RegExp(`^${progress.page + 1}$`) });
      if (await jump.count()) {
        const previous = await page.locator('.mchap-row__primary').evaluateAll(items => items.map(a => a.href).join('|'));
        await jump.evaluate(button => button.click());
        await page.waitForFunction(previous => [...document.querySelectorAll('.mchap-row__primary')].map(a => a.href).join('|') !== previous, previous, { timeout: 20000 });
      }
    }
    for (let index = 0; index < 100; index++) {
      await checkAccess();
      const snapshot = await page.evaluate(() => ({ hint: document.querySelector('.mchap-foot__hint')?.textContent || '', rows: [...document.querySelectorAll('.mchap-row')].map(row => ({ url: row.querySelector('.mchap-row__primary')?.href, label: row.querySelector('.mchap-row__primary')?.textContent.trim(), group_url: row.querySelector('.mchap-row__group')?.getAttribute('href'), group: row.querySelector('.mchap-row__group')?.textContent.trim() })) }));
      const fingerprint = snapshot.rows.map(row => row.url).join('|');
      if (fingerprint === lastFingerprint) throw new Error('Chapter pagination made no progress');
      lastFingerprint = fingerprint;
      const total = snapshot.hint.match(/of\s+([\d,]+)\s+items/i); if (total) expected = Number(total[1].replaceAll(',', ''));
      for (const row of snapshot.rows) {
        sourceUrl(row.url); const match = new URL(row.url).pathname.match(/\/(\d+)-chapter-(\d+(?:\.\d+)?)$/);
        if (!match || row.group_url !== `/groups/${config.edition_group}`) throw new Error('Unexpected edition or chapter slug');
        variants.set(match[1], { number: match[2], release_id: match[1], url: row.url, edition_group: config.edition_group, edition_name: row.group });
      }
      await atomic(path.join(root, 'catalog-progress.json'), { releases: [...variants.values()], expected, page: Number(await page.locator('.mchap-foot [aria-current=page]').textContent()), complete: false });
      log('catalog_page', { releases: variants.size, expected });
      const arrow = page.locator('.mchap-foot').getByRole('button', { name: 'Next page', exact: true });
      const target = nextPagerTarget({
        current: Number(await page.locator('.mchap-foot [aria-current=page]').textContent()),
        numbers: (await page.locator('.mchap-foot .npager__num').allTextContents()).map(Number),
        hasNext: await arrow.count() > 0 && !await arrow.isDisabled(),
      });
      if (!target) { exhausted = true; break; }
      const next = target.kind === 'number' ? page.locator('.mchap-foot .npager__num').filter({ hasText: new RegExp(`^${target.value}$`) }) : arrow;
      await sleep(config.source_delay_ms || 500); await checkAccess(); await next.evaluate(button => button.click());
      await page.waitForFunction(previous => [...document.querySelectorAll('.mchap-row__primary')].map(a => a.href).join('|') !== previous, fingerprint, { timeout: 20000 });
    }
    if (!exhausted) throw new Error(`Catalogue incomplete: ${variants.size}/${expected}`);
    const result = buildCatalog([...variants.values()], expected, config);
    await atomic(path.join(root, 'catalog.json'), result);
    console.log(JSON.stringify({ ok: true, chapters: result.chapters.length, available_end: result.available_end, missing_requested: result.missing_requested }));
  } else if (operation === 'chapter') {
    const entry = await readEntry();
    await stageChapter(entry, async () => {
      const response = await page.goto(sourceUrl(entry.url), { waitUntil: 'domcontentloaded', timeout: 30000 });
      if (!response?.ok()) throw new Error(`Chapter HTTP ${response?.status()}`); await pageReady(page); await checkAccess();
      await page.locator('button[aria-label="Go to page 1"]').waitFor({ timeout: 20000 });
      const numbers = await page.locator('button[aria-label^="Go to page "]').evaluateAll(items => items.map(item => Number(item.getAttribute('aria-label').match(/\d+/)[0])));
      const discovered = new Map();
      const collect = async () => { for (const image of await page.locator('img[alt^="Page "]').evaluateAll(items => items.map(item => ({ number: Number(item.alt.match(/^Page\s+(\d+)/)?.[1]), url: item.currentSrc || item.src, width_hint: item.width, height_hint: item.height })))) if (image.number && image.url) discovered.set(image.number, image); };
      await collect();
      return { numbers, total: Math.max(...numbers), imageFor: async number => {
        await checkAccess();
        if (!discovered.has(number)) {
          await page.locator(`button[aria-label="Go to page ${number}"]`).evaluate(button => button.click());
          await page.waitForFunction(n => [...document.querySelectorAll('img')].some(im => im.alt === `Page ${n}` && (im.currentSrc || im.src)), number, { timeout: 12000 }); await collect();
        }
        return discovered.get(number);
      } };
    });
  } else throw new Error('Use catalog or chapter');
} catch (error) {
  const message = (accessBlock || error.message).replace(/\u001b\[[0-9;]*m/g, '').slice(0, 800);
  failure(message, retryAfterSeconds);
}
finally { await context.close().catch(() => {}); if (browser) await browser.close(); }
