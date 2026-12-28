// Check the public destinations used by the landing page without credentials.
import {readFile,appendFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const html=await readFile('public/server-room/index.html','utf8');
function entries(name){
  const declaration=html.split('const '+name+'={')[1]?.split('};')[0];
  assert.ok(declaration,'Missing '+name);
  const pairs=Array.from(declaration.matchAll(/(\w+):'([^']+)'/g),m=>[m[1],m[2]]);
  assert.equal(pairs.length,declaration.split(',').length,'Unrecognized link mapping: '+name);
  return Object.fromEntries(pairs);
}
const apps=entries('APP'),repos=entries('repos'),targets=new Map();
for(const [id,url] of Object.entries(apps))targets.set(url,id+' 앱');
for(const [id,path] of Object.entries(repos))targets.set('https://github.com/minho-nim/'+path,id+' GitHub');
const portfolios=html.match(/\[('[\w,']+)\]\.includes\(id\)\)addLink\('포트폴리오 열기'/);
assert.ok(portfolios,'Missing portfolio list');
for(const id of portfolios[1].replaceAll("'","").split(',')){
  assert.ok(apps[id]);targets.set(apps[id]+'portfolio/',id+' 포트폴리오');
}
const queue=[...targets],issues=[];
async function check(url){
  const {hostname,protocol}=new URL(url);
  assert.ok(protocol==='https:'&&['minho-nim.github.io','github.com'].includes(hostname)||protocol==='https:'&&(hostname.endsWith('.pages.dev')||hostname.endsWith('.workers.dev')));
  for(let attempt=0;attempt<2;attempt++){
    try{
      const res=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:'manual',headers:{'User-Agent':'MinLab-public-link-check'}});
      await res.body?.cancel();
      if(res.ok)return;
      if(res.status>=300&&res.status<400 && res.headers.has('location')){
        const dest=new URL(res.headers.get('location'),url);
        if(dest.hostname!==hostname||dest.pathname==='/login')return '이동 확인 필요 '+res.status;
        if(!attempt){url=dest.href;continue}
      }
      if(attempt||res.status<500)return 'HTTP '+res.status;
    }catch(err){if(attempt)return err.cause?.code||err.name}
  }
}
async function worker(){
  while(queue.length){
    const [url,label]=queue.shift();
    const status=await check(url);
    if(status){
      issues.push({url,label,status});
      console.log('::warning::'+label+' '+status+' '+url);
    }
  }
}
await Promise.all(Array.from({length:4},worker));
const summary='공개 링크 '+targets.size+'개 중 응답 정상 '+(targets.size-issues.length)+'개, 확인 필요 '+issues.length+'개';
console.log(summary);
if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,
  '## '+summary+'\n'+issues.map(x=>'- ['+x.label+']('+x.url+') · '+x.status).join('\n')+'\n');
if(issues.length&&process.argv.includes('--strict'))process.exitCode=1;
