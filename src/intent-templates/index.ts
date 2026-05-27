/**
 * 意图模板库
 * 参考 PRD 7.2 节 P2：针对不同领域预置结构化意图模板
 */

import type { CompiledIntent } from "../types/intent.js";

export type TemplateDomain = "coding" | "project_management" | "document_processing" | "communication";

export interface SubTaskTemplate {
  task_id: string;
  tool_name: string;
  default_parameters: Record<string, unknown>;
  parameter_descriptions: Record<string, string>;
}

export interface IntentTemplate {
  id: string;
  domain: TemplateDomain;
  title: string;
  description: string;
  keywords: string[];
  intent_summary_template: string;
  sub_task_templates: SubTaskTemplate[];
}

export interface TemplateMatch {
  template: IntentTemplate;
  score: number;
  matched_keywords: string[];
}

// ── 编码领域 ───────────────────────────────────────

const CODING_TEMPLATES: IntentTemplate[] = [
  {
    id: "coding-modify", domain: "coding", title: "修改代码",
    description: "修改现有代码文件的内容",
    keywords: ["修改代码", "改代码", "改一下代码", "重构", "优化代码", "修复bug", "改bug", "bug"],
    intent_summary_template: "修改代码文件",
    sub_task_templates: [
      { task_id: "t1", tool_name: "modify_file", default_parameters: { file_path: "", changes: "" }, parameter_descriptions: { file_path: "文件路径", changes: "修改内容描述" } },
    ],
  },
  {
    id: "coding-create", domain: "coding", title: "创建代码文件",
    description: "创建新的代码文件",
    keywords: ["创建文件", "新建文件", "新建代码", "创建代码", "写代码"],
    intent_summary_template: "创建新代码文件",
    sub_task_templates: [
      { task_id: "t1", tool_name: "create_file", default_parameters: { file_path: "", content: "" }, parameter_descriptions: { file_path: "文件路径和名称", content: "文件内容" } },
    ],
  },
  {
    id: "coding-test", domain: "coding", title: "运行测试",
    description: "运行测试并查看结果",
    keywords: ["运行测试", "跑测试", "测试代码", "单元测试", "测试"],
    intent_summary_template: "运行测试",
    sub_task_templates: [
      { task_id: "t1", tool_name: "run_tests", default_parameters: { test_path: "", test_runner: "vitest" }, parameter_descriptions: { test_path: "测试文件路径", test_runner: "测试运行器" } },
    ],
  },
  {
    id: "coding-debug", domain: "coding", title: "调试代码",
    description: "分析错误日志并定位问题",
    keywords: ["调试", "调试代码", "报错", "错误", "异常", "崩溃"],
    intent_summary_template: "调试代码定位问题",
    sub_task_templates: [
      { task_id: "t1", tool_name: "analyze_error", default_parameters: { error_log: "", expected_behavior: "" }, parameter_descriptions: { error_log: "错误日志", expected_behavior: "预期行为" } },
    ],
  },
];

// ── 项目管理领域 ───────────────────────────────────

const PROJECT_TEMPLATES: IntentTemplate[] = [
  {
    id: "pm-update-deadline", domain: "project_management", title: "修改截止日期",
    description: "修改项目或任务的截止日期",
    keywords: ["修改截止", "改截止", "改成", "延期", "提前", "推迟", "改日期", "修改日期", "截止日期"],
    intent_summary_template: "修改项目截止日期",
    sub_task_templates: [
      { task_id: "t1", tool_name: "update_project_plan", default_parameters: { project_id: "", new_deadline: "" }, parameter_descriptions: { project_id: "项目标识", new_deadline: "新截止日期" } },
    ],
  },
  {
    id: "pm-assign-task", domain: "project_management", title: "分配任务",
    description: "将任务分配给指定人员",
    keywords: ["分配任务", "指派", "安排任务", "分配工作", "交给"],
    intent_summary_template: "分配任务",
    sub_task_templates: [
      { task_id: "t1", tool_name: "assign_task", default_parameters: { task_name: "", assignee: "", deadline: "" }, parameter_descriptions: { task_name: "任务名称", assignee: "负责人", deadline: "截止日期" } },
    ],
  },
  {
    id: "pm-notify", domain: "project_management", title: "通知成员",
    description: "向项目成员发送通知",
    keywords: ["通知", "告诉", "知会", "提醒", "通知成员", "发通知"],
    intent_summary_template: "通知项目成员",
    sub_task_templates: [
      { task_id: "t1", tool_name: "send_instant_message", default_parameters: { recipient_ids: [], message_template: "" }, parameter_descriptions: { recipient_ids: "收件人列表", message_template: "消息模板" } },
    ],
  },
];

