import type { Project } from "../types";
import { draftKey } from "./contentDraft";
import { parseImportJson } from "./storage";

const database = "minlab-editor-v1";
const store = "workspace";
const key = "current";
const original = "minlab_projects_data_v2";
const recovery = "minlab_before_delete_v2";
const intro = "minlab_about_intro_v1";

// Pin the baseline of a draft so that a later deployment cannot silently
// change its meaning. Only changed projects and the ID order form the patch.
export interface EditorState {
  revision: number;
  base: Project[] | null;
  draft: { order: string[]; changed: Project[] } | null;
  recovery: Project[] | null;
  about?: string | null;
  aboutDraft?: string | null;
}

export function withDraft(state: EditorState, base: Project[], next: Project[]): EditorState {
  const old = new Map(base.map(p => [p.id, p]));
  const changed = next.filter(p => {
    const prior = old.get(p.id);
    return prior !== p && JSON.stringify(p) !== JSON.stringify(prior);
  });
  return { ...state, base, draft: { order: next.map(p => p.id), changed } };
}

export function editingProjects(state: EditorState, published: Project[]) {
  const base = state.base ?? published;
  if (!state.draft) return base;
  const all = new Map([...base, ...state.draft.changed].map(p => [p.id, p]));
  return state.draft.order.map(id => {
    const p = all.get(id);
    if (!p) throw new Error("초안의 프로젝트가 누락되었습니다.");
    return p;
  });
}

function checked(raw: string) {
  if (raw.trim() === "[]") return [];
  const parsed = parseImportJson(raw);
  if (!parsed.success) throw new Error(parsed.error);
  // Keep the exact data, including optional fields the import parser normalizes.
  return JSON.parse(raw) as Project[];
}

export function migrateEditor(storage: Pick<Storage,"getItem">, published: Project[]): EditorState {
  const read = (name: string) => {
    const raw = storage.getItem(name);
    return raw === null ? null : checked(raw);
  };
  const base = read(original);
  const draft = read(draftKey);
  const state: EditorState = {
    revision: 1, base, draft: null, recovery: read(recovery),
    about: storage.getItem(intro) ?? undefined,
    aboutDraft: storage.getItem(intro + "_draft") ?? undefined,
  };
  return draft ? withDraft(state, base ?? published, draft) : state;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error("다른 탭에서 저장소를 사용하고 있습니다.")); };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
  });
}

// The initial copy, compare-and-swap, and read-back are all inside one
// transaction. Never update or remove the legacy localStorage originals.
async function transaction(initial: () => EditorState, update?: EditorState): Promise<EditorState> {
  const db = await openDatabase();
  try {
    return await new Promise<EditorState>((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      const table = tx.objectStore(store);
      const read = table.get(key);
      let next: EditorState;
      let failure: unknown;
      tx.oncomplete = () => resolve(next);
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("저장이 취소되었습니다."));
      read.onsuccess = () => {
        try {
          const current: EditorState | undefined = read.result;
          if (update && current?.revision !== update.revision)
            throw new Error("다른 탭에서 저장한 내용이 있습니다. 새로고침 후 다시 확인하세요.");
          next = update ? { ...update, revision: update.revision + 1 } : current ?? initial();
          if (!update && current) {
            if (!Number.isInteger(current.revision) || !("base" in current) || !("draft" in current))
              throw new Error("편집 데이터 형식을 확인해 주세요.");
            checked(JSON.stringify(editingProjects(current, [])));
            return;
          }
          table.put(next, key);
          const check = table.get(key);
          check.onsuccess = () => {
            if (JSON.stringify(check.result) !== JSON.stringify(next)) tx.abort();
          };
        } catch (err) {
          failure = err;
          // A request can fail because the transaction is already aborting.
          try { tx.abort(); } catch { reject(err); }
        }
      };
    });
  } finally {
    db.close();
  }
}

export function openEditor(published: Project[]) {
  return transaction(() => migrateEditor(localStorage, published));
}
export function saveEditor(next: EditorState) {
  return transaction(() => next, next);
}
