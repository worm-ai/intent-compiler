/**
 * Hook 事件类型定义
 *
 * 参考 PRD 5.5 节的关键接口逻辑：
 * - on_user_input: 拦截用户输入，触发歧义评估流程
 * - on_ai_response: 拦截 AI 回复，检测结构化意图 JSON
 * - 注入系统指令: 将评估/澄清/执行指令注入对话上下文
 * - 注入执行指令: 将用户确认后的最终意图 JSON 注入
 */

import type { CompiledIntent, SystemInstruction, UserInputEvent, AIResponseEvent } from "../types/intent.js";

/** Hook 拦截阶段 */
export type HookPhase = "pre_process" | "post_process";

/** Hook 处理器签名 */
export type UserInputHandler = (event: UserInputEvent) => Promise<UserInputResult>;
export type AIResponseHandler = (event: AIResponseEvent) => Promise<AIResponseResult>;

/** 用户输入处理结果 */
export interface UserInputResult {
  /** 是否继续正常流程 */
  should_continue: boolean;
  /** 注入的系统指令（如果有） */
  injection?: SystemInstruction;
}

/** AI 回复处理结果 */
export interface AIResponseResult {
  /** 是否拦截 AI 回复（不展示给用户） */
  should_intercept: boolean;
  /** 拦截后替换的展示内容 */
  display_content?: string;
  /** 提取的结构化意图 */
  parsed_intent?: CompiledIntent;
  /** 注入的后续指令（如执行指令） */
  injection?: SystemInstruction;
}

/** Hook 管理器配置 */
export interface HookManagerConfig {
  on_user_input?: UserInputHandler;
  on_ai_response?: AIResponseHandler;
}

/** Hook 管理器 - 拦截用户输入和 AI 回复 */
export class HookManager {
  private userInputHandler?: UserInputHandler;
  private aiResponseHandler?: AIResponseHandler;

  constructor(config: HookManagerConfig = {}) {
    this.userInputHandler = config.on_user_input;
    this.aiResponseHandler = config.on_ai_response;
  }

  /** 注册用户输入处理器 */
  onUserInput(handler: UserInputHandler): void {
    this.userInputHandler = handler;
  }

  /** 注册 AI 回复处理器 */
  onAIResponse(handler: AIResponseHandler): void {
    this.aiResponseHandler = handler;
  }

  /** 处理用户输入事件 */
  async handleUserInput(event: UserInputEvent): Promise<UserInputResult> {
    if (!this.userInputHandler) {
      return { should_continue: true };
    }
    return this.userInputHandler(event);
  }

  /** 处理 AI 回复事件 */
  async handleAIResponse(event: AIResponseEvent): Promise<AIResponseResult> {
    if (!this.aiResponseHandler) {
      return { should_intercept: false };
    }
    return this.aiResponseHandler(event);
  }
}
