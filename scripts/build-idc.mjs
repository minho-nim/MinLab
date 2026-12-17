// MinLab runs the shared blocks directly. The office tour bundles just those
// blocks and its own anonymous inventory, without a dependency on the main page.
import { readFile, writeFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const read = file => readFile(file, 'utf8');
const room = await read('public/server-room/index.html');
const blocks = new Map();
for (const [,name,body] of room.matchAll(/^\/\/ @shared (\w+)\n([\s\S]*?)^\/\/ @endshared$/gm)) {
  assert(!blocks.has(name), 'Duplicate room block ' + name);
  blocks.set(name, body);
}
const template = await read('apps/idc/tour.template');
const tour = template.replace(/^\/\/ @include (\w+)$/gm, (_,name) => {
  const body = blocks.get(name);
  assert(body, 'Missing or repeated room block ' + name);
  blocks.delete(name);
  return body;
});
assert.equal(blocks.size, 0, 'Unused room blocks ' + [...blocks.keys()]);
const models = await read('public/server-room/models.js');
const {code} = await transform(models + '\n' + tour, {
  minify:true, format:'iife', charset:'utf8', treeShaking:true,
});
assert(!/minlab|미노피아|github\.io|localStorage|indexedDB/i.test(code), 'Office tour must stay anonymous and independent');
const version = createHash('sha256').update(code).digest('hex').slice(0,12);
const index = await read('public/idc/index.html');
const html = index.replace(/tour\.js\?v=\w+/, 'tour.js?v=' + version);
assert(html.includes('tour.js?v=' + version));
const previous = await read('public/idc/tour.js').catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
if (process.argv.includes('--check')) {
  assert(index === html && previous === code, 'Run npm run rooms:build and commit the IDC output');
} else {
  if (previous !== code) await writeFile('public/idc/tour.js', code);
  if (index !== html) await writeFile('public/idc/index.html', html);
}
console.log('IDC bundle ' + version);
