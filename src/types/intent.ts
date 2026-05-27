/**
 * 结构化意图类型定义
 *
 * 参考 PRD 3.3.3 节的结构化意图示例。
 * 意图采用 意图 → 子任务 → 动作+参数 的树形结构。
 */

/** 工具调用参数（key-value 映射） */
export interface ToolParameter {
  [key: string]: unknown;
}

/** 单个子任务 */
export interface SubTask {
  /** 子任务唯一标识 */
  task_id: string;
  /** 工具名称 */
  tool_name: string;
  /** 工具调用参数 */
  parameters: ToolParameter;
}

/** 已消歧的引用上下文 */
export interface ResolvedReferences {
  [naturalLanguagePhrase: string]: string;
}

/** 执行上下文快照 */
export interface ExecutionContext {
  /** 引用消歧记录：自然语言短语 → 已消歧的具体实例 */
  resolved_references: ResolvedReferences;
  /** 来源会话 ID */
  parent_session_id?: string;
}

/** 确认后的结构化意图 */
export interface CompiledIntent {
  /** 意图唯一标识 */
  intent_id: string;
  /** 意图摘要（人可读） */
  intent_summary: string;
  /** 子任务列表 */
  sub_tasks: SubTask[];
  /** 执行上下文 */
  execution_context?: ExecutionContext;
}

// ── 意图编辑相关 ──────────────────────────────────────

/** 触发源枚举 */
export type TriggerSource =
  | "user_initial_input"
  | "user_edit_expression"
  | "ai_clarification_answer"
  | "execution_feedback_loop";

/** 关键操作类型 */
export type OperationType =
  | "cancel"
  | "confirm_execution"
  | "start_edit"
  | "trigger_clarification"
  | "mark_not_done";

/** 单个操作日志 */
export interface OperationLog {
  operation: OperationType;
  timestamp: string;
  /** 关联的 task_id（对于子任务级别的操作） */
  task_id?: string;
}

/** 演化链中的单个版本 */
export interface IntentVersion {
  version_index: number;
  timestamp: string;
  trigger: TriggerSource;
  intent_snapshot: CompiledIntent;
  /** 相对于上一版本的 JSON Patch */
  diff?: Record<string, unknown>;
}

/** 完整意图编译记录 */
export interface IntentCompilationRecord {
  session_id: string;
  versions: IntentVersion[];
  operation_logs: OperationLog[];
  created_at: string;
  updated_at: string;
}

// ── Hook 相关 ─────────────────────────────────────────

/** 用户输入拦截事件 */
export interface UserInputEvent {
  raw_input: string;
  session_id: string;
  timestamp: string;
}

/** AI 回复拦截事件 */
export interface AIResponseEvent {
  content: string;
  session_id: string;
  timestamp: string;
  /** 是否为结构化意图 JSON */
  is_compiled_intent: boolean;
}

/** 需要注入的系统指令 */
export interface SystemInstruction {
  role: "system";
  content: string;
  session_id: string;
}
