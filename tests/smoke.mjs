// chm-studio smoke test: starts the compiled CBE executable, exercises the HTTP API
// and verifies the generated .chm is a readable ZIP archive with the expected manifest.
//
// Run from the chm-studio directory:
//   node tests/smoke.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exe = path.join(root, "chm-studio.exe");
const port = Number(process.env.CHM_STUDIO_PORT || 18790);
const base = `http://127.0.0.1:${port}`;
const tmpRoot = path.join(root, "tests", "tmp");
const initDir = path.join(tmpRoot, "init-pkg");
const repoDir = path.join(tmpRoot, "repo");
const outFile = path.join(repoDir, "hello-package.chm");
const indexFile = path.join(repoDir, "index.json");

if (!fs.existsSync(exe)) {
  console.error(`missing executable: ${exe} (run: chpp cbe chm-studio.chpp -o chm-studio.exe)`);
  process.exit(2);
}
fs.rmSync(tmpRoot, { recursive: true, force: true });
fs.mkdirSync(repoDir, { recursive: true });

const server = spawn(exe, [], {
  cwd: root,
  env: { ...process.env, CHM_STUDIO_PORT: String(port) },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (b) => { serverLog += b.toString(); });
server.stderr.on("data", (b) => { serverLog += b.toString(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(base + "/api/health");
      if (r.ok) return await r.json();
    } catch {}
    await sleep(100);
  }
  throw new Error("server did not start\n" + serverLog);
}
async function post(route, payload) {
  const r = await fetch(base + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return await r.json();
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
try {
  const health = await waitForServer();
  assert(health.ok && health.app === "chm-studio", "health check failed: " + JSON.stringify(health));

  const page = await (await fetch(base + "/")).text();
  assert(page.includes("<title>Chm Studio"), "UI page not served");
  assert(page.includes("app-craft-pro") === false, "unexpected marker");

  const v = await post("/api/validate", { dir: "examples/hello-package" });
  assert(v.ok && v.manifest.name === "hello-package" && v.manifest.version === "0.1.0", "validate failed: " + JSON.stringify(v));
  assert(v.files.includes("chm.json") && v.files.includes("index.chpp"), "file list missing entries");

  const p = await post("/api/pack", { dir: "examples/hello-package", out: outFile });
  assert(p.ok && p.entries === v.files.length && p.bytes > 0 && p.sha256.length === 64, "pack failed: " + JSON.stringify(p));
  assert(fs.existsSync(outFile), "pack output missing");

  const i = await post("/api/inspect", { path: outFile });
  assert(i.ok && i.kind === "archive" && i.entries.length === v.files.length, "inspect failed: " + JSON.stringify(i));
  assert(i.manifest && i.manifest.name === "hello-package", "inspect manifest mismatch");
  assert(i.sha256 === p.sha256, "inspect sha256 mismatch");

  const init = await post("/api/init", { dir: initDir, name: "demo-package", import: "demo_pkg" });
  assert(init.ok && init.manifest.name === "demo-package" && init.manifest.import === "demo_pkg", "init failed: " + JSON.stringify(init));
  assert(fs.existsSync(path.join(initDir, "chm.json")) && fs.existsSync(path.join(initDir, "index.chpp")) && fs.existsSync(path.join(initDir, "README.md")), "init files missing");
  const initManifest = JSON.parse(fs.readFileSync(path.join(initDir, "chm.json"), "utf8"));
  assert(Array.isArray(initManifest.version) && initManifest.version.join(".") === "0.1.0", "init version mismatch");
  const initValidate = await post("/api/validate", { dir: initDir });
  assert(initValidate.ok && initValidate.manifest.name === "demo-package", "init package should validate: " + JSON.stringify(initValidate));
  const initAgain = await post("/api/init", { dir: initDir, name: "demo-package", import: "demo_pkg" });
  assert(initAgain.ok === false && /已存在/.test(initAgain.error || ""), "init must not overwrite chm.json: " + JSON.stringify(initAgain));

  const idx = await post("/api/index", { dir: repoDir, out: indexFile });
  assert(idx.ok && idx.packages.length === 1 && idx.errors.length === 0, "index failed: " + JSON.stringify(idx));
  assert(idx.packages[0].name === "hello-package" && idx.packages[0].import === "hello", "index package mismatch");
  assert(idx.packages[0].version === "0.1.0" && idx.packages[0].sha256 === p.sha256, "index version/hash mismatch");
  assert(fs.existsSync(indexFile), "index output missing");
  const writtenIndex = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  assert(writtenIndex.version === 1 && writtenIndex.packages.length === 1, "index file mismatch");
  fs.writeFileSync(path.join(repoDir, "broken.chm"), "not a zip");
  const idxWithBad = await post("/api/index", { dir: repoDir, out: indexFile });
  assert(idxWithBad.ok && idxWithBad.packages.length === 1 && idxWithBad.errors.length === 1, "invalid chm should be reported: " + JSON.stringify(idxWithBad));

  const bad = await post("/api/validate", { dir: "examples/does-not-exist" });
  assert(bad.ok === false && Array.isArray(bad.errors), "invalid directory should fail");

  console.log("PASS chm-studio smoke: validate/pack/inspect/init/index/health/ui");
  console.log("sha256=" + p.sha256 + " bytes=" + p.bytes + " entries=" + p.entries);
} finally {
  server.kill();
  await sleep(150);
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
}
