import { cp, copyFile, mkdir, readdir } from 'node:fs/promises';
const source = new URL('../apps/minfolder/', import.meta.url);
const destination = new URL('../dist/apps/minfolder/', import.meta.url);
await mkdir(destination, { recursive: true });
// Publish root web modules together so new imports cannot be omitted from a manual list.
const entries = await readdir(source, { withFileTypes: true });
for (const entry of entries) {
  if (!entry.isFile() || !(entry.name === 'index.html' || /\.(?:js|css|png)$/.test(entry.name))) continue;
  await copyFile(new URL(entry.name, source), new URL(entry.name, destination));
}
await cp(new URL('portfolio/', source), new URL('portfolio/', destination), { recursive: true });
console.log('MinFolder published under dist/apps/minfolder/');
