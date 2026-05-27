/**
 * 流程状态机状态定义
 *
 * 参考 PRD 4.1 节的状态流转图：
 *
 * 用户输入 → 拦截输入 → 歧义评估 → [澄清对话] → 生成意图 → 拦截输出
 * → 渲染确认卡 → 用户操作(取消/编辑重译/确认执行)
 * → 注入执行指令 → AI 执行 → 展示结果 → [差异回退]
 */

/** 流程状态枚举 - 匹配 PRD 4.1 状态流转图 */
export enum ProcessState {
  /** 初始状态，等待用户输入 */
  Idle = "idle",
  /** Skills 已拦截用户输入，等待歧义评估 */
  Evaluating = "evaluating",
  /** AI 正在与用户进行澄清对话 */
  Clarifying = "clarifying",
  /** 意图已生成，等待用户确认 */
  AwaitingConfirmation = "awaiting_confirmation",
  /** 用户正在编辑意图卡片 */
  Editing = "editing",
  /** 用户已确认，正在执行 */
  Executing = "executing",
  /** 差异回退：全卡锁定，子任务高亮可编辑 */
  RollbackEditing = "rollback_editing",
  /** 迷你确认：仅展示修改部分，等待确认 */
  AwaitingMiniConfirmation = "awaiting_mini_confirmation",
  /** 流程终止（取消或完成） */
  Terminated = "terminated",
}

/** 流程事件枚举 */
export enum ProcessEvent {
  /** 收到用户输入 */
  UserInputReceived = "user_input_received",
  /** 歧义评估完成（低歧义） */
  AssessmentLowAmbiguity = "assessment_low_ambiguity",
  /** 歧义评估完成（高歧义） */
  AssessmentHighAmbiguity = "assessment_high_ambiguity",
  /** 澄清对话完成 */
  ClarificationComplete = "clarification_complete",
  /** 意图 JSON 生成完成 */
  IntentGenerated = "intent_generated",
  /** 用户点击确认执行 */
  ConfirmExecute = "confirm_execute",
  /** 用户点击编辑重译 */
  EditRetranslate = "edit_retranslate",
  /** 用户提交编辑 */
  EditSubmitted = "edit_submitted",
  /** 用户点击取消 */
  Cancel = "cancel",
  /** 执行完成 */
  ExecutionComplete = "execution_complete",
  /** 用户对子任务标记"没做好" */
  MarkNotDone = "mark_not_done",
  /** 用户提交差异回退编辑 */
  RollbackEditSubmitted = "rollback_edit_submitted",
  /** 用户确认迷你确认卡 */
  ConfirmMini = "confirm_mini",
  /** 用户设置跳过迷你确认卡 */
  SkipMiniConfirmation = "skip_mini_confirmation",
}

/** 状态转移表条目 */
export interface Transition {
  from: ProcessState;
  event: ProcessEvent;
  to: ProcessState;
  /** 转移的描述 */
  description: string;
}

/** 完整状态转移表 (PRD 4.1 + 4.2) */
export const TRANSITIONS: Transition[] = [
  // Idle → Evaluating: 用户输入被拦截
  { from: ProcessState.Idle, event: ProcessEvent.UserInputReceived, to: ProcessState.Evaluating, description: "拦截用户输入，触发歧义评估流程" },
  // Evaluating → Idle（低歧义时直接走IntentGenerated也一样…）
  { from: ProcessState.Evaluating, event: ProcessEvent.AssessmentLowAmbiguity, to: ProcessState.AwaitingConfirmation, description: "低歧义，直接生成意图卡片等待确认" },
  { from: ProcessState.Evaluating, event: ProcessEvent.AssessmentHighAmbiguity, to: ProcessState.Clarifying, description: "高歧义，进入澄清对话" },
  // Clarifying → Evaluating（信息充分后重新评估）
  { from: ProcessState.Clarifying, event: ProcessEvent.ClarificationComplete, to: ProcessState.AwaitingConfirmation, description: "澄清完成，信息充分，生成意图" },
  // AwaitingConfirmation 下的用户操作
  { from: ProcessState.AwaitingConfirmation, event: ProcessEvent.ConfirmExecute, to: ProcessState.Executing, description: "用户确认执行，注入执行指令" },
  { from: ProcessState.AwaitingConfirmation, event: ProcessEvent.EditRetranslate, to: ProcessState.Editing, description: "用户点击编辑重译，进入编辑模式" },
  { from: ProcessState.AwaitingConfirmation, event: ProcessEvent.Cancel, to: ProcessState.Terminated, description: "用户取消操作，流程终止" },
  // Editing → Evaluating（编辑后重新评估）
  { from: ProcessState.Editing, event: ProcessEvent.EditSubmitted, to: ProcessState.Evaluating, description: "用户提交编辑，重新进入歧义评估" },
  { from: ProcessState.Editing, event: ProcessEvent.Cancel, to: ProcessState.Terminated, description: "编辑中取消，流程终止" },
  // Executing → Idle（执行完成）
  { from: ProcessState.Executing, event: ProcessEvent.ExecutionComplete, to: ProcessState.Idle, description: "执行完成，回到空闲等待下一条输入" },
  // Executing → RollbackEditing（子任务不满）
  { from: ProcessState.Executing, event: ProcessEvent.MarkNotDone, to: ProcessState.RollbackEditing, description: "用户对子任务标记没做好，进入差异回退" },
  // RollbackEditing → AwaitingMiniConfirmation
  { from: ProcessState.RollbackEditing, event: ProcessEvent.RollbackEditSubmitted, to: ProcessState.AwaitingMiniConfirmation, description: "用户提交回退编辑，展示迷你确认卡" },
  { from: ProcessState.RollbackEditing, event: ProcessEvent.Cancel, to: ProcessState.Terminated, description: "回退编辑中取消，流程终止" },
  // AwaitingMiniConfirmation → Executing
  { from: ProcessState.AwaitingMiniConfirmation, event: ProcessEvent.ConfirmMini, to: ProcessState.Executing, description: "用户确认迷你卡，仅重新执行该子任务" },
  { from: ProcessState.AwaitingMiniConfirmation, event: ProcessEvent.SkipMiniConfirmation, to: ProcessState.Executing, description: "有经验用户跳过迷你确认，直接执行" },
  { from: ProcessState.AwaitingMiniConfirmation, event: ProcessEvent.Cancel, to: ProcessState.Terminated, description: "迷你确认中取消，流程终止" },
];

/** 获取给定状态和事件的转移目标 */
export function getNextState(from: ProcessState, event: ProcessEvent): ProcessState | undefined {
  return TRANSITIONS.find((t) => t.from === from && t.event === event)?.to;
}

/** 检查转移是否合法 */
export function isValidTransition(from: ProcessState, event: ProcessEvent): boolean {
  return getNextState(from, event) !== undefined;
}
