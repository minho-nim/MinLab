import test from 'node:test';
import assert from 'node:assert/strict';
import published from '../../public/data/github-drafts.json';
import { parseDraftFeed } from './githubDrafts';
import { packLedger, readLedger } from './publishedLedger';
import { connectPublishedRecords } from './publishedRecords';
import { catalogProjects } from '../data/projectCatalog';

const records = parseDraftFeed(published).drafts;
const legacy = JSON.stringify({ version: 1, drafts: records });
const key = 'minlab_published_records_v1';

test('기존 공개 글과 프롬프트의 모든 본문, 출처, 순서를 그대로 복원한다', () => {
  const packed = packLedger(readLedger(JSON.parse(legacy)));
  assert.ok(packed.length < legacy.length);
  assert.deepEqual(readLedger(JSON.parse(packed)), records);
  assert.deepEqual(JSON.parse(packed).drafts.map((e: {projectId:string}) => e.projectId), records.map(e => e.projectId));
  assert.throws(() => readLedger({version:2,layouts:[],drafts:[{layout:3}]}));
});

test('기존 사본을 줄여도 삭제한 항목을 되살리거나 개인 기록과 백업을 덮어쓰지 않는다', () => {
  const data = new Map([[key, legacy], ['minlab_before_delete_v2','원래 백업'], ['minlab_content_draft_v2','작성 중인 글']]);
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k,v) };
  const project = catalogProjects().find(p => p.id === 'proj-minoclaw')!;
  const source = records.find(e => e.kind === 'log' && e.projectId === project.id)!;
  const local = { ...source.record, title: '내가 수정한 제목', content: '나만의 본문' };
  const first = connectPublishedRecords([{...project,workLogs:[local]}] as typeof project[], storage, 'projects');
  const second = connectPublishedRecords(first, storage, 'projects');
  assert.equal(JSON.parse(data.get(key)!).version, 2);
  assert.deepEqual(second[0].workLogs, [local]);
  assert.equal(data.get('minlab_before_delete_v2'), '원래 백업');
  assert.equal(data.get('minlab_content_draft_v2'), '작성 중인 글');
});
