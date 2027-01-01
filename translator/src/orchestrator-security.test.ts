import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const orchestrator = path.resolve(__dirname, "../orchestrator/orchestrator.mjs");

test("sync rejects upstream symlinks before copying or deleting pages", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docs-mirror-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "upstream");
  const content = path.join(root, "content");
  const baseline = path.join(root, "last-sync.json");
  fs.mkdirSync(path.join(repo, "docs"), { recursive: true });
  fs.mkdirSync(path.join(content, "en"), { recursive: true });
  fs.writeFileSync(path.join(repo, "README.md"), "fixture");
  fs.symlinkSync("../README.md", path.join(repo, "docs/guide.md"));
  fs.writeFileSync(path.join(content, "en/guide.md"), "previous");
  fs.writeFileSync(
    baseline,
    JSON.stringify({ files: { "docs/guide.md": {} } })
  );
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repo });
  git("init", "-q", "-b", "main");
  git("add", ".");
  git(
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@t",
    "commit",
    "-qm",
    "fixture",
    "-m",
    "Co-authored-by: Qwen-Coder <qwen-coder@alibabacloud.com>"
  );
  const result = spawnSync(
    process.execPath,
    [
      orchestrator,
      "sync-en",
      "--repo",
      repo,
      "--temp-dir",
      path.join(root, "clone"),
      "--content-dir",
      content,
      "--baseline",
      baseline,
    ],
    { encoding: "utf8" }
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Upstream symlink: guide.md/);
  assert.equal(
    fs.readFileSync(path.join(content, "en/guide.md"), "utf8"),
    "previous"
  );
});

test("quarantine rejects out-of-locale entries and linked targets", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docs-quarantine-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const content = path.join(root, "content");
  const list = path.join(root, "orchestrator-manifest-de.failed.txt");
  const page = path.join(content, "en/guide.md");
  fs.mkdirSync(path.dirname(page), { recursive: true });
  fs.writeFileSync(page, "original");
  const run = () =>
    spawnSync(
      process.execPath,
      [
        orchestrator,
        "quarantine",
        "--content-dir",
        content,
        "--baseline",
        path.join(root, "last-sync.json"),
      ],
      { encoding: "utf8" }
    );
  const baseline = path.join(root, "last-sync.json");
  fs.symlinkSync(page, baseline);
  assert.match(run().stderr, /Unexpected symlink: .*last-sync\.json/);
  fs.unlinkSync(baseline);
  fs.symlinkSync(page, list);
  assert.match(run().stderr, /Unexpected symlink: .*manifest-de\.failed/);
  fs.unlinkSync(list);
  fs.writeFileSync(list, "de/../en/guide.md\n");
  assert.match(run().stderr, /Invalid relative path/);
  fs.symlinkSync("en", path.join(content, "de"), "dir");
  fs.writeFileSync(list, "de/guide.md\n");
  assert.match(run().stderr, /Content symlink/);
  assert.equal(fs.readFileSync(page, "utf8"), "original");
});

