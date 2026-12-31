// chm-studio smoke test: starts the CBE executable or interpreter, exercises the HTTP API
// and verifies the generated .chm is a readable ZIP archive with the expected manifest.
// 真会起进程、真会写 tests/tmp，别在同一端口并发跑两份，会互相踢。
//
// Run from the chm-studio directory:
//   node tests/smoke.mjs
//   CHM_STUDIO_MODE=interpreter node tests/smoke.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mode = process.env.CHM_STUDIO_MODE || "cbe";
const exe = process.env.APP_EXE || path.join(root, process.platform === "win32" ? "chm-studio.exe" : "chm-studio");
const chpp = process.env.CHPP || path.resolve(root, "../../chronos/chpp.exe");
const port = Number(process.env.CHM_STUDIO_PORT || 18790);
const base = `http://127.0.0.1:${port}`;
const tmpRoot = path.join(root, "tests", "tmp");
const initDir = path.join(tmpRoot, "init-pkg");
const repoDir = path.join(tmpRoot, "repo");
const outFile = path.join(repoDir, "hello-package.chm");
const indexFile = path.join(repoDir, "index.json");

if (mode === "cbe" && !fs.existsSync(exe)) {
  console.error(`missing executable: ${exe} (run: chpp cbe chm-studio.chpp -o chm-studio.exe)`);
  process.exit(2);
}
if (mode === "interpreter" && !fs.existsSync(chpp)) {
  console.error(`missing chpp: ${chpp}`);
  process.exit(2);
}
fs.rmSync(tmpRoot, { recursive: true, force: true });
fs.mkdirSync(repoDir, { recursive: true });

