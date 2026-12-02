import test from 'node:test';
import assert from 'node:assert/strict';
import { accessProblem, buildCatalog, launchOptions, nextPagerTarget } from './source_lib.mjs';

test('prefers the following page number', () => {
  assert.deepEqual(nextPagerTarget({ current: 2, numbers: [1, 2, 3, 4], hasNext: true }), { kind: 'number', value: 3 });
});

test('keeps paging when the next arrow disappears near the last page', () => {
  assert.deepEqual(nextPagerTarget({ current: 8, numbers: [4, 5, 6, 7, 8, 9, 10, 11], hasNext: false }), { kind: 'number', value: 9 });
});

test('uses the next arrow when the following number is not rendered', () => {
  assert.deepEqual(nextPagerTarget({ current: 8, numbers: [1, 8], hasNext: true }), { kind: 'next' });
});

test('stops on the last page', () => {
  assert.equal(nextPagerTarget({ current: 11, numbers: [7, 8, 9, 10, 11], hasNext: false }), null);
});

test('rejects an unreadable current page instead of claiming the end', () => {
  assert.throws(() => nextPagerTarget({ current: NaN, numbers: [1, 2], hasNext: true }), /current page/i);
});

test('configured executable wins over a channel and login stays headed', () => {
  const config = { browser_channel: 'chrome', browser_executable: '/Applications/Brave' };
  assert.deepEqual(launchOptions(config, 'login'), { headless: false, executablePath: '/Applications/Brave' });
});

test('headless is the default and can be turned off', () => {
  assert.deepEqual(launchOptions({ browser_channel: 'chrome' }, 'catalog'), { headless: true, channel: 'chrome' });
  assert.deepEqual(launchOptions({ browser_headless: false }, 'chapter'), { headless: false });
});

const rows = numbers => numbers.map(n => ({ number: String(n), release_id: 'r' + n, url: 'https://comix.to/title/x/' + n + '-chapter-' + n, edition_group: '1', edition_name: 'E' }));
const cfg = { series_url: 's', edition_group: '1', edition_name: 'E', max_chapter: 6, anchor_release: 'r1', max_unlisted_releases: 1 };

test('a complete listing is marked complete and reports unavailable requested chapters', () => {
  const result = buildCatalog(rows([3, 1, 2]), 3, cfg);
  assert.equal(result.catalogue_complete, true);
  assert.deepEqual(result.chapters.map(c => c.number), ['1', '2', '3']);
  assert.deepEqual(result.missing_requested, ['4', '5', '6']);
});

test('an unfetched release is accepted only when the chapter range is contiguous, and is recorded', () => {
  const result = buildCatalog(rows([3, 2, 1]), 4, cfg);
  assert.equal(result.catalogue_complete, false);
  assert.equal(result.requested_range_verified, true);
  assert.equal(result.unlisted_releases, 1);
});

test('gaps, a missing anchor or too many unfetched releases are refused', () => {
  assert.throws(() => buildCatalog(rows([3, 1]), 3, cfg), /incomplete/i);
  assert.throws(() => buildCatalog(rows([3, 2]), 3, cfg), /incomplete/i);
  assert.throws(() => buildCatalog(rows([3, 2, 1]), 6, cfg), /incomplete/i);
  assert.throws(() => buildCatalog(rows([3, 2, 1]), 4, { ...cfg, max_unlisted_releases: 0 }), /incomplete/i);
  assert.throws(() => buildCatalog(rows([3, 2, 1]), null, cfg), /incomplete/i);
});

test('listing and reader API refusals are access gates, other hosts and successes are not', () => {
  const at = path => 'https://comix.to' + path;
  assert.match(accessProblem(at('/api/v1/manga/abc/chapters?page=11'), 403), /^SOURCE_ACCESS_REQUIRED: chapter listing HTTP 403/);
  assert.match(accessProblem(at('/api/v1/chapters/6673471'), 401), /^SOURCE_ACCESS_REQUIRED: chapter reader HTTP 401/);
  assert.match(accessProblem(at('/api/v1/chapters/6673471'), 429), /^SOURCE_RATE_LIMITED/);
  assert.match(accessProblem(at('/api/v1/chapters/6673471'), 503), /^SOURCE_TRANSIENT_ERROR/);
  assert.equal(accessProblem(at('/api/v1/chapters/6673471'), 200), null);
  assert.equal(accessProblem(at('/api/v1/comments'), 403), null);
  assert.equal(accessProblem('https://ads.example/api/v1/chapters/1', 403), null);
});