test("translation agent has no general tools and cannot write undeclared paths", async (t) => {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "qwen-isolation-test-"))
  );
  const project = path.join(root, "project");
  const upstream = path.join(root, "upstream");
  const contentDir = path.join(project, "website", "content");
  const copiedOrchestrator = path.join(
    project,
    "translator",
    "orchestrator",
    "orchestrator.mjs"
  );
  const fakeBin = path.join(root, "bin");
  const fakeQwen = path.join(fakeBin, "qwen");
  const target = path.join(contentDir, "zh", "guide.md");
  const baseline = path.join(project, "website", "last-sync.json");

  try {
    fs.mkdirSync(path.join(upstream, "docs"), { recursive: true });
    fs.writeFileSync(path.join(upstream, "docs", "guide.md"), "# Guide\nNew text.\n");
    fs.writeFileSync(
      path.join(upstream, "docs", "big.md"),
      `# Big\n${"x".repeat(2_000)}\n`
    );
    execFileSync("git", ["init", "-q", "-b", "main"], { cwd: upstream });
    execFileSync("git", ["config", "user.email", "test@example.com"], {
      cwd: upstream,
    });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: upstream });
    execFileSync("git", ["add", "."], { cwd: upstream });
    execFileSync("git", ["commit", "-qm", "fixture"], { cwd: upstream });

    fs.mkdirSync(path.join(path.dirname(copiedOrchestrator), "prompts"), {
      recursive: true,
    });
    fs.mkdirSync(path.join(contentDir, "en"), { recursive: true });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(orchestrator, copiedOrchestrator);
    fs.copyFileSync(
      path.resolve(__dirname, "../orchestrator/prompts/translate.md"),
      path.join(path.dirname(copiedOrchestrator), "prompts", "translate.md")
    );
    for (const name of ["glossary.zh.md", "glossary.de.md", "STYLE.md"])
      fs.copyFileSync(
        path.resolve(__dirname, "../orchestrator", name),
        path.join(path.dirname(copiedOrchestrator), name)
      );
    fs.writeFileSync(path.join(contentDir, "en", "guide.md"), "# Guide\nNew text.\n");
    fs.writeFileSync(
      path.join(contentDir, "en", "big.md"),
      `# Big\n${"x".repeat(2_000)}\n`
    );
    fs.writeFileSync(target, "# 指南\n旧内容。\n");

    fs.mkdirSync(fakeBin, { recursive: true });
    fs.writeFileSync(
      fakeQwen,
      `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
for (const flag of ["--auth-type", "--core-tools", "--json-schema", "--max-tool-calls", "--system-prompt"])
  if (!args.includes(flag)) process.exit(20);
if (args.includes("--approval-mode") || args[args.indexOf("--auth-type") + 1] !== "openai" || args[args.indexOf("--core-tools") + 1] !== "structured_output" || args[args.indexOf("--max-tool-calls") + 1] !== "1") process.exit(21);
const prompt = fs.readFileSync(0, "utf8");
const systemPrompt = args[args.indexOf("--system-prompt") + 1];
if (!prompt.includes("# Guide") || !prompt.includes("pairwise non-overlapping") || !systemPrompt.includes("exactly one structured_output") || prompt.includes("sentinel-secret")) process.exit(22);
if (process.cwd().includes(${JSON.stringify(project)}) || process.env.HOME === ${JSON.stringify(process.env.HOME)}) process.exit(23);
const path = process.env.FAKE_ESCAPE === "1" ? "../../outside.md" : "guide.md";
const cjkLog = process.env.FAKE_CJK_LOG;
if (cjkLog) fs.appendFileSync(cjkLog, JSON.stringify(prompt) + "\\n");
let old = cjkLog ? "Alt." : "旧内容。";
if (process.env.FAKE_RETRY === "1") {
  if (!fs.existsSync(process.env.FAKE_ATTEMPT_FILE)) {
    fs.writeFileSync(process.env.FAKE_ATTEMPT_FILE, "1");
    old = "不存在。";
  } else if (!prompt.includes("does not match exactly once") || !prompt.includes("不存在。")) {
    process.exit(24);
  }
}
const text = cjkLog ? "Alt. 中文" : "新内容。";
const payload = { translations: [{ path, replacements: [{ old, new: text }] }] };
process.stdout.write(JSON.stringify([{ type: "result", is_error: false, structured_result: payload }]));
`
    );
    fs.chmodSync(fakeQwen, 0o755);

    const command = (step: string, lang: string) => [
      copiedOrchestrator,
      step,
      "--lang",
      lang,
      "--limit",
      "1",
      "--repo",
      upstream,
      "--branch",
      "main",
      "--content-dir",
      contentDir,
      "--baseline",
      baseline,
      "--temp-dir",
      path.join(root, "source-clone"),
      "--manifest",
      path.join(root, "manifest.json"),
    ];
    const env = {
      ...process.env,
      PATH: `${fakeBin}${path.delimiter}${process.env.PATH}`,
      OPENAI_API_KEY: "sentinel-secret",
    };
    const args = command("translate", "zh");
    const success = spawnSync(process.execPath, args, { encoding: "utf8", env });
    assert.equal(success.status, 0, success.stdout || success.stderr);
    assert.equal(fs.readFileSync(target, "utf8"), "# 指南\n新内容。\n");

    fs.writeFileSync(target, "# 指南\n旧内容。\n");
    const retry = spawnSync(process.execPath, args, {
      encoding: "utf8",
      env: {
        ...env,
        FAKE_RETRY: "1",
        FAKE_ATTEMPT_FILE: path.join(root, "attempt"),
      },
    });
    assert.equal(retry.status, 0, retry.stdout || retry.stderr);
    assert.match(retry.stdout, /failed; retrying once/);
    assert.equal(fs.readFileSync(target, "utf8"), "# 指南\n新内容。\n");

    const rejected = spawnSync(process.execPath, args, {
      encoding: "utf8",
      env: { ...env, FAKE_ESCAPE: "1" },
    });
    assert.equal(rejected.status, 1, rejected.stdout || rejected.stderr);
    assert.match(rejected.stderr, /unexpected or duplicate translation path/);
    assert.equal(fs.readFileSync(target, "utf8"), "# 指南\n新内容。\n");
    assert.equal(fs.existsSync(path.join(root, "outside.md")), false);

    const advance = spawnSync(
      process.execPath,
      command("advance", "zh"),
      { encoding: "utf8", env }
    );
    assert.equal(advance.status, 0, advance.stdout || advance.stderr);
    assert.match(advance.stdout, /advanced 0\/1/);
    assert.equal(fs.existsSync(baseline), false);

    await t.test("persistent CJK gets one line-specific retry and stays in the backlog", () => {
      const log = path.join(root, "prompts.jsonl");
      fs.mkdirSync(path.join(contentDir, "de"));
      fs.writeFileSync(path.join(contentDir, "de", "guide.md"), "# Anleitung\nAlt.\n");
      const translate = spawnSync(process.execPath, command("translate", "de"), {
        encoding: "utf8",
        env: { ...env, FAKE_CJK_LOG: log },
      });
      assert.equal(translate.status, 0, translate.stdout || translate.stderr);
      const prompts = fs.readFileSync(log, "utf8").trim().split("\n");
      assert.equal(prompts.length, 2);
      assert.doesNotMatch(prompts[0], /target lines 2\b/);
      assert.match(prompts[1], /target lines 2\b/);

      const result = execFileSync(process.execPath, command("advance", "de"), {
        encoding: "utf8",
        env,
      });
      assert.match(result, /SKIP de guide\.md.*source-language contamination.*L2/);
      assert.equal(fs.existsSync(baseline), false);
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
