// Run from the repository root. The saved sample is a validated, append-only series.
import { readFile, writeFile, rename, appendFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { collect } from './collect.mjs';

const file = 'dist/sample.js';
const header = 'window.historyData=';
const dateOf = t => new Date(t).toISOString().slice(0, 10);
const next = date => dateOf(Date.parse(date) + 86400000);
const count = n => Number.isSafeInteger(n) && n >= 0;
export function loadSample(content) {
  assert(content.startsWith(header) && content.trim().endsWith(';'), 'Unexpected snapshot format');
  const data = JSON.parse(content.trim().slice(header.length, -1));
  assert(data.days.length && data.projects.length === 208);
  assert.equal(new Set(data.projects.map(p => p.name)).size, data.projects.length);
  assert(data.days.every((day, i) => dateOf(day) === day && (!i || next(data.days[i-1]) === day)));
  for (const row of data.projects) {
    assert(row.js || row.py);
    for (const [key, pkg] of [['n',row.js], ['p',row.py]]) {
      if (!pkg) continue;
      assert(row[key].length === data.days.length && row[key].every(count), row.name + ': invalid history');
    }
  }
  return data;
}

export function extend(data, {npm, py}, end) {
  const out = structuredClone(data);
  const start = next(out.days.at(-1));
  for (let day = start; day <= end; day = next(day)) {
    const missing = [];
    let npmTotal = 0, pyTotal = 0;
    for (const row of out.projects) {
      if (row.js && !count(npm[row.js]?.[day])) missing.push('npm/' + row.js);
      if (row.py && !count(py[row.py]?.[day])) missing.push('PyPI/' + row.py);
      if (row.js) npmTotal += npm[row.js]?.[day] ?? 0;
      if (row.py) pyTotal += py[row.py]?.[day] ?? 0;
    }
    if (missing.length) {
      // Never skip an incomplete date or interpret a missing response as zero.
      console.warn(`${day} incomplete: ${missing.slice(0,12).join(', ')}`);
      return {out, pending:day, missing};
    }
    assert(npmTotal > 0 && pyTotal > 0, 'Empty source totals for ' + day);
    out.days.push(day);
    for (const row of out.projects) {
      if (row.js) row.n.push(npm[row.js][day]);
      if (row.py) row.p.push(py[row.py][day]);
    }
  }
  return {out};
}

async function npmCutoff() {
  let error;
  for (let attempt=0; attempt<4; ++attempt) {
    if(attempt) await sleep(4000 * attempt);
    try {
      const response = await fetch('https://api.npmjs.org/downloads/point/last-day',
        {signal:AbortSignal.timeout(25000), redirect:'error'});
      assert(response.ok, 'npm cutoff HTTP '+response.status);
      const {end,downloads} = await response.json();
      assert(dateOf(end) === end && end < dateOf(Date.now()) && downloads > 0, 'Invalid npm cutoff');
      return end;
    } catch(e) { error=e; }
  }
  throw error;
}
async function main() {
  const sample = loadSample(await readFile(file, 'utf8'));
  const last = sample.days.at(-1);
  const end = await npmCutoff();
  console.log(`Stored through ${last}. npm through ${end}.`);
  assert(end >= last, 'npm returned a date older than the saved series.');
  const start = next(last);
  let through = last, pending;
  if (end > last) {
    const measurements = await collect({projects:sample.projects, start, end, delayMs:3100});
    const result = extend(sample, measurements, end);
    pending = result.pending;
    through = result.out.days.at(-1);
    if (through !== last) {
      const encoded = header + JSON.stringify(result.out) + ';\n';
      loadSample(encoded);
      await writeFile(file + '.tmp', encoded);
      await rename(file + '.tmp', file);
    }
  } else {
    // Exercise both sources even if the upstream date has not advanced.
    const probe = sample.projects.find(p=>p.name==='Supabase');
    const rows = await collect({projects:[probe], start:last, end:last});
    assert(rows.npm[probe.js]?.[last]>0 && rows.py[probe.py]?.[last]>0, 'Source check failed');
    console.log(`Both sources returned records for ${last}. No new npm date yet.`);
  }
  const stamp = {through, checkedAt:new Date().toISOString(), npmThrough:end};
  if(pending) stamp.waitingFor=pending;
  const lag = Math.floor((Date.now()-Date.parse(through))/86400000);
  if(process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY,
      `## 数据校验\n\n上次截止日为 ${last}，本次截止日为 **${through}**（UTC）。npm 已发布至 ${end}。${pending?'两端尚未集齐 '+pending+' 的数据。':''}\n`);
  }
  if (through===last && lag>3) throw new Error('No complete update for over three days. Inspect the upstream dates and missing packages.');
  if (pending && through===last && pending < end) throw new Error('An earlier package date is incomplete. Retaining the previous release.');
  await writeFile('dist/status.json', JSON.stringify(stamp)+'\n');
  console.log('Checked',stamp);
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await main();