const server = mode === "interpreter"
  ? spawn(chpp, ["run", path.join(root, "chm-studio.chpp")], {
      cwd: root,
      env: { ...process.env, CHM_STUDIO_PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
    })
  : spawn(exe, [], {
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
function quoteArg(s) {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(s)) return s;
  return '"' + String(s).replace(/"/g, '\\"') + '"';
}
function runCli(args) {
  const cliEnv = { ...process.env };
  if (mode === "interpreter") {
    cliEnv.CHM_STUDIO_ARGS = args.map(quoteArg).join(" ");
    return spawnSync(chpp, ["run", path.join(root, "chm-studio.chpp")], { cwd: root, env: cliEnv, encoding: "utf8" });
  }
  delete cliEnv.CHM_STUDIO_ARGS;
  return spawnSync(exe, args, { cwd: root, env: cliEnv, encoding: "utf8" });
}
try {
  const health = await waitForServer();
  assert(health.ok && health.app === "chm-studio", "health check failed: " + JSON.stringify(health));
  assert(health.version === "0.7.0", "version mismatch: " + health.version);

  const page = await (await fetch(base + "/")).text();
  assert(page.includes("<title>Chm Studio"), "UI page not served");
  assert(page.includes("app-craft-pro") === false, "unexpected marker");
  assert(page.includes('data-mode="init"') && page.includes('data-mode="index"'), "UI missing init/index modes");
  assert(page.includes("初始化包") && page.includes("生成索引"), "UI missing init/index labels");
  assert(page.includes('id="sumsInput"') && page.includes("SHA256SUMS"), "UI missing sums option");
  const applePage = fs.readFileSync(path.join(root, "ui/apple/index.html"), "utf8");
  assert(applePage.includes('data-mode="init"') && applePage.includes('data-mode="index"'), "Apple UI missing init/index modes");
  assert(applePage.includes('id="nameInput"') && applePage.includes('id="importInput"'), "Apple UI missing init fields");
  assert(applePage.includes("/api/init") && applePage.includes("/api/index"), "Apple UI missing init/index handlers");
  assert(applePage.includes("初始化包") && applePage.includes("生成索引"), "Apple UI missing init/index labels");
  assert(applePage.includes('id="sumsInput"') && applePage.includes("SHA256SUMS"), "Apple UI missing sums option");

  const v = await post("/api/validate", { dir: "examples/hello-package" });
  assert(v.ok && v.manifest.name === "hello-package" && v.manifest.version === "0.1.0", "validate failed: " + JSON.stringify(v));
  assert(v.files.includes("chm.json") && v.files.includes("index.chpp"), "file list missing entries");
  assert(Array.isArray(v.manifest.changelog) && v.manifest.changelog.length === 1 && v.manifest.changelog[0] === "Initial hello package release.",
    "validate changelog mismatch: " + JSON.stringify(v.manifest.changelog));

  const p = await post("/api/pack", { dir: "examples/hello-package", out: outFile });
  assert(p.ok && p.entries === v.files.length && p.bytes > 0 && p.sha256.length === 64, "pack failed: " + JSON.stringify(p));
  assert(fs.existsSync(outFile), "pack output missing");

  const i = await post("/api/inspect", { path: outFile });
  assert(i.ok && i.kind === "archive" && i.entries.length === v.files.length, "inspect failed: " + JSON.stringify(i));
  assert(i.manifest && i.manifest.name === "hello-package", "inspect manifest mismatch");
  assert(Array.isArray(i.manifest.changelog) && i.manifest.changelog[0] === "Initial hello package release.", "inspect changelog mismatch: " + JSON.stringify(i.manifest.changelog));
  assert(i.sha256 === p.sha256, "inspect sha256 mismatch");

  const sumsPack = await post("/api/pack", { dir: "examples/hello-package", out: outFile, sums: true });
  assert(sumsPack.ok && sumsPack.sums && sumsPack.sums.sha256 === p.sha256, "pack with sums failed: " + JSON.stringify(sumsPack));
  const sumsFile = path.join(repoDir, "SHA256SUMS");
  assert(fs.existsSync(sumsFile), "SHA256SUMS missing");
  assert(fs.readFileSync(sumsFile, "utf8").includes(p.sha256 + "  hello-package.chm"), "SHA256SUMS content mismatch");
  fs.appendFileSync(sumsFile, "a".repeat(64) + "  other.chm\n");
  const sumsAgain = await post("/api/pack", { dir: "examples/hello-package", out: outFile, sums: true });
  assert(sumsAgain.ok && fs.readFileSync(sumsFile, "utf8").includes("a".repeat(64) + "  other.chm"), "SHA256SUMS merge failed");
  const verifySums = await post("/api/verify-sums", { path: outFile });
  assert(verifySums.ok && verifySums.match === true && verifySums.actual === p.sha256, "verify-sums failed: " + JSON.stringify(verifySums));
  const badSums = path.join(repoDir, "bad-sums");
  fs.writeFileSync(badSums, "0".repeat(64) + "  hello-package.chm\n");
  const verifyBad = await post("/api/verify-sums", { path: outFile, sums: badSums });
  assert(verifyBad.ok === false && /不匹配/.test(verifyBad.error || ""), "verify-sums mismatch should fail: " + JSON.stringify(verifyBad));
  const verifyMissing = await post("/api/verify-sums", { path: outFile, sums: path.join(repoDir, "no-such-sums") });
  assert(verifyMissing.ok === false && /SHA256SUMS/.test(verifyMissing.error || ""), "verify-sums missing file should fail: " + JSON.stringify(verifyMissing));

  const init = await post("/api/init", { dir: initDir, name: "demo-package", import: "demo_pkg" });
  assert(init.ok && init.manifest.name === "demo-package" && init.manifest.import === "demo_pkg", "init failed: " + JSON.stringify(init));
  assert(fs.existsSync(path.join(initDir, "chm.json")) && fs.existsSync(path.join(initDir, "index.chpp")) && fs.existsSync(path.join(initDir, "README.md")), "init files missing");
  const initManifest = JSON.parse(fs.readFileSync(path.join(initDir, "chm.json"), "utf8"));
  assert(Array.isArray(initManifest.version) && initManifest.version.join(".") === "0.1.0", "init version mismatch");
  assert(Array.isArray(initManifest.changelog) && initManifest.changelog[0] === "Initial release.", "init changelog template mismatch: " + JSON.stringify(initManifest.changelog));
  const initValidate = await post("/api/validate", { dir: initDir });
  assert(initValidate.ok && initValidate.manifest.name === "demo-package", "init package should validate: " + JSON.stringify(initValidate));
  assert(Array.isArray(initValidate.manifest.changelog) && initValidate.manifest.changelog[0] === "Initial release.", "init validate changelog mismatch: " + JSON.stringify(initValidate.manifest.changelog));
  const initAgain = await post("/api/init", { dir: initDir, name: "demo-package", import: "demo_pkg" });
  assert(initAgain.ok === false && /已存在/.test(initAgain.error || ""), "init must not overwrite chm.json: " + JSON.stringify(initAgain));

  const idx = await post("/api/index", { dir: repoDir, out: indexFile });
  assert(idx.ok && idx.packages.length === 1 && idx.errors.length === 0, "index failed: " + JSON.stringify(idx));
  assert(idx.packages[0].name === "hello-package" && idx.packages[0].import === "hello", "index package mismatch");
  assert(idx.packages[0].version === "0.1.0" && idx.packages[0].sha256 === p.sha256, "index version/hash mismatch");
  assert(Array.isArray(idx.packages[0].changelog) && idx.packages[0].changelog[0] === "Initial hello package release.",
    "index changelog mismatch: " + JSON.stringify(idx.packages[0].changelog));
  assert(fs.existsSync(indexFile), "index output missing");
  const writtenIndex = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  assert(writtenIndex.version === 1 && writtenIndex.packages.length === 1, "index file mismatch");
  fs.writeFileSync(path.join(repoDir, "broken.chm"), "not a zip");
  const idxWithBad = await post("/api/index", { dir: repoDir, out: indexFile });
  assert(idxWithBad.ok && idxWithBad.packages.length === 1 && idxWithBad.errors.length === 1, "invalid chm should be reported: " + JSON.stringify(idxWithBad));

  const bad = await post("/api/validate", { dir: "examples/does-not-exist" });
  assert(bad.ok === false && Array.isArray(bad.errors), "invalid directory should fail");

  // Optional changelog field: string or string array; invalid shapes must fail validation.
  const badChangelogDir = path.join(tmpRoot, "bad-changelog");
  fs.mkdirSync(badChangelogDir, { recursive: true });
  fs.writeFileSync(path.join(badChangelogDir, "index.chpp"), "fn hello() { return 1 }\n");
  fs.writeFileSync(path.join(badChangelogDir, "chm.json"), JSON.stringify({
    name: "bad-changelog", import: "bad_changelog", version: [0, 1, 0], main: "index.chpp", changelog: 42,
  }, null, 2));
  const badChangelogType = await post("/api/validate", { dir: badChangelogDir });
  assert(badChangelogType.ok === false && badChangelogType.errors.some((e) => e.includes("changelog") && e.includes("string or an array of strings")),
    "invalid changelog type should fail validation: " + JSON.stringify(badChangelogType));
  fs.writeFileSync(path.join(badChangelogDir, "chm.json"), JSON.stringify({
    name: "bad-changelog", import: "bad_changelog", version: [0, 1, 0], main: "index.chpp", changelog: ["", "line"],
  }, null, 2));
  const badChangelogEntry = await post("/api/validate", { dir: badChangelogDir });
  assert(badChangelogEntry.ok === false && badChangelogEntry.errors.some((e) => e.includes("changelog") && e.includes("empty or non-string entry")),
    "empty changelog entry should fail validation: " + JSON.stringify(badChangelogEntry));

  // CLI entrypoints: validate / pack / inspect / init / index, version/help and errors.
  // 解释器模式下 spawnSync 不会把参数塞给脚本，只能靠 CHM_STUDIO_ARGS，真他娘的绕。
  const cliChm = path.join(tmpRoot, "cli-pkg.chm");
  const cliInitDir = path.join(tmpRoot, "cli-init-pkg");
  const cliRepo = path.join(tmpRoot, "cli-repo");
  const cliIndex = path.join(cliRepo, "cli-index.json");
  fs.mkdirSync(cliRepo, { recursive: true });
  let cli = runCli(["--version"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("chm-studio 0.7.0"), "CLI --version failed: " + JSON.stringify(cli));
  cli = runCli(["--help"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("chm-studio validate") && (cli.stdout || "").includes("CHM_STUDIO_ARGS"), "CLI --help failed: " + JSON.stringify(cli));
  cli = runCli(["validate", "examples/hello-package"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("校验通过") && (cli.stdout || "").includes("hello-package") && (cli.stdout || "").includes("文件:"), "CLI validate failed: " + JSON.stringify(cli));
  cli = runCli(["validate", path.join(tmpRoot, "no-such-pkg")]);
  assert(cli.status !== 0 && ((cli.stdout || "") + (cli.stderr || "")).includes("目录不存在"), "CLI validate missing dir should fail: " + JSON.stringify(cli));
  cli = runCli(["pack", "examples/hello-package", "--out", cliChm]);
  assert(cli.status === 0 && (cli.stdout || "").includes("已打包") && (cli.stdout || "").includes(p.sha256), "CLI pack failed: " + JSON.stringify(cli));
  assert(fs.existsSync(cliChm), "CLI pack output missing");
  cli = runCli(["pack", "examples/hello-package", "--out", cliChm, "--sums"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("SHA256SUMS"), "CLI pack --sums failed: " + JSON.stringify(cli));
  const cliSums = path.join(tmpRoot, "SHA256SUMS");
  assert(fs.existsSync(cliSums), "CLI SHA256SUMS missing");
  cli = runCli(["verify-sums", cliChm]);
  assert(cli.status === 0 && (cli.stdout || "").includes("校验通过"), "CLI verify-sums failed: " + JSON.stringify(cli));
  const customSums = path.join(tmpRoot, "custom-sums");
  fs.writeFileSync(customSums, p.sha256 + "  cli-pkg.chm\n");
  cli = runCli(["verify-sums", cliChm, "--sums-path", customSums]);
  assert(cli.status === 0 && (cli.stdout || "").includes("校验通过"), "CLI verify-sums --sums-path failed: " + JSON.stringify(cli));
  fs.writeFileSync(cliSums, "0".repeat(64) + "  cli-pkg.chm\n");
  cli = runCli(["verify-sums", cliChm]);
  assert(cli.status !== 0 && ((cli.stdout || "") + (cli.stderr || "")).includes("不匹配"), "CLI verify-sums mismatch should fail: " + JSON.stringify(cli));
  cli = runCli(["inspect", cliChm]);
  assert(cli.status === 0 && (cli.stdout || "").includes("检查通过") && (cli.stdout || "").includes("hello-package") && (cli.stdout || "").includes("条目:"), "CLI inspect failed: " + JSON.stringify(cli));
  cli = runCli(["inspect", path.join(tmpRoot, "no-such.chm")]);
  assert(cli.status !== 0 && ((cli.stdout || "") + (cli.stderr || "")).includes("路径不存在"), "CLI inspect missing path should fail: " + JSON.stringify(cli));
  cli = runCli(["init", cliInitDir, "--name", "cli-package", "--import", "cli_pkg"]);
  assert(cli.status === 0 && (cli.stdout || "").includes("已初始化") && (cli.stdout || "").includes("cli-package"), "CLI init failed: " + JSON.stringify(cli));
  assert(fs.existsSync(path.join(cliInitDir, "chm.json")) && fs.existsSync(path.join(cliInitDir, "index.chpp")) && fs.existsSync(path.join(cliInitDir, "README.md")), "CLI init files missing");
  cli = runCli(["init", cliInitDir, "--name", "cli-package", "--import", "cli_pkg"]);
  assert(cli.status !== 0 && ((cli.stdout || "") + (cli.stderr || "")).includes("已存在"), "CLI init must not overwrite: " + JSON.stringify(cli));
  fs.copyFileSync(cliChm, path.join(cliRepo, "cli-pkg.chm"));
  cli = runCli(["index", cliRepo, "--out", cliIndex]);
  assert(cli.status === 0 && (cli.stdout || "").includes("已生成索引") && (cli.stdout || "").includes("包: 1 个") && (cli.stdout || "").includes("hello-package"), "CLI index failed: " + JSON.stringify(cli));
  assert(fs.existsSync(cliIndex), "CLI index output missing");
  fs.writeFileSync(path.join(cliRepo, "broken.chm"), "not a zip");
  cli = runCli(["index", cliRepo, "--out", cliIndex]);
  assert(cli.status !== 0 && (cli.stdout || "").includes("错误:") && (cli.stdout || "").includes("broken.chm"), "CLI index with broken chm should report errors: " + JSON.stringify(cli));
  assert(fs.existsSync(cliIndex), "CLI index output should still be written with errors");
  cli = runCli(["--nope"]);
  assert(cli.status !== 0 && ((cli.stdout || "") + (cli.stderr || "")).includes("未知选项"), "CLI unknown option should fail: " + JSON.stringify(cli));
  cli = runCli(["nope"]);
  assert(cli.status !== 0, "CLI unknown command should fail: " + JSON.stringify(cli));
  cli = runCli(["validate"]);
  assert(cli.status !== 0, "CLI validate without dir should fail: " + JSON.stringify(cli));

  console.log(`PASS chm-studio smoke [${mode}]: validate/changelog/pack+sums/inspect/verify-sums/init/index/health/ui/cli`);
  console.log("sha256=" + p.sha256 + " bytes=" + p.bytes + " entries=" + p.entries);
} finally {
  server.kill();
  await sleep(150);
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
}
