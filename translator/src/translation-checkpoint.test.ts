import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const restore = path.resolve(
  __dirname,
  "../../.github/scripts/restore-translation.sh",
);

test("only a failed main publication can restore content and baseline together", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qwen-checkpoint-"));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const write = (file: string, data: string) =>
    fs.writeFileSync(path.join(root, file), data);
  try {
    const old = "website/content/old.md";
    const added = "website/content/new.md";
    const baseline = "website/last-sync.json";
    fs.mkdirSync(path.join(root, "website/content"), { recursive: true });
    git("init", "-q", "-b", "main");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    write(old, "old\n");
    write(baseline, "{}\n");
    git("add", ".");
    git("commit", "-qm", "fixture");
    const base = git("rev-parse", "HEAD");
    write(added, "new\n");
    git("rm", "-q", old);
    write(baseline, '{"verified":1}\n');
    write("outside.md", "ignore\n");
    git("add", ".");
    const patch = git("diff", "--cached", "--binary", "--no-renames");
    git("restore", "--staged", "--worktree", ".");
    write("batch.patch", patch + "\n");
    write(
      "gh",
      `#!/bin/bash
set -eu
case "$1 $2" in
  "api repos/example/docs/actions/artifacts"*)
    echo '{"artifacts":[{"name":"translation-checkpoint","id":7,"expired":false,"workflow_run":{"head_repository_id":10,"head_branch":"main","id":42}}]}' ;;
  "api repos/example/docs/actions/runs/42")
    echo '{"path":".github/workflows/daily-translate.yml","head_branch":"main","head_repository":{"id":10},"event":"'$EVENT'","conclusion":"failure","head_sha":"${base}"}' ;;
  "run download")
    cp batch.patch "\${@: -1}/translation.patch" ;;
  *) exit 2 ;;
esac
`,
    );
    fs.chmodSync(path.join(root, "gh"), 0o755);
    const replay = (event: string, overrides: Record<string, string> = {}) =>
      execFileSync("bash", [restore], {
        cwd: root,
        stdio: "pipe",
        env: {
          PATH: `${root}${path.delimiter}${process.env.PATH}`,
          EVENT: event,
          GITHUB_REPOSITORY: "example/docs",
          GITHUB_REPOSITORY_ID: "10",
          GITHUB_RUN_ID: "43",
          GITHUB_OUTPUT: path.join(root, "output"),
          GITHUB_STEP_SUMMARY: path.join(root, "summary"),
          RUNNER_TEMP: root,
          ...overrides,
        },
      });
    replay("pull_request");
    assert.equal(git("diff", "--cached"), "");
    replay("workflow_dispatch", { FRESH_START: "true" });
    assert.equal(git("diff", "--cached"), "");
    replay("workflow_dispatch", {
      FRESH_START: "true",
      ORPHAN: "automation/daily-translation-42",
    });
    assert.equal(git("show", `:${baseline}`), '{"verified":1}');
    assert.equal(git("show", `:${added}`), "new");
    assert.equal(fs.existsSync(path.join(root, old)), false);
    assert.equal(fs.existsSync(path.join(root, "outside.md")), false);
    git("commit", "-qm", "published");
    replay("workflow_dispatch");
    assert.equal(git("diff", "--cached"), "");
    assert.equal(
      fs.readFileSync(path.join(root, "output"), "utf8"),
      "source=42\n",
    );
    git("remote", "add", "origin", root);
    git("switch", "-q", "--detach", base);
    assert.throws(
      () => replay("schedule", { GITHUB_RUN_ATTEMPT: "2" }),
      (error: unknown) =>
        error instanceof Error &&
        "stdout" in error &&
        String(error.stdout).includes("Dispatch a new run on main"),
    );
    assert.equal(git("diff", "--cached"), "");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
