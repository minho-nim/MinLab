import { readdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const root = new URL('../public/try/', import.meta.url);
const read = file => readFile(new URL(file, root), 'utf8');
const entry = async page => (await read(page)).match(/src="\.\/(assets\/pass-[^"]+\.js)"/)?.[1];
const bundle = await entry('handoff.html');
assert.ok(bundle, 'Missing automatic handoff demo');
assert.equal(await entry('index.html'), bundle, 'Both demos must load the same handoff');
assert.match(await read(bundle), /접수, 기획, 디자인, 개발, 검수, 배포/);
for (const file of await readdir(new URL('assets/', root))) {
  if (/^(index|pass)-.*\.js$/.test(file)) {
    assert.doesNotMatch(await read('assets/' + file), /다음 작업으로/, file);
  }
}
