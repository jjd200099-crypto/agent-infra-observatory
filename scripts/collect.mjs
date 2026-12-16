// Node 22. Public daily downloads, in UTC. The caller selects a published cutoff.
// No local state is modified. Each requested package gets an object, possibly empty.
import { setTimeout as sleep } from 'node:timers/promises';

const DAY = 86_400_000;
const NPM = 'https://api.npmjs.org/downloads/range/';
const CLICKPY = 'https://sql-clickhouse.clickhouse.com/';
const iso = t => new Date(t).toISOString().slice(0, 10);
function validDate(day) {
  return typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day)
    && Number.isFinite(Date.parse(day)) && iso(Date.parse(day)) === day;
}

function groupBySize(names, maxItems, maxChars) {
  const groups = [];
  let group = [], chars = 0;
  for (const name of names) {
    if (group.length >= maxItems || chars + name.length + 1 > maxChars) {
      groups.push(group);
      group = [];
      chars = 0;
    }
    group.push(name);
    chars += name.length + 1;
  }
  if (group.length) groups.push(group);
  return groups;
}

// npm does not accept @scope/name in a bulk query.
// https://github.com/npm/registry/blob/main/docs/download-counts.md
function npmGroups(names) {
  const plain = names.filter(p => !p.startsWith('@'));
  const scoped = names.filter(p => p.startsWith('@'));
  return [...groupBySize(plain, 55, 1500), ...scoped.map(p => [p])];
}

function pyUrl(group, start, end) {
  // Inputs have been checked against strict package and calendar date grammars.
  const sql = 'SELECT project,date,sum(count) FROM pypi.pypi_downloads_per_day '
    + `WHERE date BETWEEN '${start}' AND '${end}' AND project IN (`
    + group.map(name => `'${name}'`).join(',')
    + ') GROUP BY project,date ORDER BY project,date FORMAT TSV';
  return CLICKPY + '?user=demo&query=' + encodeURIComponent(sql);
}

function retryAfterMs(value) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const resume = Date.parse(value);
  return Number.isFinite(resume) ? Math.max(0, resume - Date.now()) : 0;
}

function requester(fetchImpl, delayMs) {
  let earliest = 0;
  return async function request(url, format, label) {
    for (let attempt = 0; ; attempt++) {
      const wait = earliest - Date.now();
      if (wait > 0) await sleep(wait);
      earliest = Date.now() + delayMs;
      let status, cause, instructed = 0;
      try {
        // Covers response-body reads as well as the initial connection.
        const response = await fetchImpl(url, {
          signal: AbortSignal.timeout(30_000),
          headers: { Accept: format === 'json' ? 'application/json' : 'text/plain' },
          redirect: 'error',
        });
        if (response.ok) return await response[format]();
        status = response.status;
        instructed = retryAfterMs(response.headers?.get?.('retry-after'));
        cause = new Error('HTTP ' + status);
        if (response.body?.cancel) await response.body.cancel().catch(() => {});
      } catch (error) {
        cause = error;
      }
      const retry = status == null || [408, 425, 429].includes(status) || status >= 500;
      const reason = label + ': ' + (cause?.message || String(cause));
      // Fail closed if the service asks us to wait longer than this job allows.
      if (!retry || attempt >= 4 || instructed > 300_000) {
        throw new Error(reason, { cause });
      }
      const backoff = delayMs === 0 ? 0 : (status === 429 ? 15_000 : 2_000) * (2 ** attempt);
      const cooldown = Math.max(instructed, backoff, delayMs);
      if (delayMs > 0) console.warn(`${reason}, retry ${attempt + 1}/4 in ${cooldown} ms`);
      earliest = Date.now() + cooldown;
    }
  };
}

function addDay(days, day, count, start, end, label) {
  if (!validDate(day) || day < start || day > end || Object.hasOwn(days, day)) {
    throw new Error(`${label}: invalid or repeated date ${day}`);
  }
  if (count === null) return; // A missing report never becomes a measured zero.
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error(`${label}: invalid count for ${day}`);
  }
  days[day] = count;
}

