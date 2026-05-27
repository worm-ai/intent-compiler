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
import { AmbiguityAssessor, AmbiguityType } from "./ambiguity/index.js";
import { IntentValidator } from "./validator/index.js";
import { ConfirmationCardRenderer } from "./renderer/index.js";
import { EvolutionTracer } from "./tracing/index.js";
import { PreferencesManager } from "./preferences/index.js";
import { IntentTemplateMatcher } from "./intent-templates/index.js";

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
  state: {
    getState: () => ProcessState;
    getHistory: () => Array<{ from: ProcessState; to: ProcessState; event: ProcessEvent; timestamp: string }>;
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
  const templateMatcher = new IntentTemplateMatcher();

  const hookManager = new HookManager({
    on_user_input: async (event) => {
      const result = assessor.assess(event.raw_input);

      if (result.needs_clarification && prefs.shouldClarify(result.ambiguity_score)) {
        stateMachine.send(ProcessEvent.AssessmentHighAmbiguity);
        // 生成反问指令注入系统提示
        const clarificationInjection = {
          role: "system" as const,
          content: `请对用户的输入进行澄清反问，模糊点：${result.matches.map((m) => m.suggestion).join("；")}`,
          session_id: event.session_id,
        };
        return { should_continue: true, injection: clarificationInjection };
      }

      stateMachine.send(ProcessEvent.AssessmentLowAmbiguity);
      return { should_continue: true };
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

        stateMachine.send(ProcessEvent.IntentGenerated);
        const card = renderer.render("用户输入", validation.intent!);

        return {
          should_intercept: true,
          display_content: JSON.stringify(card, null, 2),
          parsed_intent: validation.intent,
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
          return { action: "clarify", injection: result.injection.content };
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
    state: {
      getState: () => stateMachine.state,
      getHistory: () => stateMachine.getHistory(),
    },
  };
}
