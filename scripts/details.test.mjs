import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Exercise real route parsing and navigation without rendering the page.
function page() {
  const noop = () => {};
  const ctx = vm.createContext({
    document:{title:'',addEventListener:noop}, addEventListener:noop, scrollTo:noop,
    $:()=>({dataset:{registry:'total'}}), $$:()=>[], overlay:{}, hideTip:noop, history:{}, location:{hash:''},
    boardRegistry:()=> 'total', setRegistry:noop, registry:'total', URLSearchParams,
  });
  ctx.window=ctx;
  for(const file of ['issue','sample','data','past','timeline']) {
    vm.runInContext(readFileSync(new URL('../dist/'+file+'.js',import.meta.url),'utf8'),ctx);
  }
  ctx.timeline=ctx.joinArchive();
  vm.runInContext(readFileSync(new URL('../dist/details.js',import.meta.url),'utf8'),ctx);
  ctx.drawDetail=noop;
  return vm.runInContext('({location,timeline,readRoute,detailHash,fullHistory,lengthOf})',ctx);
}
test('bare detail links open all available dates with seven-day smoothing', () => {
  const p=page();
  for(const hash of ['#project/Exa','#company/LangChain','#compare/14']) {
    p.location.hash=hash;
    p.readRoute();
    assert.equal(p.fullHistory(),true);
    assert.equal(p.lengthOf(),p.timeline.days.length);
    assert.equal(p.detailHash().split('?')[0],hash);
    const params=new URLSearchParams(p.detailHash().split('?')[1]);
    assert.equal(params.get('metric'),'current');
    assert.equal(params.get('avg'),'7');
    assert.ok(!params.has('from')&&!params.has('to'));
  }
});
test('explicit dates and average opt-out survive sharing, with no leakage to fresh links', () => {
  const p=page();
  p.location.hash='#compare/14?from=2026-11-17&to=2026-12-14&p=Exa&p=Tavily&metric=share&avg=0';
  p.readRoute();
  assert.equal(p.lengthOf(),28);
  assert.equal(p.detailHash(),p.location.hash);
  p.location.hash='#project/Exa?avg=7';
  p.readRoute();
  assert.equal(p.fullHistory(),true);
  assert.equal(p.detailHash(),'#project/Exa?metric=current&avg=7');
});
