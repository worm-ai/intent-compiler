/**
 * 确认卡片渲染器（对比视图）
 *
 * 参考 PRD 3.2.3 节：
 * - 左侧：用户原话 / 对话摘要
 * - 右侧：AI 的结构化理解（可视化卡片，非原始 JSON）
 * - 操作按钮：取消、编辑重译、确认执行
 */

import type { CompiledIntent } from "../types/intent.js";

export interface SubTaskDisplay {
  task_id: string;
  action: string;
  parameters: Array<{ key: string; value: string }>;
  highlighted?: boolean;
  locked?: boolean;
}

export interface IntentDisplay {
  summary: string;
  sub_tasks: SubTaskDisplay[];
  context?: string;
}

export interface ContrastSection {
  title: string;
  user_side: string;
  ai_side: string;
}

export interface ConfirmationCard {
  user_summary: string;
  intent_display: IntentDisplay;
  contrast_sections: ContrastSection[];
}

const TOOL_NAME_MAP: Record<string, string> = {
  update_project_plan: "更新项目计划",
  send_instant_message: "发送即时消息",
  send_email: "发送邮件",
  modify_document: "修改文档",
  create_document: "创建文档",
  schedule_meeting: "安排会议",
  assign_task: "分配任务",
};

function describeTool(toolName: string): string {
  return TOOL_NAME_MAP[toolName] ?? toolName;
}

export class ConfirmationCardRenderer {
  render(userSummary: string, intent: CompiledIntent): ConfirmationCard {
    const subTasks: SubTaskDisplay[] = intent.sub_tasks.map((task) => ({
      task_id: task.task_id,
      action: describeTool(task.tool_name),
      parameters: Object.entries(task.parameters).map(([key, value]) => ({
        key,
        value: this.formatValue(value),
      })),
    }));

    const contrastSections: ContrastSection[] = [
      { title: "意图摘要", user_side: userSummary, ai_side: intent.intent_summary },
      ...intent.sub_tasks.map((task) => ({
        title: `子任务 ${task.task_id}`,
        user_side: this.inferUserIntent(task.tool_name, task.parameters),
        ai_side: `${describeTool(task.tool_name)}(${Object.entries(task.parameters)
          .map(([k, v]) => `${k}=${this.formatValue(v)}`)
          .join(", ")})`,
      })),
    ];

    return {
      user_summary: userSummary,
      intent_display: {
        summary: intent.intent_summary,
        sub_tasks: subTasks,
        context: intent.execution_context
          ? `上下文会话: ${intent.execution_context.parent_session_id ?? "当前会话"}`
          : undefined,
      },
      contrast_sections: contrastSections,
    };
  }

  renderRollback(userSummary: string, intent: CompiledIntent, highlightedIds: string[]): ConfirmationCard {
    const card = this.render(userSummary, intent);
    card.intent_display.sub_tasks = card.intent_display.sub_tasks.map((st) => ({
      ...st,
      highlighted: highlightedIds.includes(st.task_id),
      locked: !highlightedIds.includes(st.task_id),
    }));
    return card;
  }

  renderMini(userSummary: string, intent: CompiledIntent, changedIds: string[]): ConfirmationCard {
    const card = this.render(userSummary, intent);
    card.intent_display.sub_tasks = card.intent_display.sub_tasks.filter(
      (st) => changedIds.includes(st.task_id)
    );
    card.contrast_sections = card.contrast_sections.filter(
      (s) => !s.title.startsWith("子任务 ") || changedIds.some((id) => s.title.includes(id))
    );
    return card;
  }

  private formatValue(value: unknown): string {
    if (value === null || value === undefined) return "(空)";
    if (Array.isArray(value)) return value.map((v) => String(v)).join(", ");
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  }

  private inferUserIntent(toolName: string, params: Record<string, unknown>): string {
    switch (toolName) {
      case "update_project_plan":
        return `修改项目 ${params["project_id"] ?? "(项目)"} 的截止日期为 ${params["new_deadline"] ?? "(日期)"}`;
      case "send_email":
      case "send_instant_message":
        return `发送消息给 ${Array.isArray(params["recipient_ids"]) ? params["recipient_ids"].join(", ") : "(收件人)"}`;
      case "modify_document":
        return `修改文档 "${params["document_id"] ?? "(文档)"}"`;
      default:
        return `${describeTool(toolName)}`;
    }
  }
}
