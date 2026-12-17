import test from 'node:test';
import assert from 'node:assert/strict';
import published from '../../public/data/github-drafts.json';
import { parseDraftFeed } from './githubDrafts';
import { connectPublishedRecords } from './publishedRecords';
import { catalogProjects } from '../data/projectCatalog';

const records = parseDraftFeed(published).drafts;
const legacy = JSON.stringify({ version: 1, drafts: records });
const key = 'minlab_published_records_v1';

test('별도 사본을 만들지 않아도 공개 글과 프롬프트의 본문, 출처, 순서가 모두 같다', () => {
  const store = new Map<string,string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k,v) };
  const projects = catalogProjects();
  const expected = connectPublishedRecords(projects, storage, 'projects');
  assert.ok(store.has(key));
  const edition = connectPublishedRecords(projects, null, 'edition');
  assert.deepEqual(edition, expected);
  const claw = edition.find(p => p.id === 'proj-minoclaw')!;
  const ids = records.filter(e => e.kind === 'log' && e.projectId === claw.id).map(e => e.record.id);
  assert.ok(ids.length > 0);
  assert.deepEqual(claw.workLogs.filter(log => ids.includes(log.id)).map(log => log.id).sort(), ids.sort());
});

test('기존 사본을 다시 읽어도 삭제한 항목을 되살리거나 개인 기록과 백업을 덮어쓰지 않는다', () => {
  const data = new Map([[key, legacy], ['minlab_before_delete_v2','원래 백업'], ['minlab_content_draft_v2','작성 중인 글']]);
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k,v) };
  const project = catalogProjects().find(p => p.id === 'proj-minoclaw')!;
  const source = records.find(e => e.kind === 'log' && e.projectId === project.id)!;
  const local = { ...source.record, title: '내가 수정한 제목', content: '나만의 본문' };
  const first = connectPublishedRecords([{...project,workLogs:[local]}] as typeof project[], storage, 'projects');
  const second = connectPublishedRecords(first, storage, 'projects');
  assert.deepEqual(parseDraftFeed(JSON.parse(data.get(key)!)).drafts, records);
  assert.deepEqual(second[0].workLogs, [local]);
  assert.equal(data.get('minlab_before_delete_v2'), '원래 백업');
  assert.equal(data.get('minlab_content_draft_v2'), '작성 중인 글');
});
