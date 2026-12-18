import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readProjectFile = (relativePath) =>
  readFile(path.join(projectRoot, relativePath), "utf8");

const [indexHtml, entryScript, crystalSolids, tenWorlds, crystalCss, polishCss] =
  await Promise.all([
    readProjectFile("index.html"),
    readProjectFile("script.js"),
    readProjectFile("desi-crystal-solids.js"),
    readProjectFile("desi-ten-worlds.js"),
    readProjectFile("desi-crystal-cinema.css"),
    readProjectFile("desi-portfolio-polish.css"),
  ]);

test("index exposes portfolio metadata and semantic landmarks", () => {
  assert.match(indexHtml, /<html\s+lang=["']zh-Hant["']/i);
  assert.match(
    indexHtml,
    /<link\s+rel=["']canonical["']\s+href=["']https:\/\/xieyaozhong\.github\.io\/DESI\/["']/i,
  );
  assert.match(
    indexHtml,
    /<meta\s+property=["']og:image["']\s+content=["']https:\/\/xieyaozhong\.github\.io\/DESI\/og-preview\.png["']/i,
  );
  assert.match(indexHtml, /<a\b[^>]*class=["'][^"']*skip-link[^"']*["'][^>]*href=["']#main["']/i);
  assert.match(indexHtml, /<main\s+id=["']main["']/i);
  assert.match(indexHtml, /<section\s+id=["']system-note["']/i);
  assert.match(indexHtml, /href=["']https:\/\/github\.com\/xieyaozhong\/DESI["']/i);
});

test("every local stylesheet, script, icon, manifest, and preview referenced by index exists", async () => {
  const localReferences = [...indexHtml.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi)]
    .map((match) => match[1])
    .filter((reference) =>
      !reference.startsWith("#") &&
      !reference.startsWith("http://") &&
      !reference.startsWith("https://") &&
      !reference.startsWith("mailto:") &&
      !reference.startsWith("tel:") &&
      !reference.startsWith("data:"),
    )
    .map((reference) => decodeURIComponent(reference.split(/[?#]/, 1)[0]))
    .filter(Boolean);

  assert.ok(localReferences.length >= 8, "expected the entry document to reference its local asset set");

  for (const reference of new Set(localReferences)) {
    const relativePath = reference.replace(/^\.\//, "").replace(/^\//, "");
    await assert.doesNotReject(
      access(path.join(projectRoot, relativePath)),
      `missing local asset referenced by index.html: ${reference}`,
    );
  }
});

test("active entry pipeline uses one portfolio-r17 cache version", async () => {
  const entryFiles = [
    ["index.html", indexHtml],
    ["script.js", entryScript],
    ["desi-director-v4.js", await readProjectFile("desi-director-v4.js")],
    ["desi-director-v6.js", await readProjectFile("desi-director-v6.js")],
  ];
  const versions = entryFiles.flatMap(([, source]) =>
    [...source.matchAll(/20260809-portfolio-r\d+/g)].map((match) => match[0]),
  );

  assert.ok(versions.length >= 10, "expected versioned CSS and JavaScript entry assets");
  assert.deepEqual([...new Set(versions)], ["20260809-portfolio-r18"]);

  for (const [name, source] of entryFiles) {
    assert.doesNotMatch(source, /portfolio-r(?:11|12|13|14|15|16)\b/, `${name} contains a stale pre-r17 entry reference`);
  }
});

function readPointArray(source, constantName) {
  const block = source.match(new RegExp(`const\\s+${constantName}\\s*=\\s*\\[([\\s\\S]*?)\\n\\s*\\];`));
  assert.ok(block, `could not find ${constantName}`);
  const points = [...block[1].matchAll(/\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]/g)]
    .map((match) => [Number(match[1]), Number(match[2])]);
  assert.ok(points.length > 2, `${constantName} must be a polygon`);
  return points;
}

function polygonArea(points) {
  return Math.abs(points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point[0] * next[1] - next[0] * point[1];
  }, 0)) / 2;
}

test("one batch of 24 shards forms ten closed, outward-facing solids", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(crystalSolids, sandbox);
  const { buildSolids, SHARD_COUNT, assign } = sandbox.window.DesiCrystalSolids;
  assert.equal(SHARD_COUNT, 24);
  const solids = buildSolids();
  const shapes = ["wave", "orbit", "spiral", "fractal", "modular", "fourier", "lorenz", "cellular", "ulam", "rose"];
  assert.deepEqual(Object.keys(solids).sort(), [...shapes].sort());
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const shape of shapes) {
    const { tris, zh, en } = solids[shape];
    assert.ok(zh && en, `${shape} needs a display name`);
    assert.equal(tris.length, SHARD_COUNT, `${shape} must use every shard exactly once`);
    let volume = 0;
    const areaVector = [0, 0, 0];
    for (const tri of tris) {
      const doubled = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]));
      assert.ok(Math.hypot(...doubled) / 2 > 0.05, `${shape} has a degenerate shard`);
      volume += dot(tri[0], cross(tri[1], tri[2])) / 6;
      areaVector[0] += doubled[0];
      areaVector[1] += doubled[1];
      areaVector[2] += doubled[2];
    }
    assert.ok(volume > 0.2, `${shape} must be oriented outward (volume ${volume})`);
    // A closed, consistently oriented surface has area vectors that cancel out.
    assert.ok(Math.hypot(...areaVector) < 1e-9, `${shape} is not a closed surface`);
  }
  assert.deepEqual([...assign([[4, 1, 3], [2, 0, 5], [3, 2, 2]])], [1, 0, 2]);
  assert.match(crystalSolids, /new CustomEvent\(["']crystal:assembled["']/);
});

test("interactive crystal controls expose state and reduced-motion fallbacks", () => {
  assert.match(indexHtml, /id=["']crystal-draw-announcement["'][^>]*aria-live=["']polite["']/i);
  assert.match(indexHtml, /id=["']motion-toggle["'][^>]*aria-pressed=["']false["']/i);
  assert.match(tenWorlds, /setAttribute\(["']role["'],\s*["']group["']\)/);
  assert.match(tenWorlds, /setAttribute\(["']aria-pressed["']/);
  assert.match(tenWorlds, /setAttribute\(["']aria-current["']/);
  assert.match(crystalSolids, /matchMedia\(["']\(prefers-reduced-motion: reduce\)["']\)/);
  assert.match(crystalCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(polishCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test("crystal themes use internal facets and wait for a physical lock to reveal", () => {
  assert.match(tenWorlds, /const\s+FACET_PRESETS\s*=\s*\{/);
  assert.match(tenWorlds, /dataset\.topicState\s*=\s*["']sealed["']/);
  assert.match(tenWorlds, /passage\.style\.setProperty\(["']--crystal-rgb["']/);
  assert.match(tenWorlds, /addEventListener\(["']crystal:assembled["'],\s*revealCrystalTopic\)/);
  assert.match(crystalCss, /\[data-topic-state=["']sealed["']\]/);
  assert.match(crystalCss, /crystal-lock-pulse/);
  assert.match(crystalCss, /crystal-glint-sweep/);
  assert.match(crystalCss, /#crystal-theme-rail:hover/);
  assert.match(polishCss, /body\.motion-paused \.hero-copy/);
});

test("entry modules are preloaded so they download in parallel with script.js", () => {
  const imported = [...entryScript.matchAll(/loadModule\(\s*["']\.\/([^"'?]+\.js)\?v=[^"']+["']/g)].map((match) => match[1]);
  assert.ok(imported.length >= 5, "expected script.js to load the scene modules");
  for (const file of imported) {
    assert.match(
      indexHtml,
      new RegExp(`<link\\s+rel=["']modulepreload["']\\s+href=["']\\./${file.replace(/[.]/g, "\\.")}\\?v=20260809-portfolio-r18["']`),
      `${file} should be modulepreloaded with the same versioned URL script.js imports`,
    );
  }
});

test("render loops stay cheap: cached style writes, capped WebGL, worker fractal", async () => {
  const [directorV4, directorV6] = await Promise.all([
    readProjectFile("desi-director-v4.js"),
    readProjectFile("desi-director-v6.js"),
  ]);
  for (const [name, source] of [["desi-director-v4.js", directorV4], ["desi-director-v6.js", directorV6]]) {
    assert.match(source, /const setVar = \(element, name, value\)/, `${name} should cache custom-property writes`);
    assert.doesNotMatch(source, /root\.style\.setProperty\(/, `${name} should not write root properties every frame`);
  }
  assert.match(directorV4, /GL_FRAME_INTERVAL\s*=\s*1000 \/ 30/);
  assert.match(directorV4, /uniform vec3 uGrade;/);
  assert.doesNotMatch(directorV6, /canvas\.style\.filter\s*=/, "the colour grade belongs in the shader, not a per-frame CSS filter");
  assert.match(directorV6, /const settled =/, "the v6 loop should sleep once motion has settled");
  assert.match(tenWorlds, /function createFractalWorker\(\)/);
  assert.match(tenWorlds, /new Worker\(url\)/);
  assert.match(polishCss, /body\.desi-v6-cinema \.lab-panel,[\s\S]*?filter:\s*none !important/);
});
