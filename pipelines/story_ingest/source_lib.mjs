/** Pure browser-source decisions, kept separate so they can be tested without a browser. */

/** Decide how to reach the following chapter-list page. Returns null only on the real last page. */
export function nextPagerTarget({ current, numbers, hasNext }) {
  if (!Number.isInteger(current) || current < 1) throw new Error('Unreadable current page in chapter pagination');
  // The reader hides its "Next page" arrow once the number window reaches the end,
  // so the numbered buttons are the primary signal.
  if (numbers.includes(current + 1)) return { kind: 'number', value: current + 1 };
  return hasNext ? { kind: 'next' } : null;
}

export function launchOptions(config, operation) {
  const headless = operation !== 'login' && config.browser_headless !== false;
  if (config.browser_executable) return { headless, executablePath: config.browser_executable };
  return { headless, ...(config.browser_channel ? { channel: config.browser_channel } : {}) };
}

/**
 * Turn discovered releases into a catalogue. A short listing is accepted only when the operator
 * allowed that many unfetched releases and chapters 1..newest are all present with the anchor.
 */
export function buildCatalog(releases, expected, config) {
  const groups = new Map();
  for (const row of releases) groups.set(row.number, [...(groups.get(row.number) || []), row]);
  const chapters = [...groups.entries()]
    .filter(([number]) => Number(number) <= config.max_chapter)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([number, variants]) => {
      const preferred = variants.find(row => row.release_id === config.anchor_release);
      return { key: `group-${config.edition_group}-ch-${number}`, number, ...(preferred || variants[0]), ambiguous: variants.length > 1 && !preferred, variants };
    });
  const available = new Set(chapters.map(row => row.number));
  const end = chapters.length ? Math.max(...chapters.map(row => Number(row.number))) : 0;
  const unlisted = expected === null ? NaN : expected - releases.length;
  const complete = unlisted === 0;
  const contiguous = end >= 1 && Array.from({ length: Math.floor(end) }, (_, i) => String(i + 1)).every(number => available.has(number));
  const anchored = releases.some(row => row.release_id === config.anchor_release);
  const accepted = unlisted > 0 && unlisted <= (config.max_unlisted_releases || 0) && contiguous && anchored;
  if (!complete && !accepted) throw new Error(`Catalogue incomplete: ${releases.length}/${expected}`);
  return {
    schema: 1, discovered_at: new Date().toISOString(), series_url: config.series_url,
    edition_group: config.edition_group, edition_name: config.edition_name,
    expected_release_count: expected, catalogue_complete: complete, requested_range_verified: contiguous,
    unlisted_releases: unlisted, requested_end: config.max_chapter, available_end: end,
    missing_requested: Array.from({ length: config.max_chapter }, (_, i) => String(i + 1)).filter(number => !available.has(number)),
    chapters, permission: config.permission,
  };
}

/** Classify a failed source API response. Null means it does not affect source access. */
export function accessProblem(value, status) {
  const url = new URL(value);
  if (url.hostname !== 'comix.to' || status < 400) return null;
  const kind = /^\/api\/v1\/manga\/.+\/chapters$/.test(url.pathname) ? 'listing' : /^\/api\/v1\/chapters\/\d+$/.test(url.pathname) ? 'reader' : null;
  if (!kind) return null;
  if (status === 429) return 'SOURCE_RATE_LIMITED: respect site retry policy before resuming';
  return `${[401, 403].includes(status) ? 'SOURCE_ACCESS_REQUIRED' : 'SOURCE_TRANSIENT_ERROR'}: chapter ${kind} HTTP ${status}`;
}
