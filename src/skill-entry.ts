/**
 * Intent Compiler - Codex Skills 入口
 *
 * 这是 Codex Skills 的标准入口函数。
 * Codex 平台会加载此文件并调用 createSkill() 获取 Skills 实例。
 *
 * 参考 PRD 5.5 节：
 * - on_user_input: 拦截用户输入，触发歧义评估流程
 * - on_ai_response: 拦截 AI 回复，检测结构化意图 JSON
 */

import { HookManager } from "./hooks/index.js";
import { StateMachine, ProcessState, ProcessEvent } from "./state-machine/index.js";
import { AmbiguityAssessor } from "./ambiguity/index.js";
import { IntentValidator } from "./validator/index.js";
import { ConfirmationCardRenderer } from "./renderer/index.js";
import { EvolutionTracer } from "./tracing/index.js";
import { PreferencesManager } from "./preferences/index.js";
import type { CompiledIntent, IntentCompilationRecord } from "./types/intent.js";

export interface SkillConfig {
  ambiguityThreshold?: number;
  clarificationStrategy?: "always_ask" | "minimal_ask" | "smart";
  confirmationMode?: "full_card" | "mini_card" | "auto_execute";
}

export interface SkillInstance {
  hooks: {
    onUserInput: (input: string, sessionId: string) => Promise<{ action: "continue" | "clarify" | "compile"; injection?: string }>;
    onAIResponse: (response: string, sessionId: string) => Promise<{ intercepted?: boolean; displayContent?: string }>;
  };
  actions: {
    confirmExecute: (sessionId: string) => Promise<{ action: "execute"; injection: string }>;
    cancel: (sessionId: string) => Promise<{ action: "cancelled" }>;
    editRetranslate: (sessionId: string) => Promise<{ action: "edit" }>;
    submitEdit: (sessionId: string, input: string) => Promise<{ action: "clarify" | "compile"; injection?: string }>;
    markNotDone: (sessionId: string, taskId: string) => Promise<{ action: "rollback_edit"; displayContent: string }>;
    submitRollbackEdit: (sessionId: string, intent: CompiledIntent, changedTaskIds: string[]) => Promise<{ action: "mini_confirm"; displayContent: string }>;
    confirmMini: (sessionId: string) => Promise<{ action: "execute"; injection: string }>;
  };
  state: {
    getState: () => ProcessState;
    getHistory: () => Array<{ from: ProcessState; to: ProcessState; event: ProcessEvent; timestamp: string }>;
  };
  trace: {
    getRecord: (sessionId: string) => IntentCompilationRecord | undefined;
  };
}

/**
 * 创建意图编译器 Skills 实例
 *
 * 使用方式（在 Codex 中）：
 * ```js
 * const skill = createSkill({ ambiguityThreshold: 0.5 });
 * // Codex 平台会自动注册 hooks
 * ```
 */
