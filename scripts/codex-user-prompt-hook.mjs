#!/usr/bin/env node
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_VERSION = 1;

function codexHome() {
  return process.env.CODEX_HOME || join(process.env.HOME || "", ".codex");
}

function asCandidatePath(value) {
  if (!value) return undefined;
  return isAbsolute(value) ? value : resolve(__dirname, value);
}

function defaultSessionStatePath() {
  return join(codexHome(), "intent-compiler", "session-state.json");
}

function sessionStatePath() {
  return asCandidatePath(process.env.INTENT_COMPILER_SESSION_STATE) || defaultSessionStatePath();
}

function readSessionState() {
  const path = sessionStatePath();
  if (!existsSync(path)) return { version: STATE_VERSION, sessions: {} };

  const parsed = JSON.parse(readFileSync(path, "utf8"));
  return {
    version: STATE_VERSION,
    sessions: parsed.sessions && typeof parsed.sessions === "object" ? parsed.sessions : {},
  };
}

function writeSessionState(state) {
  const path = sessionStatePath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`);
}

function normalizePrompt(value) {
  return value.trim().toLowerCase();
}

function isEnableStrictPrompt(prompt, session) {
  const normalized = normalizePrompt(prompt);
  if (/^\/intent-compiler\s+(on|strict|enable)$/i.test(prompt.trim())) return true;
  if (!session || session.mode !== "pending") return false;
  return /^(是|是的|好的|好|启用|开启|需要|yes|y|enable|on|启用严格拦截|开启严格拦截)$/i.test(normalized);
}

function isDisableStrictPrompt(prompt, session) {
  const normalized = normalizePrompt(prompt);
  if (/^\/intent-compiler\s+(off|disable)$/i.test(prompt.trim())) return true;
  if (!session || session.mode !== "pending") return false;
  return /^(不|不用|不要|否|不启用|不开启|不需要|no|n|disable|off|不启用严格拦截|不开启严格拦截)$/i.test(normalized);
}

function hookOutput(additionalContext) {
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "UserPromptSubmit",
      additionalContext,
    },
  }));
}

function buildSessionGateContext(prompt) {
  return [
    "[Intent Compiler Session Gate]",
    "这是本 Codex 会话第一次触发 intent-compiler。",
    "请先询问用户是否启用“严格意图拦截”。该选择只对当前会话生效，不要直接执行用户原始请求。",
    "",
    "请让用户回复：",
    "- 启用严格拦截",
    "- 不启用严格拦截",
    "",
    "用户确认前，暂存下面这条原始请求：",
    prompt,
  ].join("\n");
}

function buildDisabledContext(session) {
  const lines = [
    "[Intent Compiler Session Gate]",
    "用户选择本会话不启用严格意图拦截。后续输入应按普通 Codex 行为处理。",
  ];

  if (session?.pendingPrompt) {
    lines.push("", "请按普通 Codex 行为继续处理这条暂存原始请求：", session.pendingPrompt);
  }

  return lines.join("\n");
}

async function loadSkillEntry() {
  const candidates = [
    asCandidatePath(process.env.INTENT_COMPILER_SKILL_ENTRY),
    "/Users/cc/.codex/skills/intent-compiler/dist/skill-entry.js",
    resolve(__dirname, "../dist/skill-entry.js"),
  ].filter(Boolean);

  const failures = [];
  for (const candidate of candidates) {
    if (!existsSync(candidate)) {
      failures.push(`${candidate}: not found`);
      continue;
    }

    try {
      const mod = await import(pathToFileURL(candidate).href);
      if (typeof mod.createSkill === "function") return mod;
      failures.push(`${candidate}: createSkill export missing`);
    } catch (error) {
      failures.push(`${candidate}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  throw new Error(`Unable to load intent-compiler skill entry.\n${failures.join("\n")}`);
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

const stdin = await readStdin();
const input = stdin.trim() ? JSON.parse(stdin) : {};
const prompt = String(input.prompt ?? input.user_prompt ?? input.userPrompt ?? "");
const sessionId = String(input.session_id ?? input.turn_id ?? "codex-hook-session");
const state = readSessionState();
let session = state.sessions[sessionId];

if (!session) {
  session = {
    mode: "pending",
    pendingPrompt: prompt,
    updatedAt: new Date().toISOString(),
  };
  state.sessions[sessionId] = session;
  writeSessionState(state);
  hookOutput(buildSessionGateContext(prompt));
  process.exit(0);
}

if (isDisableStrictPrompt(prompt, session)) {
  session.mode = "disabled";
  session.updatedAt = new Date().toISOString();
  state.sessions[sessionId] = session;
  writeSessionState(state);
  hookOutput(buildDisabledContext(session));
  process.exit(0);
}

if (session.mode === "disabled") {
  process.exit(0);
}

let effectivePrompt = prompt;
if (isEnableStrictPrompt(prompt, session)) {
  session.mode = "enabled";
  effectivePrompt = session.pendingPrompt || prompt;
  delete session.pendingPrompt;
  session.updatedAt = new Date().toISOString();
  state.sessions[sessionId] = session;
  writeSessionState(state);
}

if (session.mode !== "enabled") {
  session.mode = "pending";
  session.pendingPrompt = session.pendingPrompt || prompt;
  session.updatedAt = new Date().toISOString();
  state.sessions[sessionId] = session;
  writeSessionState(state);
  hookOutput(buildSessionGateContext(session.pendingPrompt));
  process.exit(0);
}

const { createSkill } = await loadSkillEntry();
const skill = createSkill();
const result = await skill.hooks.onUserInput(effectivePrompt, sessionId);

if (process.env.INTENT_COMPILER_HOOK_LOG) {
  appendFileSync(
    process.env.INTENT_COMPILER_HOOK_LOG,
    JSON.stringify({
      event: input.hook_event_name ?? input.hookEventName ?? "UserPromptSubmit",
      sessionId,
      prompt: effectivePrompt,
      action: result.action,
      hasInjection: Boolean(result.injection),
      timestamp: new Date().toISOString(),
    }) + "\n",
  );
}

if (result.action === "continue" || !result.injection) {
  process.exit(0);
}

const modeLabel = result.action === "clarify" ? "澄清反问" : "结构化意图编译";
const additionalContext = [
  "[Intent Compiler Hook]",
  `本会话已启用 intent-compiler 严格拦截。下一步必须先执行${modeLabel}，不要直接执行用户请求。`,
  "",
  result.injection,
  "",
  "在用户确认结构化意图前，不要进行文件修改、命令执行、外部发送或其他有副作用操作。",
].join("\n");

hookOutput(additionalContext);
