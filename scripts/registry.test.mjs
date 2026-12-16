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
const {rolling, joinArchive, compareValues, fullComparison, applyShares} = ctx;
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

test('untracked sources yield nulls, not zero downloads', () => {
  const [npm, py] = archives;
  for (const row of [period(npm, 'LangMem'), period(py, 'Vercel AI SDK'), period(py, 'Vercel', 'orgs')]) {
    assert.equal(row.item.untracked, true);
    assert.ok(row.current.every(x => x === null));
    assert.deepEqual([row.total, row.before, row.net, row.growth], [null, null, null, null]);
  }
});

const baseline = (a, kind, id) => {
  const last = a.days.indexOf(end);
  return fullComparison(a, kind, id, last - 27, last);
};
function near(actual, expected) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-8, actual + ' ≠ ' + expected);
}
function excluded(row) {
  assert.equal(row.inScope, false);
  assert.deepEqual([row.periodShare, row.shareChange], [null, null]);
  assert.deepEqual([...row.share], Array(row.current.length).fill(null));
}

test('Exa uses every tracked search project regardless of selected peers', () => {
  for (const [a, count, total, before, share, change] of [
    [archives[2], 7, 72094087, 73141509, 16.617980057, 0.733645486],
    [archives[0], 6, 51300583, 49677629, 11.678222058, 1.394661625],
    [archives[1], 7, 20793504, 23463880, 28.805077778, 1.062807531]
  ]) {
    const single = period(a, 'Exa');
    const peers = ['Exa', 'Tavily', 'Algolia', 'Supabase', 'LangMem', 'You.com'].map(n => period(a, n));
    for (const [kind, rows] of [['project', [single]], ['compare', peers]]) {
      const base = baseline(a, kind, 14);
      assert.deepEqual([base.names.size, base.total, base.before], [count, total, before]);
      applyShares(rows, base);
      assert.equal(rows[0].inScope, true);
      near(rows[0].periodShare, share);
      near(rows[0].shareChange, change);
      rows[0].share.forEach((pct, i) => near(pct, rows[0].current[i] / base.current[i] * 100));
    }
    assert.deepEqual([...peers[0].share], [...single.share]);
    excluded(peers[3]); // Supabase belongs to another sector.
    excluded(peers[4]); // LangMem only contributes to its parent company.
    if (a === archives[0]) excluded(peers[5]); // No npm package for You.com.
    else assert.equal(peers[5].inScope, true);
  }
});

test('company shares use all tracked parents, not namesake projects', () => {
  for (const [a, count, total, before] of [
    [archives[0], 10, 985341082, 890246201],
    [archives[1], 9, 681036127, 620537117],
    [archives[2], 10, 1666377209, 1510783318]
  ]) {
    const base = baseline(a, 'company', 0);
    assert.deepEqual([base.names.size, base.total, base.before], [count, total, before]);
    const org = period(a, 'LangChain', 'orgs'), vercel = period(a, 'Vercel', 'orgs');
    applyShares([org, vercel], base);
    near(org.periodShare, org.total / total * 100);
    near(org.shareChange, org.periodShare - org.before / before * 100);
    if (a === archives[1]) excluded(vercel);
  }
});

test('an empty registry sector and id=0 project views have no eligible denominator', () => {
  for (const [a, id, name] of [[archives[0], 26, 'Microsoft Presidio'], [archives[2], 0, 'LangMem']]) {
    const base = baseline(a, 'project', id);
    assert.equal(base.names.size, 0);
    const row = period(a, name);
    applyShares([row], base);
    excluded(row);
  }
});

test('a missing peer invalidates the affected date and period without shrinking the base', () => {
  const a = archives[2], last = a.days.indexOf('2026-08-05');
  const base = fullComparison(a, 'compare', 18, last - 1, last);
  assert.ok(base.names.has('NeoSigma'));
  assert.equal(base.total, null);
  const row = compareValues(a.projects.get('Braintrust'), last - 1, last);
  applyShares([row], base);
  assert.equal(row.inScope, true);
  near(row.share[0], row.current[0] / base.current[0] * 100);
  assert.deepEqual([row.share[1], row.periodShare, row.shareChange], [null, null, null]);
});

test('zero or missing denominators do not turn into 0% or infinite changes', () => {
  const names = new Set(['A']);
  for (const before of [0, null]) {
    const row = compareValues({name: 'A', values: [before, 0, 0, 1]}, 2, 3);
    applyShares([row], {names, current: [0, 1], total: 1, before});
    assert.deepEqual([...row.share], [null, 100]);
    assert.deepEqual([row.periodShare, row.shareChange], [100, null]);
  }
  const row = compareValues({name: 'A', values: [1, 1, 0, 0]}, 2, 3);
  applyShares([row], {names, current: [0, 0], total: 0, before: 2});
  assert.deepEqual([...row.share], [null, null]);
  assert.deepEqual([row.total, row.periodShare, row.shareChange], [0, null, null]);
});

test('trailing weeks include pre-window days, preserve totals and use the full sector', () => {
  for (const [a, firstAvg, lastAvg, lastNet, lastShare] of [
    [archives[2], 440226.71, 445229.71, 5191.29, 16.531027],
    [archives[0], 197118, 236294.71, 43004.57, 12.120167],
    [archives[1], 243108.71, 208935, -37813.29, 28.094070]
  ]) {
    const row = period(a, 'Exa');
    const base = baseline(a, 'compare', 14);
    applyShares([row], base);
    const snapshot = JSON.stringify(row);
    const first = a.days.indexOf(end) - 27;
    const curve = ctx.weeklyTrend(row, base, first);
    assert.equal(curve.current.length, 28);
    assert.equal(+curve.current[0].toFixed(2), firstAvg);
    assert.equal(+curve.current.at(-1).toFixed(2), lastAvg);
    assert.equal(+curve.diff.at(-1).toFixed(2), lastNet);
    assert.equal(+curve.share.at(-1).toFixed(6), lastShare);
    near(curve.cumulative.at(-1), curve.diff.reduce((a,b) => a+b, 0));
    assert.equal(JSON.stringify(row), snapshot);
  }
});

test('weekly curves respect missing days, zero counts and the comparison window', () => {
  const values = Array(30).fill(10);
  values[7] = null;
  values.fill(0, 15, 22);
  const row = {item:{values}, current:Array(16), inScope:true};
  const curve = ctx.weeklyTrend(row, {values:Array(30).fill(20)}, 14);
  assert.equal(curve.current[0], 10);
  assert.equal(curve.previous[0], null);
  assert.equal(curve.current[7], 0);
  assert.equal(curve.share[7], 0);
  assert.equal(curve.diff[7], null);
  assert.equal(curve.current[8], 10/7);
  const initial = ctx.weeklyTrend(row, {values:Array(30).fill(0)}, 0);
  assert.ok(initial.current.slice(0,6).every(n => n === null));
  assert.equal(initial.current[6], 10);
  assert.ok(initial.current.slice(7,14).every(n => n === null));
  assert.ok(initial.share.every(n => n === null));
});