export function createSkill(config: SkillConfig = {}): SkillInstance {
  const prefs = new PreferencesManager({
    clarification: config.clarificationStrategy ?? "smart",
    confirmation: config.confirmationMode ?? "full_card",
    ambiguityThreshold: config.ambiguityThreshold ?? 0.4,
  });

  const stateMachine = new StateMachine();
  const assessor = new AmbiguityAssessor({ threshold: prefs.get().ambiguityThreshold });
  const validator = new IntentValidator();
  const renderer = new ConfirmationCardRenderer();
  const tracer = new EvolutionTracer();
  const sessionInputs = new Map<string, string>();
  const latestIntents = new Map<string, CompiledIntent>();
  const rollbackSelections = new Map<string, string[]>();
  const pendingMiniIntents = new Map<string, CompiledIntent>();

  const buildCompileInstruction = (input: string, sessionId: string): string => [
    "请将用户输入编译为机器可执行的结构化意图。",
    "输出必须只包含一个 compiled_intent 代码块，JSON 必须满足 intent_id、intent_summary、sub_tasks。",
    "每个 sub_task 必须包含 task_id、tool_name、parameters。",
    "请解析所有自然语言指代为确定值；如无法确定，应先提出澄清问题。",
    "",
    `session_id: ${sessionId}`,
    `用户输入: ${input}`,
    "",
    "```compiled_intent",
    "{",
    "  \"intent_id\": \"exec_<生成唯一ID>\",",
    "  \"intent_summary\": \"<人类可读摘要>\",",
    "  \"sub_tasks\": []",
    "}",
    "```",
  ].join("\n");

  const ensureRecord = (sessionId: string): void => {
    if (!tracer.getRecord(sessionId)) tracer.createRecord(sessionId);
  };

  const sendIfValid = (event: ProcessEvent): void => {
    const result = stateMachine.sendSafe(event);
    if (!result.success) throw new Error(result.error);
  };

  const hookManager = new HookManager({
    on_user_input: async (event) => {
      sessionInputs.set(event.session_id, event.raw_input);
      ensureRecord(event.session_id);
      sendIfValid(ProcessEvent.UserInputReceived);
      const result = assessor.assess(event.raw_input);

      if (result.needs_clarification && prefs.shouldClarify(result.ambiguity_score)) {
        sendIfValid(ProcessEvent.AssessmentHighAmbiguity);
        // 生成反问指令注入系统提示
        const clarificationInjection = {
          role: "system" as const,
          content: `请对用户的输入进行澄清反问，模糊点：${result.matches.map((m) => m.suggestion).join("；")}`,
          session_id: event.session_id,
        };
        return { should_continue: true, injection: clarificationInjection };
      }

      const compileInjection = {
        role: "system" as const,
        content: buildCompileInstruction(event.raw_input, event.session_id),
        session_id: event.session_id,
      };
      return { should_continue: true, injection: compileInjection };
    },

    on_ai_response: async (event) => {
      if (event.is_compiled_intent) {
        const validation = validator.validate(event.content);
        if (!validation.valid) {
          return {
            should_intercept: true,
            display_content: "⚠️ 意图格式校验未通过，正在重新编译...",
          };
        }

        if (stateMachine.state === ProcessState.Evaluating) {
          sendIfValid(ProcessEvent.AssessmentLowAmbiguity);
        } else if (stateMachine.state === ProcessState.Clarifying) {
          sendIfValid(ProcessEvent.ClarificationComplete);
        }

        const intent = validation.intent!;
        const previousIntent = latestIntents.get(event.session_id);
        ensureRecord(event.session_id);
        tracer.addVersion(
          event.session_id,
          intent,
          previousIntent ? "ai_clarification_answer" : "user_initial_input",
          previousIntent
        );
        latestIntents.set(event.session_id, intent);

        const card = renderer.render(sessionInputs.get(event.session_id) ?? "用户输入", intent);

        return {
          should_intercept: true,
          display_content: JSON.stringify(card, null, 2),
          parsed_intent: intent,
        };
      }

      return { should_intercept: false };
    },
  });

  return {
    hooks: {
      onUserInput: async (input, sessionId) => {
        const result = await hookManager.handleUserInput({
          raw_input: input,
          session_id: sessionId,
          timestamp: new Date().toISOString(),
        });
        if (result.injection) {
          return {
            action: stateMachine.state === ProcessState.Clarifying ? "clarify" : "compile",
            injection: result.injection.content,
          };
        }
        return { action: "continue" };
      },
      onAIResponse: async (response, sessionId) => {
        const isIntent = response.includes("```compiled_intent");
        const result = await hookManager.handleAIResponse({
          content: response,
          session_id: sessionId,
          timestamp: new Date().toISOString(),
          is_compiled_intent: isIntent,
        });
        if (result.should_intercept) {
          return { intercepted: true, displayContent: result.display_content };
        }
        return { intercepted: false };
      },
    },
    actions: {
      confirmExecute: async (sessionId) => {
        const intent = latestIntents.get(sessionId);
        if (!intent) throw new Error(`没有可执行的结构化意图: ${sessionId}`);
        sendIfValid(ProcessEvent.ConfirmExecute);
        ensureRecord(sessionId);
        tracer.logOperation(sessionId, "confirm_execution");
        return { action: "execute", injection: validator.generateExecutionInstruction(intent) };
      },
      cancel: async (sessionId) => {
        sendIfValid(ProcessEvent.Cancel);
        ensureRecord(sessionId);
        tracer.logOperation(sessionId, "cancel");
        return { action: "cancelled" };
      },
      editRetranslate: async (sessionId) => {
        sendIfValid(ProcessEvent.EditRetranslate);
        ensureRecord(sessionId);
        tracer.logOperation(sessionId, "start_edit");
        return { action: "edit" };
      },
      submitEdit: async (sessionId, input) => {
        sendIfValid(ProcessEvent.EditSubmitted);
        sessionInputs.set(sessionId, input);
        const result = assessor.assessDiff(input);
        if (result.needs_clarification && prefs.shouldClarify(result.ambiguity_score)) {
          sendIfValid(ProcessEvent.AssessmentHighAmbiguity);
          const injection = `请对用户的编辑内容进行澄清反问，新增模糊点：${result.matches.map((m) => m.suggestion).join("；")}`;
          return { action: "clarify", injection };
        }
        return { action: "compile", injection: buildCompileInstruction(input, sessionId) };
      },
      markNotDone: async (sessionId, taskId) => {
        const intent = latestIntents.get(sessionId);
        if (!intent) throw new Error(`没有可回退的结构化意图: ${sessionId}`);
        sendIfValid(ProcessEvent.MarkNotDone);
        ensureRecord(sessionId);
        tracer.logOperation(sessionId, "mark_not_done", taskId);
        rollbackSelections.set(sessionId, [taskId]);
        const card = renderer.renderRollback(sessionInputs.get(sessionId) ?? "用户输入", intent, [taskId]);
        return { action: "rollback_edit", displayContent: JSON.stringify(card, null, 2) };
      },
      submitRollbackEdit: async (sessionId, intent, changedTaskIds) => {
        const previousIntent = latestIntents.get(sessionId);
        if (!previousIntent) throw new Error(`没有可比较的上一版结构化意图: ${sessionId}`);
        sendIfValid(ProcessEvent.RollbackEditSubmitted);
        ensureRecord(sessionId);
        tracer.addVersion(sessionId, intent, "execution_feedback_loop", previousIntent);
        latestIntents.set(sessionId, intent);
        rollbackSelections.set(sessionId, changedTaskIds);
        pendingMiniIntents.set(sessionId, intent);
        const card = renderer.renderMini(sessionInputs.get(sessionId) ?? "用户输入", intent, changedTaskIds);
        const warnings = tracer.detectSideEffects(intent, changedTaskIds, previousIntent);
        const warningSummary = tracer.formatWarningSummary(warnings);
        return {
          action: "mini_confirm",
          displayContent: [warningSummary, JSON.stringify(card, null, 2)].filter(Boolean).join("\n"),
        };
      },
      confirmMini: async (sessionId) => {
        const intent = pendingMiniIntents.get(sessionId) ?? latestIntents.get(sessionId);
        if (!intent) throw new Error(`没有可执行的迷你确认意图: ${sessionId}`);
        const changedTaskIds = rollbackSelections.get(sessionId) ?? intent.sub_tasks.map((t) => t.task_id);
        sendIfValid(ProcessEvent.ConfirmMini);
        tracer.logOperation(sessionId, "confirm_execution", changedTaskIds[0]);
        const partialIntent: CompiledIntent = {
          ...intent,
          sub_tasks: intent.sub_tasks.filter((task) => changedTaskIds.includes(task.task_id)),
        };
        pendingMiniIntents.delete(sessionId);
        return { action: "execute", injection: validator.generateExecutionInstruction(partialIntent) };
      },
    },
    state: {
      getState: () => stateMachine.state,
      getHistory: () => stateMachine.getHistory(),
    },
    trace: {
      getRecord: (sessionId) => tracer.getRecord(sessionId),
    },
  };
}
