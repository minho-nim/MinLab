// Exercise the local catalogue without loading external sites or a production account.
const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const id = process.argv[2];
assert(id, '검사할 앱 ID를 입력하세요.');
const html = fs.readFileSync('public/server-room/index.html', 'utf8');
const marker = 'if(GATE_SKIP){hideGate();';
assert(html.includes(marker), '장비실 시작 코드가 변경되었습니다. 검사기 위치를 확인하세요.');
// Expose block-scoped data only in this isolated browser test.
const pageHtml = html.replace(marker, `
  window.catalogue = () => ({
    racks: RACKS.map(r => r.items.filter(o => o.id).map(o => o.id)),
    apps: P.map(p => ({
      id:p.id, name:p.n, kit:!!p.kit, position:pos[p.id], intro:!!INTRO[p.id],
      icon:!!ICO[p.id], found:findHits(p.id).some(hit => hit.id === p.id),
      url:APP[p.id], live:!!p.live, archive:ARC[p.id], peers:kitPeers(p.id),
      linked:[...linkedTo(p.id)]
    })), launcher:packApps
  });
  ` + marker);
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    const errors = [];
    const page = await browser.newPage({reducedMotion:'reduce'});
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/server-room/index.html') return route.fulfill({contentType:'text/html',body:pageHtml});
      if (path === '/data/github-drafts.json') return route.fulfill({path:'public/data/github-drafts.json'});
      if (path === '/version.json') return route.fulfill({json:{version:require('../../../../package.json').version}});
      return route.abort();
    });
    await page.goto('http://localhost/server-room/index.html');
    assert.deepEqual(errors, []);
    const {apps,racks,launcher} = await page.evaluate(() => window.catalogue());
    const ids = apps.map(a=>a.id);
    const kit = apps.filter(a=>a.kit).map(a=>a.id);
    assert.equal(new Set(ids).size,ids.length,'앱 ID 중복');
    assert.deepEqual(racks.flat().sort(),[...ids].sort(),'랙에 중복 또는 누락된 앱');
    assert(racks.every(r=>r.length<=4),'랙 하나에 서버 4대 초과');
    assert.deepEqual([...kit].sort(),['minonotes','minoskills']);
    assert.equal(new Set(launcher).size,launcher.length,'런처 앱 중복');
    assert(launcher.every(key=>ids.includes(key)),'존재하지 않는 런처 앱');
    const app=apps.find(a=>a.id===id);
    assert(app,'등록되지 않은 앱 ID '+id);
    assert(app.position && app.intro && app.icon && app.found,'위치·소개·아이콘·검색 확인 필요');
    if(app.live) assert.match(app.url || '',/^https:\/\//);
    const archives=apps.map(a=>a.archive).filter(Boolean);
    assert.equal(new Set(archives).size,archives.length,'개발 기록 ID 중복');
    for(const a of apps.filter(a=>!a.kit)){
      assert.deepEqual(a.peers,kit,a.id);
      assert(kit.every(k=>a.linked.includes(k)&&apps.find(b=>b.id===k).linked.includes(a.id)),a.id);
    }
    for(const width of [400,1400]){
      await page.setViewportSize({width,height:900});
      await page.locator('#netview').scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector('#ndate').max > 0);
      await page.locator('#netview [data-app]').first().waitFor();
      const shown=await page.locator('#netview [data-app]').evaluateAll(ns=>ns.map(n=>n.dataset.app));
      assert.deepEqual(shown.sort(),[...ids].sort(),width+'px 구성도 누락');
      await page.evaluate(key=>document.querySelector('[data-app="'+CSS.escape(key)+'"]').dispatchEvent(new MouseEvent('click',{bubbles:true})),id);
      assert((await page.locator('#ginfo').innerText()).includes(app.name));
      // A vertical SVG path can have zero bounding-box width and a visible stroke.
      const links=await page.locator('#netview [data-rel="3"]').evaluateAll(groups =>
        groups.filter(g=>getComputedStyle(g).display!=='none' && g.querySelector('path').getTotalLength()>0).length);
      assert.equal(links,app.peers.length,width+'px '+id+' 공통 도구 연결 수');
    }
    assert.deepEqual(errors,[]);
    console.log(app.name,app.position,'등록 확인 · 전체 장비',apps.length);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
