import { parseDraftFeed, type GitHubDraft } from './githubDrafts';

// Only the publisher's comparison copy is packed. Keep drafts[].projectId
// readable by the catalog, including entries the user has since deleted.
export function packLedger(entries: GitHubDraft[]): string {
  const layouts: string[][] = [];
  const index = new Map<string, number>();
  const drafts = entries.map(({ kind, projectId, record }) => {
    const fields = Object.keys(record);
    const key = JSON.stringify(fields);
    let layout = index.get(key);
    if (layout === undefined) {
      layout = layouts.push(fields) - 1;
      index.set(key, layout);
    }
    return { kind, projectId, layout, record: Object.values(record) };
  });
  return JSON.stringify({ version: 2, layouts, drafts });
}

export function readLedger(data: unknown): GitHubDraft[] {
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 2) return parseDraftFeed(data).drafts;
  if (!('layouts' in data) || !Array.isArray(data.layouts) || !('drafts' in data) || !Array.isArray(data.drafts))
    throw new Error('공개 기록 사본의 형식을 읽을 수 없어요.');
  const layouts = data.layouts;
  const drafts = data.drafts.map(({ kind, projectId, layout, record }) => {
    const fields = layouts[layout];
    if (!Number.isInteger(layout) || !Array.isArray(fields) || !Array.isArray(record)
      || fields.length !== record.length || !fields.every(key => typeof key === 'string'))
      throw new Error('공개 기록의 항목과 값이 일치하지 않아요.');
    return { kind, projectId, record: Object.fromEntries(fields.map((name, i) => [name, record[i]])) };
  });
  return parseDraftFeed({ version: 1, drafts }).drafts;
}
