import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HOOK_SCRIPT = fileURLToPath(new URL("../scripts/codex-user-prompt-hook.mjs", import.meta.url));
const FAKE_SKILL_ENTRY = fileURLToPath(new URL("./fixtures/fake-skill-entry.mjs", import.meta.url));

describe("Codex UserPromptSubmit hook script", () => {
  it("asks for session-scoped strict interception consent on first prompt", () => {
    const dir = mkdtempSync(join(tmpdir(), "intent-hook-"));
    const statePath = join(dir, "state.json");

    const result = spawnSync(process.execPath, [HOOK_SCRIPT], {
      input: JSON.stringify({
        hook_event_name: "UserPromptSubmit",
        session_id: "sess-consent-test",
        prompt: "帮我把那个文档发给张经理他们组的人",
      }),
      encoding: "utf8",
      env: {
        ...process.env,
        INTENT_COMPILER_SESSION_STATE: statePath,
        INTENT_COMPILER_SKILL_ENTRY: FAKE_SKILL_ENTRY,
      },
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const output = JSON.parse(result.stdout);
    expect(output.hookSpecificOutput.additionalContext).toContain(
      "[Intent Compiler Session Gate]",
    );
    expect(output.hookSpecificOutput.additionalContext).toContain("只对当前会话生效");
    expect(output.hookSpecificOutput.additionalContext).toContain("启用严格拦截");
    expect(output.hookSpecificOutput.additionalContext).toContain(
      "帮我把那个文档发给张经理他们组的人",
    );
  });

  it("loads the configured skill entry after consent and emits additional context for the pending prompt", () => {
    const dir = mkdtempSync(join(tmpdir(), "intent-hook-"));
    const statePath = join(dir, "state.json");

    spawnSync(process.execPath, [HOOK_SCRIPT], {
      input: JSON.stringify({
        hook_event_name: "UserPromptSubmit",
        session_id: "sess-hook-test",
        prompt: "帮我把那个文档发给张经理他们组的人",
      }),
      encoding: "utf8",
      env: {
        ...process.env,
        INTENT_COMPILER_SESSION_STATE: statePath,
        INTENT_COMPILER_SKILL_ENTRY: FAKE_SKILL_ENTRY,
      },
    });

    const result = spawnSync(process.execPath, [HOOK_SCRIPT], {
      input: JSON.stringify({
        hook_event_name: "UserPromptSubmit",
        session_id: "sess-hook-test",
        prompt: "启用严格拦截",
      }),
      encoding: "utf8",
      env: {
        ...process.env,
        INTENT_COMPILER_SESSION_STATE: statePath,
        INTENT_COMPILER_SKILL_ENTRY: FAKE_SKILL_ENTRY,
      },
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const output = JSON.parse(result.stdout);
    expect(output.hookSpecificOutput.hookEventName).toBe("UserPromptSubmit");
    expect(output.hookSpecificOutput.additionalContext).toContain("[Intent Compiler Hook]");
    expect(output.hookSpecificOutput.additionalContext).toContain(
      "fixture injection for sess-hook-test",
    );
    expect(output.hookSpecificOutput.additionalContext).toContain(
      "帮我把那个文档发给张经理他们组的人",
    );
  });

  it("disables interception for the current session when consent is declined", () => {
    const dir = mkdtempSync(join(tmpdir(), "intent-hook-"));
    const statePath = join(dir, "state.json");
    const env = {
      ...process.env,
      INTENT_COMPILER_SESSION_STATE: statePath,
      INTENT_COMPILER_SKILL_ENTRY: FAKE_SKILL_ENTRY,
    };

    spawnSync(process.execPath, [HOOK_SCRIPT], {
      input: JSON.stringify({
        hook_event_name: "UserPromptSubmit",
        session_id: "sess-disabled-test",
        prompt: "帮我把那个文档发给张经理他们组的人",
      }),
      encoding: "utf8",
      env,
    });

    const decline = spawnSync(process.execPath, [HOOK_SCRIPT], {
      input: JSON.stringify({
        hook_event_name: "UserPromptSubmit",
        session_id: "sess-disabled-test",
        prompt: "不启用严格拦截",
      }),
      encoding: "utf8",
      env,
    });
    expect(decline.status).toBe(0);
    expect(JSON.parse(decline.stdout).hookSpecificOutput.additionalContext).toContain(
      "不启用严格意图拦截",
    );

    const next = spawnSync(process.execPath, [HOOK_SCRIPT], {
      input: JSON.stringify({
        hook_event_name: "UserPromptSubmit",
        session_id: "sess-disabled-test",
        prompt: "后续普通请求",
      }),
      encoding: "utf8",
      env,
    });
    expect(next.status).toBe(0);
    expect(next.stdout).toBe("");
  });

  it("writes a diagnostic log when hook logging is enabled", () => {
    const dir = mkdtempSync(join(tmpdir(), "intent-hook-"));
    const logPath = join(dir, "hook.jsonl");
    const statePath = join(dir, "state.json");
    const env = {
      ...process.env,
      INTENT_COMPILER_HOOK_LOG: logPath,
      INTENT_COMPILER_SESSION_STATE: statePath,
      INTENT_COMPILER_SKILL_ENTRY: FAKE_SKILL_ENTRY,
    };

    spawnSync(process.execPath, [HOOK_SCRIPT], {
      input: JSON.stringify({
        hook_event_name: "UserPromptSubmit",
        session_id: "sess-log-test",
        prompt: "请把文件发给他们",
      }),
      encoding: "utf8",
      env,
    });

    const result = spawnSync(process.execPath, [HOOK_SCRIPT], {
      input: JSON.stringify({
        hook_event_name: "UserPromptSubmit",
        session_id: "sess-log-test",
        prompt: "启用严格拦截",
      }),
      encoding: "utf8",
      env,
    });

    expect(result.status).toBe(0);

    const log = JSON.parse(readFileSync(logPath, "utf8").trim());
    expect(log).toMatchObject({
      event: "UserPromptSubmit",
      sessionId: "sess-log-test",
      action: "clarify",
      hasInjection: true,
    });
  });
});
