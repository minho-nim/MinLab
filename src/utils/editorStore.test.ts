import test from "node:test";
import assert from "node:assert/strict";
import { editingProjects, migrateEditor, withDraft } from "./editorStore";
import { draftKey } from "./contentDraft";
import { loadProjects } from "./storage";
import { publicProject } from "./publicProjects";
import feed from "../../public/data/github-drafts.json";

const edition = loadProjects();
const [a, b] = edition;

test("local changes, recovery and intro survive migration without changing the release", () => {
  const base = [{ ...a, name: "local" }, b];
  const draft = [b, { ...a, name: "draft" }];
  const values = new Map([
    ["minlab_projects_data_v2", JSON.stringify(base)],
    [draftKey, JSON.stringify(draft)],
    ["minlab_before_delete_v2", JSON.stringify([a])],
    ["minlab_about_intro_v1_draft", "private"],
  ]);
  const state = migrateEditor({ getItem: k => values.get(k) ?? null }, edition);
  assert.equal(state.draft?.changed.length, 1);
  assert.equal(state.aboutDraft, "private");
  assert.equal(state.recovery?.[0].id, a.id);
  assert.equal(state.base?.[0].name, "local");
  assert.equal(JSON.stringify(editingProjects(state, edition)), values.get(draftKey));
  assert.equal(loadProjects()[0].name, a.name);
});

test("a draft pins its original edition across deployments, including deletions", () => {
  const state = migrateEditor({ getItem: () => null }, edition);
  assert.equal(state.base, null);
  const draft = withDraft(state, edition, [b]);
  assert.deepEqual(draft.draft?.changed, []);
  assert.deepEqual(editingProjects(draft, [a]), [b]);
  assert.deepEqual(editingProjects(withDraft(state, edition, []), [a]), []);
});

test("an invalid legacy record blocks migration rather than silently resetting", () => {
  assert.throws(() => migrateEditor({ getItem: key => key === draftKey ? "{}" : null }, edition));
});

test("only released prompts appear in the visitor edition", () => {
  const prompts = edition.flatMap(p => publicProject(p).promptHistory ?? []);
  const allowed = new Set(feed.drafts.filter(d => d.kind === "prompt").map(d => d.record.id));
  assert.deepEqual(new Set(prompts.map(p => p.id)), allowed);
  const custom = { ...a, promptHistory: [{ ...prompts[0], id: "local-only" }] };
  assert.deepEqual(publicProject(custom).promptHistory, []);
  assert.equal(custom.promptHistory.length, 1);
});
