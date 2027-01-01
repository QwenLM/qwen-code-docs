import assert from "node:assert/strict";
import fs from "fs-extra";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { DocumentTranslator } from "./translator";

interface TestTranslator {
  openai: { fetch: typeof fetch };
  maxRetries: number;
  getRetryDelay: (baseDelay: number, retryCount: number) => number;
  callTranslationAPI(prompt: string, targetLang: string): Promise<string>;
}

const ENV_KEYS = [
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
  "QWEN_API_MAX_RETRIES",
] as const;

function errorResponse(status: number): Response {
  return new Response(
    JSON.stringify({ error: { message: status === 503 ? "busy" : "denied" } }),
    {
      status,
      headers: {
        "content-type": "application/json",
        "retry-after-ms": "1",
      },
    }
  );
}

function completionResponse(content: string): Response {
  return new Response(
    JSON.stringify({
      id: "chatcmpl-test",
      object: "chat.completion",
      created: 0,
      model: "test-model",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content },
          finish_reason: "stop",
        },
      ],
    }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    }
  );
}

async function withTranslator(
  maxRetries: string | undefined,
  run: (translator: TestTranslator) => Promise<void>
): Promise<void> {
  const projectRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), "qwen-retry-test-")
  );
  const previous = Object.fromEntries(
    ENV_KEYS.map((key) => [key, process.env[key]])
  ) as Record<(typeof ENV_KEYS)[number], string | undefined>;
  process.env.OPENAI_API_KEY = "test-key";
  process.env.OPENAI_BASE_URL = "https://example.invalid/v1";
  if (maxRetries === undefined) {
    delete process.env.QWEN_API_MAX_RETRIES;
  } else {
    process.env.QWEN_API_MAX_RETRIES = maxRetries;
  }

  const originalLog = console.log;
  console.log = () => {};

  try {
    const translator = new DocumentTranslator({
      projectRoot,
    }) as unknown as TestTranslator;
    translator.getRetryDelay = () => 0;
    await run(translator);
  } finally {
    console.log = originalLog;
    for (const key of ENV_KEYS) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
    await fs.remove(projectRoot);
  }
}

async function countPersistentFailure(
  translator: TestTranslator,
  status: number
): Promise<{ sends: number; error: Error }> {
  let sends = 0;
  translator.openai.fetch = async () => {
    sends++;
    return errorResponse(status);
  };

  try {
    await translator.callTranslationAPI("Translate this sentence", "de");
  } catch (error) {
    return { sends, error: error as Error };
  }

  throw new Error("expected translation to fail");
}

describe("DocumentTranslator retry limit", { concurrency: false }, () => {
  it("treats an explicit zero as no outer retries", async () => {
    await withTranslator("0", async (translator) => {
      assert.equal(translator.maxRetries, 0);
      const { sends, error } = await countPersistentFailure(translator, 503);
      assert.equal(sends, 3);
      assert.match(error.message, /503/);
    });
  });

  it("preserves positive retry limits", async () => {
    await withTranslator("1", async (translator) => {
      assert.equal(translator.maxRetries, 1);
      const { sends, error } = await countPersistentFailure(translator, 503);
      assert.equal(sends, 6);
      assert.match(error.message, /503/);
    });
  });

  it("defaults missing, invalid, and negative limits to four retries", async () => {
    for (const value of [undefined, "", "not-a-number", "-1"]) {
      await withTranslator(value, async (translator) => {
        assert.equal(translator.maxRetries, 4);
        const { sends, error } = await countPersistentFailure(translator, 503);
        assert.equal(sends, 15);
        assert.match(error.message, /503/);
      });
    }
  });

  it("recovers from a transient 503 and stops on a 401", async () => {
    await withTranslator(undefined, async (translator) => {
      let sends = 0;
      translator.openai.fetch = async () => {
        sends++;
        return sends === 1 ? errorResponse(503) : completionResponse("Hallo");
      };

      assert.equal(
        await translator.callTranslationAPI("Translate this sentence", "de"),
        "Hallo"
      );
      assert.equal(sends, 2);
    });

    await withTranslator(undefined, async (translator) => {
      const { sends, error } = await countPersistentFailure(translator, 401);
      assert.equal(sends, 1);
      assert.match(error.message, /401/);
    });
  });
});
