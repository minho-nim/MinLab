import { copyFile, mkdir } from 'node:fs/promises';
const source = new URL('../apps/minfolder/', import.meta.url);
const destination = new URL('../dist/apps/minfolder/', import.meta.url);
await mkdir(destination, { recursive: true });
for (const file of ['index.html', 'style.css', 'app.js', 'core.js', 'learning.js', 'selection.js', 'workspace-feedback.js', 'destination-picker.js', 'map-workspace.js', 'map-layout.js', 'view-memory.js', 'source-view.js', 'drag-assist.js', 'map-search.js', 'tree-expansion.js', 'file-display.js', 'map-workspace.css', 'theme.css', 'column-view.js', 'name-search.js', 'explorer.css', 'review-view.js', 'workspace-layout.js', 'balanced.css', 'icon.png', 'favicon.png']) {
  await copyFile(new URL(file, source), new URL(file, destination));
}
console.log('MinFolder published under dist/apps/minfolder/');
