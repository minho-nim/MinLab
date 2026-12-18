import assert from 'node:assert/strict';
import { readFile, appendFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { preview } from 'vite';

// Use the built site with the Pages base path. No analytics on visitor devices.
const paths=['index.html','server-room/index.html','appearance.js'];
const sizes=await Promise.all(paths.map(async path=>gzipSync(await readFile('dist/'+path)).length));
const kb=Math.ceil(sizes.reduce((sum,n)=>sum+n,0)/1024);
const report=[];
const record=line=>{report.push(line);console.log(line)};
record('메인 HTML 및 테마 스크립트 gzip 합계 '+kb+' KiB / 250 KiB');
const server=await preview({base:'/MinLab/',preview:{host:'127.0.0.1',port:4179,strictPort:true}});
let browser;
try{
  assert.ok(kb<=250,'Main document size budget exceeded');
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  for(const width of [390,1280]){
    const times=[];
    for(let trial=0;trial<3;trial++){
      const page=await browser.newPage({viewport:{width,height:820}});
      page.setDefaultTimeout(12000);
      const errors=[],eager=[],feeds=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',req=>{
        if(req.url().includes('/data/'))feeds.push(new URL(req.url()).pathname);
        if(/\/(three\.min\.js|models\.js|handoff\.html|schedule\.html)(?:\?|$)/.test(req.url()))eager.push(req.url());
      });
      await page.goto('http://127.0.0.1:4179/MinLab/',{waitUntil:'domcontentloaded'});
      await page.waitForURL('**/server-room/index.html*');
      await page.locator('#gfeatured').waitFor();
      await page.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0);
      times.push(await page.evaluate(()=>Math.ceil(performance.getEntriesByName('first-contentful-paint')[0].startTime)));
      assert.deepEqual(eager,[],'Offscreen demo or 3D assets loaded on entry');
      if(!trial){
        await page.locator('#netview').evaluate(el=>el.scrollIntoView({block:'center'}));
        await page.waitForFunction(()=>document.querySelector('#ndate').max>0);
        assert.deepEqual(feeds,['/MinLab/data/activity.json'],'The diagram needs only one summary request');
        const hubOrder=['minially','minilog','mimoticon','minoclaw'];
        const targets=parent=>page.locator('#netview [data-from="'+parent+'"]').evaluateAll(nodes=>nodes.map(node=>node.dataset.to));
        const apps=await page.locator('#netview [data-app]').evaluateAll(nodes=>nodes.map(node=>node.dataset.app)
          .filter(id=>!['minoffia','minonotes','minoskills'].includes(id)));
        assert.deepEqual((await targets('minoffia')).filter(id=>apps.includes(id)).sort(),apps.sort(),'Every app must have a direct management link');
        assert.deepEqual(await targets('minihub'),hubOrder);
        assert.deepEqual(await page.locator('#c-B [data-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.id)),hubOrder);
        const cables=await page.locator('#netview [data-cable]').evaluateAll(groups=>groups.map(el=>({
          kind:el.dataset.cable, to:el.dataset.to,
          strands:[...el.querySelectorAll('.strand')].map(line=>line.getAttribute('stroke'))
        })));
        const physical=cables.filter(c=>c.kind!=='project');
        const equipment=await page.locator('#netview [data-app]').evaluateAll(nodes=>nodes.map(node=>node.dataset.app).filter(id=>id!=='minoffia'));
        assert.deepEqual(physical.map(c=>c.to).sort(),equipment.sort());
        for(const c of physical)assert.deepEqual(c.strands,
          ['minihub','minopack'].includes(c.to)?['#53ceff']:['#ffd21a','#89939e'],c.to);
        const frames=await page.evaluate(async()=>{
          const deltas=[];
          let last;
          await new Promise(resolve=>{
            const tick=t=>{
              if(last)deltas.push(t-last);
              last=t;
              if(deltas.length===90)resolve();else requestAnimationFrame(tick)
            };
            requestAnimationFrame(tick)
          });
          return Math.round(90000/deltas.reduce((sum,n)=>sum+n,0))
        });
        record(width+'px 구성도 재생 중 브라우저 프레임 콜백 평균 '+frames+' fps');
        const filters=await page.evaluate(()=>{
          const view=document.querySelector('#netview'),slider=document.querySelector('#ndate');
          slider.value=slider.max;
          slider.dispatchEvent(new Event('input'));
          const buttons=[...document.querySelectorAll('#gate .netkey [data-wire]')];
          const count=selector=>view.querySelectorAll(selector).length;
          for(const button of buttons)button.click();
          const hidden=count('.route');
          for(const button of buttons)button.click();
          return [buttons.length,hidden,count('.route .lc'),count('.route .rj45:not(.off)')];
        });
        assert.deepEqual(filters,[4,0,2,2*(physical.length-2)],'Cable filters must restore LC and paired RJ45 connectors');
        if(frames<40)console.log('::warning::구성도 프레임 간격 점검 필요 ('+width+'px)');
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
    const median=times.sort((a,b)=>a-b)[1];
    record(width+'px 로컬 첫 콘텐츠 표시 중앙값 '+median+' ms / 2500 ms');
    assert.ok(median<=2500,'First contentful paint budget exceeded');
  }
}finally{
  await browser?.close();
  server.httpServer.close();
  if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,'## 메인 성능 점검\n'+report.map(line=>'- '+line).join('\n')+'\n');
}
