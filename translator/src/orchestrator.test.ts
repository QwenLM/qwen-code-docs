import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const orchestrator = path.resolve(__dirname, "../orchestrator/orchestrator.mjs");

test("self-heals a stray target-only frontmatter opener", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-orchestrator-test-"));
  const contentDir = path.join(root, "content");
  const manifest = path.join(root, "manifest.json");

  try {
    fs.mkdirSync(path.join(contentDir, "en"), { recursive: true });
    fs.mkdirSync(path.join(contentDir, "zh"), { recursive: true });
    fs.writeFileSync(path.join(contentDir, "en", "commands.md"), "# Commands\n");
    fs.writeFileSync(
      path.join(contentDir, "zh", "commands.md"),
      "---\n\n# 命令\n"
    );
    fs.writeFileSync(
      manifest,
      JSON.stringify({ createdAt: 0, files: ["docs/commands.md"] })
    );

    const result = spawnSync(
      process.execPath,
      [
        orchestrator,
        "verify",
        "--lang",
        "zh",
        "--content-dir",
        contentDir,
        "--manifest",
        manifest,
      ],
      { encoding: "utf8" }
    );

    assert.equal(result.status, 0, result.stdout || result.stderr);
    assert.match(result.stdout, /PASS zh commands\.md/);
    assert.equal(
      fs.readFileSync(path.join(contentDir, "zh", "commands.md"), "utf8"),
      "# 命令\n"
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("self-heals closed target-only frontmatter without refreshing a stale file", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-orchestrator-test-"));
  const contentDir = path.join(root, "content");
  const manifest = path.join(root, "manifest.json");
  const target = path.join(contentDir, "zh", "commands.md");

  try {
    fs.mkdirSync(path.join(contentDir, "en"), { recursive: true });
    fs.mkdirSync(path.join(contentDir, "zh"), { recursive: true });
    fs.writeFileSync(path.join(contentDir, "en", "commands.md"), "# Commands\n");
    fs.writeFileSync(target, "---\ntitle: Commands\n---\n# 命令\n");
    const stale = new Date("2000-01-01T00:00:00Z");
    fs.utimesSync(target, stale, stale);
    fs.writeFileSync(
      manifest,
      JSON.stringify({ createdAt: Date.now(), files: ["docs/commands.md"] })
    );

    const verify = () =>
      spawnSync(
        process.execPath,
        [
          orchestrator,
          "verify",
          "--lang",
          "zh",
          "--content-dir",
          contentDir,
          "--manifest",
          manifest,
        ],
        { encoding: "utf8" }
      );

    for (let i = 0; i < 2; i++) {
      const result = verify();
      assert.equal(result.status, 1, result.stdout || result.stderr);
      assert.match(result.stdout, /target not touched this session/);
    }
    assert.equal(fs.readFileSync(target, "utf8"), "# 命令\n");
    assert.equal(fs.statSync(target).mtimeMs, stale.getTime());

    fs.utimesSync(target, new Date(), new Date());
    const result = verify();
    assert.equal(result.status, 0, result.stdout || result.stderr);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("quarantine separates unwritten files from rejected translations", () => {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "qwen-quarantine-test-")),
  );
  const contentDir = path.join(root, "website", "content");
  const copiedOrchestrator = path.join(
    root,
    "translator",
    "orchestrator",
    "orchestrator.mjs",
  );

  try {
    fs.mkdirSync(path.dirname(copiedOrchestrator), { recursive: true });
    fs.mkdirSync(path.join(contentDir, "en"), { recursive: true });
    fs.mkdirSync(path.join(contentDir, "zh"), { recursive: true });
    fs.copyFileSync(orchestrator, copiedOrchestrator);
    fs.writeFileSync(
      path.join(contentDir, "en", "repaired.md"),
      "# Repaired\n",
    );
    fs.writeFileSync(
      path.join(contentDir, "zh", "repaired.md"),
      "---\n\n# 损坏\n",
    );
    fs.writeFileSync(
      path.join(contentDir, "en", "restored.md"),
      "# Restored\n",
    );
    fs.writeFileSync(path.join(contentDir, "zh", "restored.md"), "# 原版本\n");
    fs.writeFileSync(
      path.join(contentDir, "en", "unwritten.md"),
      "# Updated\n```sh\nqwen\n```\n",
    );
    const unwritten = path.join(contentDir, "zh", "unwritten.md");
    fs.writeFileSync(unwritten, "# 旧译文\n");
    for (const lang of ["en", "zh"])
      fs.mkdirSync(path.join(contentDir, lang, "developers"), { recursive: true });
    const protocol = path.join(
      contentDir,
      "zh",
      "developers/qwen-serve-protocol.md",
    );
    const reference = path.join(
      contentDir,
      "zh",
      "developers/daemon-rest-api-reference.md",
    );
    fs.writeFileSync(
      path.join(contentDir, "en", "developers/qwen-serve-protocol.md"),
      "## `GET /health`\n## `GET /session/:id/export`\n" +
        "## `GET /workspace/:id/session-info` and `GET /workspaces/:workspace/session-info`\n",
    );
    fs.writeFileSync(
      protocol,
      "## `GET /health`\n" +
        "## `GET /workspace/:id/session-info` und `GET /workspaces/:workspace/session-info`\n",
    );
    fs.writeFileSync(
      reference,
      "[`GET /health`](./qwen-serve-protocol.md#get-health)\n" +
        "[`GET /workspaces/:workspace/session-info`](./qwen-serve-protocol.md#get-workspaceidsession-info-und-get-workspacesworkspacesession-info)\n",
    );

    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["config", "user.email", "test@example.com"], {
      cwd: root,
    });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: root });
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync("git", ["commit", "-qm", "fixture"], { cwd: root });

    const stale = new Date("2000-01-01T00:00:00Z");
    fs.utimesSync(unwritten, stale, stale);
    const manifest = path.join(
      root,
      "website",
      "orchestrator-manifest-zh.json",
    );
    fs.writeFileSync(
      manifest,
      JSON.stringify({
        createdAt: Date.now(),
        files: ["docs/unwritten.md"],
      }),
    );
    const verify = spawnSync(
      process.execPath,
      [
        copiedOrchestrator,
        "verify",
        "--lang",
        "zh",
        "--content-dir",
        contentDir,
        "--manifest",
        manifest,
      ],
      { encoding: "utf8" },
    );
    assert.equal(verify.status, 1, verify.stdout || verify.stderr);
    assert.match(verify.stdout, /target not touched this session/);
    assert.doesNotMatch(verify.stdout, /code fence mismatch/);
    fs.writeFileSync(
      path.join(root, "website", "orchestrator-manifest-zh.metrics.json"),
      JSON.stringify({
        failures: [
          {
            file: "unwritten.md",
            problems: ["target not touched this session"],
          },
        ],
      }),
    );

    fs.writeFileSync(path.join(contentDir, "zh", "repaired.md"), "# 已修复\n");
    fs.writeFileSync(
      path.join(contentDir, "zh", "restored.md"),
      "```\n# 损坏\n",
    );
    fs.writeFileSync(
      protocol,
      "## `GET /health`\n## `GET /session/:id/export`\n" +
        "## `GET /workspace/:id/session-info` und `GET /workspaces/:workspace/session-info`\n```\n",
    );
    fs.writeFileSync(
      reference,
      "[`GET /health`](./qwen-serve-protocol.md#get-health)\n" +
        "[`GET /session/:id/export`](./qwen-serve-protocol.md#lokaler-export)\n" +
        "[`GET /workspaces/:workspace/session-info`](./qwen-serve-protocol.md#get-workspaceidsession-info-und-get-workspacesworkspacesession-info)\n",
    );
    fs.writeFileSync(
      path.join(root, "website", "orchestrator-manifest-zh.failed.txt"),
      "zh/repaired.md\nzh/restored.md\nzh/unwritten.md\n" +
        "zh/developers/qwen-serve-protocol.md\n",
    );

    const result = spawnSync(
      process.execPath,
      [
        copiedOrchestrator,
        "quarantine",
        "--content-dir",
        contentDir,
        "--baseline",
        path.join(root, "website", "last-sync.json"),
      ],
      { encoding: "utf8" },
    );

    assert.equal(result.status, 0, result.stdout || result.stderr);
    assert.ok(
      fs.existsSync(path.join(contentDir, "zh", "repaired.md")),
      result.stdout || result.stderr,
    );
    assert.equal(
      fs.readFileSync(path.join(contentDir, "zh", "repaired.md"), "utf8"),
      "# 已修复\n",
    );
    assert.equal(
      fs.readFileSync(path.join(contentDir, "zh", "restored.md"), "utf8"),
      "# 原版本\n",
    );
    assert.match(
      result.stdout,
      /2 restored from HEAD, 1 kept over a corrupt HEAD/,
    );
    assert.match(result.stdout, /0 unrepairable, 1 not written/);
    assert.doesNotMatch(result.stdout, /unwritten\.md: HEAD.*corrupt/);
    assert.equal(fs.readFileSync(unwritten, "utf8"), "# 旧译文\n");
    assert.equal(fs.statSync(unwritten).mtimeMs, stale.getTime());
    assert.doesNotMatch(fs.readFileSync(protocol, "utf8"), /export/);
    assert.match(
      fs.readFileSync(reference, "utf8"),
      /https:\/\/qwenlm\.github\.io\/qwen-code-docs\/en\/developers\/qwen-serve-protocol\/#get-sessionidexport/,
    );
    assert.match(
      fs.readFileSync(reference, "utf8"),
      /\.\/qwen-serve-protocol\.md#get-workspaceidsession-info-und-get-workspacesworkspacesession-info/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("quarantine derives REST rows and counts from OpenAPI without duplicating grouped links", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-rest-index-"));
  const reference = "daemon-rest-api-reference.md";
  const protocol = "qwen-serve-protocol.md";
  const create =
    "| [`POST /session`](./qwen-serve-protocol.md#post-session) | `session_create` | `selected-runtime` | `DaemonClient.createOrAttachSession` |";
  const catalog =
    "| [`POST /sessions/catalog`](./qwen-serve-protocol.md#post-sessionscatalog) | `session_catalog_batch` | `persisted-workspace` | `DaemonClient.listSessionsCatalog` |";
  const grouped =
    "| 会话 | [`GET /sessions`](./qwen-serve-protocol.md#get-sessions) |";
  const later =
    "| [`GET /file`](./qwen-serve-protocol.md#get-file) | `file_read` | `persisted-workspace` | `DaemonClient.readFile` |";
  const en = path.join(root, "en", "developers");
  const zh = path.join(root, "zh", "developers");
  try {
    fs.mkdirSync(en, { recursive: true });
    fs.mkdirSync(zh, { recursive: true });
    const operation = (anchor: string, capability: string, method: string) => ({
      tags: ["Sessions"],
      externalDocs: { url: `https://example.org/protocol/#${anchor}` },
      "x-qwen-capability": capability,
      "x-qwen-scope":
        anchor === "post-session" ? "selected-runtime" : "persisted-workspace",
      "x-qwen-sdk-method": `DaemonClient.${method}`,
    });
    fs.writeFileSync(
      path.join(en, "daemon-rest-api.openapi.json"),
      JSON.stringify({
        paths: {
          "/session": {
            post: operation(
              "post-session",
              "session_create",
              "createOrAttachSession",
            ),
          },
          "/sessions/catalog": {
            post: operation(
              "post-sessionscatalog",
              "session_catalog_batch",
              "listSessionsCatalog",
            ),
          },
          "/sessions": {
            get: operation("get-sessions", "session_list", "listSessions"),
          },
          "/file": {
            get: {
              ...operation("get-file", "file_read", "readFile"),
              tags: ["Files"],
            },
          },
        },
      }),
    );
    fs.writeFileSync(path.join(en, protocol), "### `POST /sessions/catalog`\n");
    fs.writeFileSync(path.join(zh, protocol), "### `POST /session`\n");
    fs.writeFileSync(
      path.join(zh, reference),
      `# 索引\n\n## OpenAPI\n\n经过整理的 2 个操作契约\n${create.replace("session_create", "obsolete")}\n\n上述 1 个操作构成了稳定的 OpenAPI 集成契约。\n${grouped}\n\n${later}\n`,
    );

    for (let i = 0; i < 2; i++) {
      execFileSync(process.execPath, [
        orchestrator,
        "quarantine",
        "--content-dir",
        root,
        "--baseline",
        path.join(root, "last-sync.json"),
        "--langs",
        "zh",
      ]);
      const fallback = catalog.replace(
        "./qwen-serve-protocol.md",
        "https://qwenlm.github.io/qwen-code-docs/en/developers/qwen-serve-protocol/",
      );
      assert.equal(
        fs.readFileSync(path.join(zh, reference), "utf8"),
        `# 索引\n\n## OpenAPI\n\n经过整理的 4 个操作契约\n${create}\n${fallback}\n\n上述 3 个操作构成了稳定的 OpenAPI 集成契约。\n${grouped}\n\n${later}\n`,
      );
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("report-batch counts dispatches that never reach verify", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-report-test-"));
  const summary = path.join(root, "summary.md");

  try {
    fs.writeFileSync(
      path.join(root, "orch-out-zh.log"),
      "dispatching agent for 5 file(s)\nverify 5/5 passed\n"
    );
    fs.writeFileSync(
      path.join(root, "orch-out-ja.log"),
      "dispatching agent for 5 file(s)\nagent exited before verify\n"
    );

    const result = spawnSync(
      process.execPath,
      [orchestrator, "report-batch", "--log-dir", root],
      {
        encoding: "utf8",
        env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
      }
    );

    assert.equal(result.status, 0, result.stdout || result.stderr);
    assert.match(result.stdout, /Verified 5\/10.*\(50%\)/);
    assert.match(result.stdout, /5 dispatched file-translations had no verify result/);
    assert.match(fs.readFileSync(summary, "utf8"), /Verified 5\/10/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("report writes a zero-work artifact on quiet runs", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-metrics-test-"));
  const summary = path.join(root, "summary.md");

  try {
    const result = spawnSync(
      process.execPath,
      [orchestrator, "report", "--baseline", path.join(root, "last-sync.json")],
      {
        encoding: "utf8",
        env: { ...process.env, GITHUB_STEP_SUMMARY: summary },
      }
    );

    assert.equal(result.status, 0, result.stdout || result.stderr);
    const metrics = JSON.parse(
      fs.readFileSync(path.join(root, "translation-metrics.json"), "utf8")
    );
    assert.equal(metrics.totals.dispatched, 0);
    assert.match(fs.readFileSync(summary, "utf8"), /\*\*0\*\*.*\*\*0\*\*/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("report only counts a zero-exit retry as recovered", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-retry-test-"));

  try {
    fs.writeFileSync(
      path.join(root, "orchestrator-manifest-zh.metrics.json"),
      JSON.stringify({
        lang: "zh",
        dispatchedAt: 1,
        completedAt: 2,
        dispatched: 5,
        verified: 0,
        failures: [],
      })
    );
    fs.writeFileSync(
      path.join(root, "orchestrator-agent-zh.log"),
      "Loop detection halted\n[orch] agent exit=1\n"
    );
    fs.writeFileSync(
      path.join(root, "orchestrator-agent-zh-retry1.log"),
      "another failure\n[orch] agent exit=1\n"
    );

    const result = spawnSync(
      process.execPath,
      [orchestrator, "report", "--baseline", path.join(root, "last-sync.json")],
      { encoding: "utf8" }
    );

    assert.equal(result.status, 0, result.stdout || result.stderr);
    const metrics = JSON.parse(
      fs.readFileSync(path.join(root, "translation-metrics.json"), "utf8")
    );
    assert.equal(metrics.totals.retriesAttempted, 1);
    assert.equal(metrics.totals.retriesRecovered, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("contamination parsing is source-aware and respects Markdown code", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-cjk-test-"));
  const contentDir = path.join(root, "content");
  const manifest = path.join(root, "manifest.json");

  try {
    fs.mkdirSync(path.join(contentDir, "en"), { recursive: true });
    fs.mkdirSync(path.join(contentDir, "ko"), { recursive: true });
    const files = {
      "generic.md": ["# Bot\n", "# 봇\n机器人模式\n"],
      "allowlist.md": ["# File\n", "# 파일\n文件\n"],
      "quoted.md": ["The UI says 文件.\n", "UI: 文件.\n"],
      "labels.md": [
        "Workspaces / 工作区, New session / 新建会话, 微信ClawBot\n",
        "작업 공간 / 工作区, 새 세션 / 新建会话, 微信ClawBot\n",
      ],
      "unquoted.md": ["New session\n", "새 세션 / 新建会话\n"],
      "fenced.md": [
        "````md\n```\nexample\n```\n````\n",
        "````md\n```\n操作步骤\n```\n````\n",
      ],
      "inline.md": [
        "Use ``command `mode` `` here.\n",
        "Use ``机器人 `mode` `` here.\n",
      ],
    };
    for (const [name, [en, ko]] of Object.entries(files)) {
      fs.writeFileSync(path.join(contentDir, "en", name), en);
      fs.writeFileSync(path.join(contentDir, "ko", name), ko);
    }
    fs.writeFileSync(
      manifest,
      JSON.stringify({
        createdAt: 0,
        files: Object.keys(files).map((name) => `docs/${name}`),
      }),
    );

    const result = spawnSync(
      process.execPath,
      [
        orchestrator,
        "verify",
        "--lang",
        "ko",
        "--content-dir",
        contentDir,
        "--manifest",
        manifest,
      ],
      { encoding: "utf8" },
    );

    assert.equal(result.status, 1, result.stdout || result.stderr);
    assert.match(
      result.stdout,
      /FAIL ko generic\.md.*source-language contamination/,
    );
    assert.match(
      result.stdout,
      /FAIL ko allowlist\.md.*source-language contamination/,
    );
    assert.match(result.stdout, /PASS ko quoted\.md/);
    assert.match(result.stdout, /PASS ko labels\.md/);
    assert.match(
      result.stdout,
      /FAIL ko unquoted\.md.*source-language contamination/,
    );
    assert.match(result.stdout, /PASS ko fenced\.md/);
    assert.match(result.stdout, /PASS ko inline\.md/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("quarantine keeps output closer to the source but still restores a mangled one", () => {
  // cmdQuarantine reads HEAD via `git show`, with the orchestrator's own
  // repository root as cwd, so the fixture has to be a real repository with a
  // copy of the orchestrator inside it.
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "qwen-quarantine-test-"))
  );
  const contentDir = path.join(root, "website", "content");
  const copied = path.join(root, "translator", "orchestrator", "orchestrator.mjs");
  const fence = (n: number) =>
    Array.from({ length: n }, (_, i) => `\`\`\`\nblock ${i}\n\`\`\`\n`).join("");

  try {
    fs.mkdirSync(path.dirname(copied), { recursive: true });
    fs.copyFileSync(orchestrator, copied);
    for (const lang of ["en", "de"]) {
      fs.mkdirSync(path.join(contentDir, lang), { recursive: true });
    }
    // EN has gained blocks the translations are behind on: 4 fences vs 0.
    fs.writeFileSync(path.join(contentDir, "en", "stale.md"), `# S\n${fence(2)}`);
    fs.writeFileSync(path.join(contentDir, "en", "mangled.md"), `# M\n${fence(2)}`);
    fs.writeFileSync(path.join(contentDir, "de", "stale.md"), "# S\n");
    fs.writeFileSync(path.join(contentDir, "de", "mangled.md"), "# M\n");

    execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: root });
    execFileSync("git", ["config", "user.name", "Test"], { cwd: root });
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync("git", ["commit", "-qm", "stale translations"], { cwd: root });

    // This run's output: two fences (balanced, closer to EN's four) versus
    // three (unbalanced, so not a stale document but a mangled one).
    const closer = `# S\n${fence(1)}`;
    fs.writeFileSync(path.join(contentDir, "de", "stale.md"), closer);
    fs.writeFileSync(
      path.join(contentDir, "de", "mangled.md"),
      `# M\n${fence(1)}\`\`\`\nunclosed\n`
    );
    fs.writeFileSync(
      path.join(root, "website", "orchestrator-manifest-de.failed.txt"),
      "de/stale.md\nde/mangled.md\n"
    );

    const result = spawnSync(
      process.execPath,
      [
        copied,
        "quarantine",
        "--content-dir",
        contentDir,
        "--baseline",
        path.join(root, "website", "last-sync.json"),
      ],
      { encoding: "utf8" }
    );

    assert.equal(result.status, 0, result.stdout || result.stderr);
    assert.match(result.stdout, /de\/stale\.md.*closer to the EN source/);
    assert.match(result.stdout, /1 kept as closer to the source/);
    assert.equal(
      fs.readFileSync(path.join(contentDir, "de", "stale.md"), "utf8"),
      closer
    );
    // The mangled one is not salvageable, so HEAD comes back and it is
    // reported for the next run to look at.
    assert.equal(
      fs.readFileSync(path.join(contentDir, "de", "mangled.md"), "utf8"),
      "# M\n"
    );
    const report = JSON.parse(
      fs.readFileSync(path.join(root, "website", "quarantine-unrepairable.json"), "utf8")
    );
    assert.deepEqual(
      report.map((r: { entry: string }) => r.entry),
      ["de/mangled.md"]
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("sync-en lists new upstream pages in _meta.ts and skips locale siblings", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-orchestrator-test-"));
  const upstream = path.join(root, "upstream");
  const site = path.join(root, "website");
  const contentDir = path.join(site, "content");
  const enUsers = path.join(contentDir, "en", "users");

  try {
    const docs = path.join(upstream, "docs", "users");
    fs.mkdirSync(docs, { recursive: true });
    fs.writeFileSync(path.join(docs, "overview.md"), "# Overview\n");
    fs.writeFileSync(
      path.join(docs, "recovery.md"),
      "# Recovery\n\n[English](recovery.md) | [简体中文](recovery.zh-CN.md)\n\nBody.\n\n" +
        "```md\n[English](a.md) | [简体中文](a.zh-CN.md)\n```\n"
    );
    fs.writeFileSync(path.join(docs, "recovery.zh-CN.md"), "# 恢复\n");
    fs.writeFileSync(path.join(docs, "batch.md"), "# Batch Heading\n");
    fs.writeFileSync(
      path.join(docs, "_meta.ts"),
      "export default {\n  batch: 'Batch Mode',\n};\n"
    );
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", upstream, ...args], { stdio: "ignore" });
    git("init", "-q", "-b", "main");
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "docs");

    fs.mkdirSync(enUsers, { recursive: true });
    fs.writeFileSync(
      path.join(enUsers, "_meta.ts"),
      "export default {\n  overview: 'Overview',\n};\n"
    );
    fs.mkdirSync(path.join(site, "scripts"));
    fs.copyFileSync(
      path.resolve(__dirname, "../../website/scripts/check-nav-coverage.mjs"),
      path.join(site, "scripts", "check-nav-coverage.mjs")
    );
    fs.writeFileSync(
      path.join(site, "translation.config.json"),
      JSON.stringify({ targetLanguages: ["zh"] })
    );

    const result = spawnSync(
      process.execPath,
      [
        orchestrator,
        "sync-en",
        "--repo",
        upstream,
        "--temp-dir",
        path.join(root, "clone"),
        "--content-dir",
        contentDir,
        "--baseline",
        path.join(site, "last-sync.json"),
      ],
      { encoding: "utf8" }
    );

    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /nav-listed=2/);
    assert.equal(fs.existsSync(path.join(enUsers, "recovery.zh-CN.md")), false);
    // The page's own switcher goes; the same line inside a fence is an
    // example and stays.
    assert.equal(
      fs.readFileSync(path.join(enUsers, "recovery.md"), "utf8"),
      "# Recovery\n\n\nBody.\n\n" +
        "```md\n[English](a.md) | [简体中文](a.zh-CN.md)\n```\n"
    );
    // Upstream's own title wins; the H1 is the fallback.
    assert.equal(
      fs.readFileSync(path.join(enUsers, "_meta.ts"), "utf8"),
      "export default {\n  overview: 'Overview',\n" +
        "  'batch': 'Batch Mode',\n  'recovery': 'Recovery',\n};\n"
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("sync-en links images outside docs/ to the upstream file", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-orchestrator-test-"));
  // Named like the default repo URL, whose `.git` the link drops.
  const upstream = path.join(root, "upstream.git");
  const contentDir = path.join(root, "website", "content");

  try {
    fs.mkdirSync(path.join(upstream, "docs", "users"), { recursive: true });
    fs.writeFileSync(
      path.join(upstream, "docs", "evaluation.md"),
      "![chart](../.github/assets/chart.svg)\n" +
        "![local](./assets/local.png) [readme](../README.md)\n" +
        "```md\n![chart](../.github/assets/chart.svg)\n```\n"
    );
    fs.writeFileSync(
      path.join(upstream, "docs", "users", "nested.md"),
      '![chart](../../.github/assets/chart.svg "Trend") ![gone](../../../gone.svg)\n'
    );
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", upstream, ...args], { stdio: "ignore" });
    git("init", "-q", "-b", "main");
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "docs");

    const result = spawnSync(
      process.execPath,
      [
        orchestrator,
        "sync-en",
        "--repo",
        upstream,
        "--temp-dir",
        path.join(root, "clone"),
        "--content-dir",
        contentDir,
        "--baseline",
        path.join(root, "website", "last-sync.json"),
      ],
      { encoding: "utf8" }
    );

    assert.equal(result.status, 0, result.stdout + result.stderr);
    const chart = `${path.join(root, "upstream")}/raw/main/.github/assets/chart.svg`;
    // Images inside docs/, plain links, fenced examples, and paths that leave
    // the repository keep their target.
    assert.equal(
      fs.readFileSync(path.join(contentDir, "en", "evaluation.md"), "utf8"),
      `![chart](${chart})\n` +
        "![local](./assets/local.png) [readme](../README.md)\n" +
        "```md\n![chart](../.github/assets/chart.svg)\n```\n"
    );
    assert.equal(
      fs.readFileSync(path.join(contentDir, "en", "users", "nested.md"), "utf8"),
      `![chart](${chart} "Trend") ![gone](../../../gone.svg)\n`
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("sync-en links pages excluded from the site to the upstream file", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-orchestrator-test-"));
  const upstream = path.join(root, "upstream.git");
  const site = path.join(root, "website");
  const contentDir = path.join(site, "content");

  try {
    fs.mkdirSync(path.join(upstream, "docs", "users", "features"), {
      recursive: true,
    });
    fs.mkdirSync(path.join(upstream, "packages", "bot"), { recursive: true });
    fs.writeFileSync(
      path.join(upstream, "packages", "bot", "README.md"),
      "# Bot\n",
    );
    fs.writeFileSync(
      path.join(upstream, "docs", "users", "features", "code-review.md"),
      "See the [design doc](../../design/review.md#trust-model).\n" +
        "[Bot](../../../packages/bot/README.md#setup)\n" +
        "[batch](./batch.md) ![chart](../../design/chart.png)\n" +
        "```md\n[design doc](../../design/review.md)\n```\n"
    );
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", upstream, ...args], { stdio: "ignore" });
    git("init", "-q", "-b", "main");
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "docs");

    fs.mkdirSync(site, { recursive: true });
    fs.writeFileSync(
      path.join(site, "translation.config.json"),
      JSON.stringify({ targetLanguages: [], excludeFromTranslation: ["design"] })
    );

    const result = spawnSync(
      process.execPath,
      [
        orchestrator,
        "sync-en",
        "--repo",
        upstream,
        "--temp-dir",
        path.join(root, "clone"),
        "--content-dir",
        contentDir,
        "--baseline",
        path.join(site, "last-sync.json"),
      ],
      { encoding: "utf8" }
    );

    assert.equal(result.status, 0, result.stdout + result.stderr);
    const blob = `${path.join(root, "upstream")}/blob/main`;
    // Links to mirrored pages, images, and fenced examples keep their target.
    assert.equal(
      fs.readFileSync(
        path.join(contentDir, "en", "users", "features", "code-review.md"),
        "utf8"
      ),
      `See the [design doc](${blob}/docs/design/review.md#trust-model).\n` +
        `[Bot](${blob}/packages/bot/README.md#setup)\n` +
        "[batch](./batch.md) ![chart](../../design/chart.png)\n" +
        "```md\n[design doc](../../design/review.md)\n```\n"
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
