import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_PROJECTS } from '../data/initialData';
import { connectBackupSnapshotOnce } from './backupSnapshot';
import { parseImportJson } from './storage';
import { connectNutriFitOnce } from '../data/nutriFitProject';
import { connectCatalogOnce } from '../data/projectCatalog';

function storageFixture() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
}

test('published snapshot retains four projects, nine work logs and all currently authored prompts', () => {
  const parsed = parseImportJson(JSON.stringify(INITIAL_PROJECTS));
  assert.equal(parsed.success, true);
  assert.equal(parsed.projects!.length, 4);
  assert.equal(parsed.projects!.reduce((sum, project) => sum + project.workLogs.length, 0), 9);
  for (const original of INITIAL_PROJECTS) {
    const restored = parsed.projects!.find(project=>project.id===original.id)!;
    for (const prompt of original.promptHistory || []) {
      assert.equal(restored.promptHistory!.find(item=>item.id===prompt.id)!.prompt,prompt.prompt);
    }
  }
  const nutrition = parsed.projects!.find(project => project.id === 'proj-1792558759961')!;
  assert.ok(nutrition.githubUrl?.endsWith('/NutriFit'));
  assert.ok(nutrition.liveUrl.startsWith('https://'));
  assert.equal(nutrition.promptHistory!.length, INITIAL_PROJECTS.find(project=>project.id===nutrition.id)!.promptHistory!.length);
});

test('snapshot imports once without resurrecting subsequent user deletions', () => {
  const storage = storageFixture();
  const first = connectBackupSnapshotOnce([], storage, 'projects');
  assert.equal(first.length, 4);
  assert.deepEqual(connectBackupSnapshotOnce([], storage, 'projects'), []);
});

test('merging older NutriFit alias keeps both histories and newer browser edits without duplicate projects', () => {
  const storage = storageFixture();
  const nutrition = INITIAL_PROJECTS.find(project => project.id === 'proj-1792558759961')!;
  const local = { ...nutrition, id: 'nutrifit', name: '내 식단 앱', updatedAt: '2026-10-23T08:00:00Z', workLogs: [{ id: 'local-note', date: '2026-10-23', title: '새 작업', content: '브라우저에서 작성' }], promptHistory: [{ id: 'local-prompt', date: '2026-10-23', title: '새 프롬프트', prompt: '원문' }] };
  const merged = connectBackupSnapshotOnce([local], storage, 'projects');
  const target = merged.find(project => project.id === nutrition.id)!;
  assert.equal(merged.length, 4);
  assert.equal(target.name, local.name);
  assert.equal(target.workLogs.length, nutrition.workLogs.length + 1);
  assert.equal(target.promptHistory!.length, nutrition.promptHistory!.length + 1);
  const connected = connectCatalogOnce(connectNutriFitOnce(merged, storage, 'projects'), storage, 'projects');
  for (const original of merged) assert.ok(connected.some(project=>project.id===original.id));
  assert.equal(new Set(connected.map(project=>project.id)).size,connected.length);
  assert.ok(connected.some(project=>project.id==='proj-crossroads-ai-verdict'));
  assert.equal(connected.filter(project => project.githubUrl?.endsWith('/NutriFit')).length, 1);
});

test('storage failure leaves the existing in-memory projects unchanged', () => {
  const local = [INITIAL_PROJECTS[0]];
  const result = connectBackupSnapshotOnce(local, { getItem: () => null, setItem: () => { throw new Error('Storage full'); } }, 'projects');
  assert.equal(result, local);
});

test('same GitHub project with another local ID merges once without losing either history', () => {
  const storage = storageFixture();
  const original = INITIAL_PROJECTS.find(project => project.name === 'ChoicePilot')!;
  const duplicate = { ...original, id: 'separately-created-choicepilot', githubUrl: original.githubUrl + '?from=local', updatedAt: '2026-10-23T09:00:00Z', workLogs: [{ id: 'new-local-log', date: '2026-10-23', title: '추가 기록', content: '새 브라우저 기록' }] };
  const result = connectBackupSnapshotOnce([duplicate, ...INITIAL_PROJECTS], storage, 'projects');
  assert.equal(result.length, 4);
  const merged = result.find(project => project.id === original.id)!;
  assert.equal(merged.workLogs.length, original.workLogs.length + 1);
  assert.equal(result.some(project => project.id === 'separately-created-choicepilot'), false);
  assert.equal(result.some(project => project.id === 'risk-assessment-workplan-automation'), false);
});
