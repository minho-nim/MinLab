import assert from "node:assert/strict";
import test from "node:test";
import { catalogProjects, connectCatalogOnce } from "./projectCatalog";
import { connectPublishedRecords } from "../utils/publishedRecords";
import published from "../../public/data/github-drafts.json";

const catalog = catalogProjects();
const crossroads = catalog.find((p) => p.id === "proj-crossroads-ai-verdict")!;
const musclemap = catalog.find((p) => p.id === "proj-musclemap")!;
// This is the historical v6 catalog, before later projects were added.
const historicalIds = new Set([
  "proj-1792485558773",
  "proj-1792563333333",
  "proj-1792558759961",
  "risk-assessment-workplan-automation",
  "proj-1792978415000",
  "proj-excuseoffice",
  "proj-minially",
]);
const laterProjects = catalog.filter((p) => !historicalIds.has(p.id));

test("MINOVA keeps Crossroads records and only migrates the former public name and URLs", () => {
  const storage = memoryStorage([
    [
      "minlab_catalog_seen_project_ids_v1",
      JSON.stringify(catalog.map((p) => p.id)),
    ],
  ]);
  const old = {
    ...crossroads,
    name: "Crossroads: AI Verdict",
    englishName: "Crossroads: AI Verdict",
    githubUrl: "https://github.com/minho-nim/crossroads-ai-verdict",
    liveUrl: "https://minho-nim.github.io/MinLab/apps/crossroads/",
    previewUrl: "https://minho-nim.github.io/MinLab/apps/crossroads/",
    workLogs: [
      { id: "keep", title: "기존 기록", date: "2026-11-10", content: "보존" },
    ],
  };
  const [updated] = connectCatalogOnce([old], storage, "projects");
  assert.equal(updated.name, "MINOVA(미노바)");
  assert.equal(updated.githubUrl, "https://github.com/minho-nim/MINOVA");
  assert.equal(updated.liveUrl, "https://minho-nim.github.io/MINOVA/");
  assert.deepEqual(updated.workLogs, old.workLogs);
  const custom = {
    ...old,
    name: "직접 바꾼 이름",
    englishName: "My game",
    liveUrl: "https://example.com/my-game",
    previewUrl: "https://example.com/my-preview",
    githubUrl: "https://github.com/me/game",
  };
  assert.deepEqual(connectCatalogOnce([custom], storage, "projects"), [custom]);
  assert.deepEqual(connectCatalogOnce([], storage, "projects"), []);
});
function memoryStorage(entries: [string, string][] = []) {
  const values = new Map(entries);
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}
test("v6 returning visitors receive Crossroads without restoring removed older projects", () => {
  const storage = memoryStorage([["minlab_public_catalog_v6", "true"]]);
  const original = {
    ...catalog[0],
    name: "직접 바꾼 이름",
    description: "보존할 설명",
    workLogs: [
      { id: "manual", title: "수동 일지", date: "2026-10-29", content: "유지" },
    ],
  };
  const result = connectCatalogOnce([original], storage, "projects");
  assert.deepEqual(
    result.map((p) => p.id),
    [original.id, ...laterProjects.map((p) => p.id)],
  );
  assert.deepEqual(result[0], original);
  assert.equal(result.filter((p) => p.id === "proj-1792563333333").length, 0);
});
test("the new project receives all currently published logs and prompts without duplicates", () => {
  const storage = memoryStorage([["minlab_public_catalog_v6", "true"]]);
  const result = connectPublishedRecords(
    connectCatalogOnce([], storage, "projects"),
    storage,
    "projects",
  );
  const project = result.find((p) => p.id === crossroads.id)!;
  const expectedIds = (kind: string) =>
    published.drafts
      .filter(
        (entry) => entry.projectId === crossroads.id && entry.kind === kind,
      )
      .map((entry) => entry.record.id)
      .sort();
  const logIds = expectedIds("log");
  const promptIds = expectedIds("prompt");
  assert.ok(logIds.length > 0);
  assert.ok(promptIds.length > 0);
  assert.deepEqual(project.workLogs.map((record) => record.id).sort(), logIds);
  assert.deepEqual(
    (project.promptHistory || []).map((record) => record.id).sort(),
    promptIds,
  );
  const reloaded = connectPublishedRecords(
    connectCatalogOnce(result, storage, "projects"),
    storage,
    "projects",
  );
  const reopened = reloaded.find((p) => p.id === crossroads.id)!;
  assert.deepEqual(reopened.workLogs.map((record) => record.id).sort(), logIds);
  assert.deepEqual(
    (reopened.promptHistory || []).map((record) => record.id).sort(),
    promptIds,
  );
});
test("deleting Crossroads after its first connection does not recreate it on reload", () => {
  const storage = memoryStorage([["minlab_public_catalog_v6", "true"]]);
  connectCatalogOnce([], storage, "projects");
  assert.deepEqual(connectCatalogOnce([], storage, "projects"), []);
});
test("legacy Crossroads deletion is respected when its published-record ledger proves prior connection", () => {
  const storage = memoryStorage([
    ["minlab_public_catalog_v6", "true"],
    [
      "minlab_published_records_v1",
      JSON.stringify({ drafts: [{ projectId: crossroads.id }] }),
    ],
  ]);
  assert.deepEqual(
    connectCatalogOnce([], storage, "projects").map((p) => p.id),
    laterProjects.filter((p) => p.id !== crossroads.id).map((p) => p.id),
  );
});
test("an existing Crossroads entry receives its published URL only where local values are empty", () => {
  const storage = memoryStorage([["minlab_public_catalog_v6", "true"]]);
  const original = {
    ...crossroads,
    description: "유지할 설명",
    liveUrl: "",
    previewUrl: "",
  };
  const result = connectCatalogOnce([original], storage, "projects");
  assert.deepEqual(
    result.map((p) => p.id),
    [
      crossroads.id,
      ...laterProjects.filter((p) => p.id !== crossroads.id).map((p) => p.id),
    ],
  );
  assert.equal(result[0].description, original.description);
  assert.equal(result[0].liveUrl, "https://minho-nim.github.io/MINOVA/");
});
test("custom IDs, metadata and records are retained when an existing repository matches", () => {
  const storage = memoryStorage([["minlab_public_catalog_v6", "true"]]);
  const original = {
    ...crossroads,
    id: "my-project",
    name: "나의 게임",
    description: "사용자 설명",
    liveUrl: "https://example.com/custom",
    previewUrl: "https://example.com/preview",
  };
  const result = connectCatalogOnce([original], storage, "projects");
  assert.deepEqual(result, [
    original,
    ...laterProjects.filter((p) => p.id !== crossroads.id),
  ]);
});
test("malformed ledger falls back to v6 history and does not reset existing projects", () => {
  const storage = memoryStorage([
    ["minlab_public_catalog_v6", "true"],
    ["minlab_catalog_seen_project_ids_v1", "{broken"],
  ]);
  const result = connectCatalogOnce([], storage, "projects");
  assert.deepEqual(
    result.map((p) => p.id),
    laterProjects.map((p) => p.id),
  );
});
test("storage write failures still display the new project in memory", () => {
  const result = connectCatalogOnce(
    [],
    {
      getItem: (key) => (key === "minlab_public_catalog_v6" ? "true" : null),
      setItem() {
        throw new Error("quota");
      },
    },
    "projects",
  );
  assert.deepEqual(
    result.map((p) => p.id),
    laterProjects.map((p) => p.id),
  );
});