// ── 文档处理领域 ───────────────────────────────────

const DOCUMENT_TEMPLATES: IntentTemplate[] = [
  {
    id: "doc-create", domain: "document_processing", title: "创建文档",
    description: "创建新文档或报告",
    keywords: ["创建文档", "新建文档", "写文档", "创建报告", "写报告"],
    intent_summary_template: "创建文档",
    sub_task_templates: [
      { task_id: "t1", tool_name: "create_document", default_parameters: { title: "", format: "markdown", content: "" }, parameter_descriptions: { title: "文档标题", format: "文档格式", content: "文档内容" } },
    ],
  },
  {
    id: "doc-modify", domain: "document_processing", title: "修改文档",
    description: "修改现有文档内容",
    keywords: ["修改文档", "修改一下", "编辑文档", "更新文档", "改文档"],
    intent_summary_template: "修改文档",
    sub_task_templates: [
      { task_id: "t1", tool_name: "modify_document", default_parameters: { document_id: "", changes: "" }, parameter_descriptions: { document_id: "文档标识", changes: "修改内容" } },
    ],
  },
  {
    id: "doc-format", domain: "document_processing", title: "格式化文档",
    description: "整理文档格式和排版",
    keywords: ["格式化", "排版", "整理格式", "格式整理"],
    intent_summary_template: "格式化文档",
    sub_task_templates: [
      { task_id: "t1", tool_name: "format_document", default_parameters: { document_id: "", format_style: "default" }, parameter_descriptions: { document_id: "文档标识", format_style: "格式风格" } },
    ],
  },
];

// ── 通信领域 ───────────────────────────────────────

const COMMUNICATION_TEMPLATES: IntentTemplate[] = [
  {
    id: "comm-email", domain: "communication", title: "发送邮件",
    description: "发送电子邮件",
    keywords: ["发邮件", "发送邮件", "写邮件", "邮件通知"],
    intent_summary_template: "发送邮件",
    sub_task_templates: [
      { task_id: "t1", tool_name: "send_email", default_parameters: { to: "", subject: "", body: "" }, parameter_descriptions: { to: "收件人", subject: "邮件主题", body: "邮件正文" } },
    ],
  },
];

// ── 导出 ───────────────────────────────────────────

export const ALL_PREDEFINED_TEMPLATES: IntentTemplate[] = [
  ...CODING_TEMPLATES, ...PROJECT_TEMPLATES, ...DOCUMENT_TEMPLATES, ...COMMUNICATION_TEMPLATES,
];

export function getTemplatesByDomain(domain: TemplateDomain): IntentTemplate[] {
  return ALL_PREDEFINED_TEMPLATES.filter((t) => t.domain === domain);
}

export function listDomains(): TemplateDomain[] {
  return ["coding", "project_management", "document_processing", "communication"];
}

// ── 匹配器 ─────────────────────────────────────────

export class IntentTemplateMatcher {
  private templates: IntentTemplate[];

  constructor(templates?: IntentTemplate[]) {
    this.templates = templates ?? ALL_PREDEFINED_TEMPLATES;
  }

  match(userInput: string, topK: number = 3): TemplateMatch[] {
    const results: TemplateMatch[] = [];
    for (const template of this.templates) {
      const matchedKeywords = template.keywords.filter((kw) => userInput.includes(kw));
      if (matchedKeywords.length > 0) {
        const keywordRatio = matchedKeywords.length / template.keywords.length;
        const coverage = matchedKeywords.reduce((sum, kw) => sum + kw.length, 0) / Math.max(userInput.length, 1);
        const score = Math.min(keywordRatio * 0.7 + coverage * 0.3, 1.0);
        results.push({ template, score, matched_keywords: matchedKeywords });
      }
    }
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }

  instantiate(template: IntentTemplate, parameters: Record<string, Record<string, unknown>>): CompiledIntent {
    return {
      intent_id: `template_${template.id}_${Date.now()}`,
      intent_summary: template.intent_summary_template,
      sub_tasks: template.sub_task_templates.map((st) => ({
        task_id: st.task_id,
        tool_name: st.tool_name,
        parameters: { ...st.default_parameters, ...(parameters[st.task_id] ?? {}) },
      })),
    };
  }
}
