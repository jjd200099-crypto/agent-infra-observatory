import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({});
ctx.window = ctx;
for (const file of ['issue', 'sample', 'data', 'past', 'timeline']) {
  const path = new URL('../dist/' + file + '.js', import.meta.url);
  vm.runInContext(readFileSync(path, 'utf8'), ctx, {filename: path.pathname});
}
const {rolling, joinArchive, compareValues, groupShares} = ctx;
const end = '2026-12-14';
const registries = ['npm', 'pypi', 'total'];
const reports = registries.map(r => rolling(end, r));
const archives = registries.map(r => joinArchive(r));
const downloads = v => Math.round(v * 1e4);
const period = (archive, name, group = 'projects') => {
  const last = archive.days.indexOf(end);
  return compareValues(archive[group].get(name), last - 27, last);
};

test('registry rankings use only covered projects and categories', () => {
  const [npm, py, total] = reports;
  assert.deepEqual(reports.map(r => [r.count, r.cats.length, r.orgs.length, downloads(r.v), downloads(r.prev)]), [
    [169, 25, 10, 2218709257, 2013811560],
    [147, 27, 9, 1441712744, 1331786513],
    [198, 27, 10, 3660422001, 3345598073]
  ]);
  assert.deepEqual(reports.map(r => r.top[0].name), ['Supabase', 'Hugging Face', 'Hugging Face']);
  assert.deepEqual(reports.map(r => r.cats[0].name), ['Agent 后端与部署', '开源推理引擎与模型库', 'Agent 框架']);
  assert.deepEqual(reports.map(r => r.orgs[0].name), ['Vercel', 'Hugging Face', 'Vercel']);
  assert.ok(!npm.cats.some(c => c.id === 22 || c.id === 26));
  assert.ok(!py.orgs.some(o => o.name === 'Vercel'));
  for (const key of ['v', 'prev', 'd']) {
    assert.equal(downloads(total[key]), downloads(npm[key]) + downloads(py[key]));
  }
});

test('search projects reconcile both registries and the rolling board', () => {
  for (const [name, net] of [
    ['Algolia', [-198617, -386908, -585525]],
    ['Exa', [882367, -519828, 362539]],
    ['Tavily', [218636, -372203, -153567]]
  ]) {
    const rows = archives.map(a => period(a, name));
    assert.deepEqual(rows.map(r => r.net), net);
    assert.deepEqual(reports.map(r => downloads(r.all.find(p => p.name === name).d)), net);
    assert.equal(rows[2].total, rows[0].total + rows[1].total);
    for (const row of rows) assert.equal(row.cumulative.at(-1), row.net);
  }
});

test('LangChain company includes LangMem only where it is tracked', () => {
  assert.deepEqual(archives.map(a => period(a, 'LangChain').total), [16717722, 155749298, 172467020]);
  const orgs = archives.map(a => period(a, 'LangChain', 'orgs'));
  assert.deepEqual(orgs.map(o => o.total), [16717722, 156617397, 173335119]);
  assert.deepEqual(orgs.map(o => o.net), [105224, 9822265, 9927489]);
  assert.deepEqual(reports.map(r => downloads(r.orgs.find(o => o.name === 'LangChain').v)), orgs.map(o => o.total));
});

test('untracked sources yield nulls and cannot participate in shares', () => {
  const [npm, py] = archives;
  for (const row of [period(npm, 'LangMem'), period(py, 'Vercel AI SDK'), period(py, 'Vercel', 'orgs')]) {
    assert.equal(row.item.untracked, true);
    assert.ok(row.current.every(x => x === null));
    assert.deepEqual([row.total, row.before, row.net, row.growth], [null, null, null, null]);
    assert.equal(groupShares([period(py, 'Exa'), row]), false);
  }
});

// Two days in each period. The denominator is the whole selection on each date.
const pair = (...series) => series.map(values => compareValues({values}, 2, 3));
test('period shares use summed downloads and changes are percentage points', () => {
  const rows = pair([1, 1, 1, 5], [3, 3, 1, 1]);
  assert.equal(groupShares(rows), true);
  assert.deepEqual(rows.map(r => r.periodShare), [75, 25]);
  assert.deepEqual(rows.map(r => r.shareChange), [50, -50]);
  assert.equal(rows[0].share[0], 50);
  assert.equal(rows[0].share[1], 5 / 6 * 100);
  assert.equal(groupShares(rows.slice(0, 1)), false);
});

test('missing observations and zero denominators do not create spurious shares', () => {
  const missing = pair([1, 1, 3, null], [1, 1, 1, 2]);
  assert.equal(groupShares(missing), true);
  assert.equal(missing[0].share[0], 75);
  for (const r of missing) assert.deepEqual([r.share[1], r.periodShare, r.shareChange], [null, null, null]);
  const zeroBefore = pair([0, 0, 0, 1], [0, 0, 0, 0]);
  assert.equal(groupShares(zeroBefore), true);
  assert.deepEqual(zeroBefore.map(r => r.periodShare), [100, 0]);
  for (const r of zeroBefore) assert.deepEqual([r.share[0], r.shareChange, r.growth], [null, null, null]);
  const zeroNow = pair([1, 1, 0, 0], [2, 1, 0, 0]);
  assert.equal(groupShares(zeroNow), false);
  for (const r of zeroNow) assert.deepEqual([r.total, r.periodShare, r.shareChange], [0, null, null]);
});