function readPy(tsv, py, group, start, end) {
  const expected = new Set(group);
  for (const line of tsv.split(/\r?\n/)) {
    if (!line) continue;
    const fields = line.split('\t');
    const [name, day, raw] = fields;
    if (fields.length !== 3 || !expected.has(name) || !/^\d+$/.test(raw)) {
      throw new Error('ClickPy: malformed or unexpected row');
    }
    addDay(py[name], day, Number(raw), start, end, 'ClickPy ' + name);
  }
}

function readNpm(body, npm, group, start, end) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('npm: malformed response');
  }
  if (group.length > 1 && Object.keys(body).some(name => !group.includes(name))) {
    throw new Error('npm: unexpected package in batch');
  }
  for (const name of group) {
    const row = group.length === 1 ? body : Object.hasOwn(body, name) ? body[name] : null;
    if (row == null) continue; // No record for this package in a bulk response.
    if (row.package !== name || !Array.isArray(row.downloads)) {
      throw new Error('npm: missing or mismatched package ' + name);
    }
    for (const item of row.downloads) {
      addDay(npm[name], item?.day, item?.downloads, start, end, 'npm ' + name);
    }
  }
}

/**
 * Collect inclusive daily download counts. HTTP or structural failures reject;
 * absent package days remain absent so the caller can find a shared cutoff.
 */
export async function collect({ projects, start, end, fetchImpl = fetch, delayMs = 2200 }) {
  if (!validDate(start) || !validDate(end) || end < start) throw new Error('Invalid date range');
  if (!Array.isArray(projects) || typeof fetchImpl !== 'function'
      || !Number.isFinite(delayMs) || delayMs < 0 || delayMs > 300_000) {
    throw new TypeError('Invalid collection options');
  }
  const jsNames = new Set(), pyNames = new Map();
  for (const { js, py } of projects) {
    if (js != null && js !== '') {
      if (typeof js !== 'string' || js.length > 214
          || !/^(?:@[a-zA-Z0-9~-][a-zA-Z0-9_.~-]*\/)?[a-zA-Z0-9~-][a-zA-Z0-9_.~-]*$/.test(js)) {
        throw new Error('Invalid npm package name');
      }
      jsNames.add(js);
    }
    if (py != null && py !== '') {
      if (typeof py !== 'string' || py.length > 214 || !/^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/.test(py)) {
        throw new Error('Invalid PyPI package name');
      }
      pyNames.set(py, py.toLowerCase().replace(/[._-]+/g, '-'));
    }
  }
  const canonical = [...new Set(pyNames.values())];
  const npm = Object.fromEntries([...jsNames].map(n => [n, {}]));
  const py = Object.fromEntries(canonical.map(n => [n, {}]));
  const groups = npmGroups([...jsNames]);
  const request = requester(fetchImpl, delayMs);
  const last = Date.parse(end);
  for (let from = Date.parse(start); from <= last; from += 365 * DAY) {
    const to = Math.min(from + 364 * DAY, last);
    const a = iso(from), b = iso(to);
    // Keep public ClickPy results safely below its 10,000-row response limit.
    const pyLimit = Math.min(50, Math.floor(9000 / (1 + (to - from) / DAY)));
    for (const group of groupBySize(canonical, pyLimit, 1200)) {
      const body = await request(pyUrl(group, a, b), 'text', 'ClickPy ' + group[0]);
      readPy(body, py, group, a, b);
    }
    for (const group of groups) {
      const url = NPM + a + ':' + b + '/' + group.join(',');
      const body = await request(url, 'json', 'npm ' + group[0]);
      readNpm(body, npm, group, a, b);
    }
  }
  return {
    npm,
    py: Object.fromEntries([...pyNames].map(([name, key]) => [name, py[key]])),
  };
}
