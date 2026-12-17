// Generate the release independently of browser storage. Test-only editions
// are supplied through Vite in isolated pages, never through production hooks.
const { loadProjects } = require("tsx/cjs/api").require("../src/utils/storage.ts", __filename);
const edition = () => JSON.parse(JSON.stringify(loadProjects()));

async function fixturePage(page, projects, hash) {
  const dev = process.env.MINLAB_FIXTURE_URL || "http://localhost:3000/";
  await page.route("**/src/utils/storage.ts*", async route => {
    const response = await route.fetch();
    const code = await response.text();
    const header = /function loadProjects\(\)\s*\{/;
    if (!header.test(code)) throw Error("Cannot locate Vite edition loader");
    await route.fulfill({ response, body: code.replace(header, match =>
      match + "return " + JSON.stringify(projects) + ";") });
  });
  await page.goto(dev + "?archive" + hash, { waitUntil: "domcontentloaded" });
  await page.reload({ waitUntil: "domcontentloaded" });
}

async function editorProjects(page) {
  return page.evaluate(async () => {
    const {openEditor, editingProjects} = await import("/src/utils/editorStore.ts");
    const {loadProjects} = await import("/src/utils/storage.ts");
    const published = loadProjects();
    return JSON.parse(JSON.stringify(editingProjects(await openEditor(published), published)));
  });
}
module.exports = { edition, fixturePage, editorProjects };