test("existing visitors receive MuscleMap once while their edited and deleted projects stay unchanged", () => {
  assert.ok(musclemap);
  const seen = catalog.filter((p) => p.id !== musclemap.id).map((p) => p.id);
  const storage = memoryStorage([
    ["minlab_catalog_seen_project_ids_v1", JSON.stringify(seen)],
  ]);
  const original = {
    ...crossroads,
    name: "내가 편집한 게임",
    description: "설명 보존",
  };
  const connected = connectCatalogOnce([original], storage, "projects");
  assert.deepEqual(connected, [original, musclemap]);
  assert.equal(musclemap.liveUrl, "https://minho-nim.github.io/musclemap/");
  assert.equal(musclemap.githubUrl, "https://github.com/minho-nim/musclemap");
  assert.deepEqual(connectCatalogOnce([original], storage, "projects"), [
    original,
  ]);
});

test("MinSnakey renames a previously connected public title while preserving custom names and saved records", () => {
  const snake = catalog.find((p) => p.id === "proj-snake-race")!;
  const storage = memoryStorage([
    [
      "minlab_catalog_seen_project_ids_v1",
      JSON.stringify(catalog.map((p) => p.id)),
    ],
  ]);
  const old = {
    ...snake,
    name: "꼬물 레이스",
    englishName: "꼬물 레이스",
    workLogs: [
      { id: "keep", title: "내 기록", date: "2026-11-04", content: "보존" },
    ],
  };
  const result = connectCatalogOnce([old], storage, "projects");
  assert.equal(result[0].name, "MinSnakey");
  assert.equal(result[0].englishName, "MinSnakey");
  assert.deepEqual(result[0].workLogs, old.workLogs);
  const custom = { ...old, name: "내가 정한 이름", englishName: "My Snake" };
  assert.deepEqual(connectCatalogOnce([custom], storage, "projects"), [custom]);
  assert.deepEqual(connectCatalogOnce([], storage, "projects"), []);
});

test("renamed repository URLs update for existing visitors without replacing their custom URLs or records", () => {
  const snake = catalog.find((p) => p.id === "proj-snake-race")!;
  const storage = memoryStorage([
    [
      "minlab_catalog_seen_project_ids_v1",
      JSON.stringify(catalog.map((p) => p.id)),
    ],
  ]);
  const saved = {
    ...snake,
    githubUrl: "https://github.com/minho-nim/snake-race",
    liveUrl: "https://minho-nim.github.io/snake-race/",
    previewUrl: "https://minho-nim.github.io/snake-race/",
  };
  const [updated] = connectCatalogOnce([saved], storage, "projects");
  assert.equal(updated.githubUrl, "https://github.com/minho-nim/MinSnakey");
  assert.equal(updated.liveUrl, "https://minho-nim.github.io/MinSnakey/");
  assert.deepEqual(updated.workLogs, saved.workLogs);
  const custom = {
    ...saved,
    liveUrl: "https://my-game.example/",
    githubUrl: "https://github.com/me/my-game",
  };
  const [kept] = connectCatalogOnce([custom], storage, "projects");
  assert.equal(kept.liveUrl, custom.liveUrl);
  assert.equal(kept.githubUrl, custom.githubUrl);
});
test("updated public project names and Minially URL keep custom text, IDs and records", () => {
  const stored = catalogProjects()
    .filter((p) =>
      ["proj-minlab-ai-office", "proj-1792978415000", "proj-minially"].includes(
        p.id,
      ),
    )
    .map((p) => ({
      ...p,
      name:
        p.id === "proj-minlab-ai-office"
          ? "MinLab AI Office"
          : p.id === "proj-1792978415000"
            ? "WorthIt"
            : p.name,
      description: "직접 적은 설명",
      workLogs: [
        { id: "keep", date: "2026-10-28", title: "원문", content: "기존 기록" },
      ],
      ...(p.id === "proj-minially"
        ? { liveUrl: "https://minho-nim.github.io/minially/" }
        : {}),
    }));
  const before = JSON.stringify(stored);
  const result = connectCatalogOnce(stored, memoryStorage(), "projects");
  assert.equal(
    result.find((p) => p.id === "proj-minlab-ai-office")!.name,
    "미노피아 (Minoffia)",
  );
  assert.equal(
    result.find((p) => p.id === "proj-1792978415000")!.name,
    "Valumin",
  );
  assert.equal(
    result.find((p) => p.id === "proj-minially")!.liveUrl,
    "https://minially.pages.dev/",
  );
  for (const original of stored) {
    const updated = result.find((p) => p.id === original.id)!;
    assert.equal(updated.description, original.description);
    assert.deepEqual(updated.workLogs, original.workLogs);
    assert.equal(updated.createdAt, original.createdAt);
    assert.equal(updated.updatedAt, original.updatedAt);
  }
  assert.equal(JSON.stringify(stored), before);
  const custom = { ...stored[0], name: "직접 정한 프로젝트 이름" };
  assert.equal(
    connectCatalogOnce([custom], memoryStorage(), "projects").find(
      (p) => p.id === custom.id,
    )!.name,
    custom.name,
  );
});

test("MINIHUB apps retain separate catalog identities and migrate only the old Minially repository", () => {
  const stored = catalog.filter((p) => !["proj-minihub", "proj-minilog", "proj-minoclaw"].includes(p.id)).map((p) =>
    p.id === "proj-minially" ? { ...p, githubUrl: "https://github.com/minho-nim/minially" } : p,
  );
  const result = connectCatalogOnce(stored, memoryStorage(), "projects");
  for (const [id, path, liveUrl] of [
    ["proj-minially", "minially", "https://minially.pages.dev/"],
    ["proj-minihub", "hub", "https://minihub.pages.dev/"],
    ["proj-minoclaw", "minoclaw", "https://minoclaw.pages.dev/try"],
    ["proj-minilog", "mini-log", "https://mini-log.pages.dev/"],
  ]) {
    const matches = result.filter((p) => p.id === id);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].githubUrl, `https://github.com/minho-nim/minihub/tree/main/${path}`);
    assert.equal(matches[0].liveUrl, liveUrl);
  }
  const custom = { ...stored.find((p) => p.id === "proj-minially")!, githubUrl: "https://example.com/custom" };
  assert.equal(connectCatalogOnce([custom], memoryStorage(), "projects").find((p) => p.id === custom.id)!.githubUrl, custom.githubUrl);
});
