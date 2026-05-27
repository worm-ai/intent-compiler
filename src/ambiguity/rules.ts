/**
 * 歧义检测规则集
 *
 * 参考 PRD 3.2.1 节：
 * - 预定义规则集：包含必须澄清的歧义模式
 * - 模糊指代（那个、他们组）
 * - 缺省上下文（那个文档）
 * - 有多种等效解释的参数
 *
 * 注意：中文字符不使用 \b 边界，改用直接匹配模式。
 */

/** 歧义类型枚举 */
export enum AmbiguityType {
  /** 模糊指代：那个、他们、这、那个文档 */
  FuzzyReference = "fuzzy_reference",
  /** 缺省上下文：缺少必要的上下文信息 */
  MissingContext = "missing_context",
  /** 多义参数：有多种等效解释 */
  AmbiguousParameter = "ambiguous_parameter",
  /** 不完整指令：缺少必要信息 */
  IncompleteInstruction = "incomplete_instruction",
}

/** 歧义检测结果 */
export interface AmbiguityMatch {
  type: AmbiguityType;
  /** 匹配的原文片段 */
  matched_text: string;
  /** 置信度 (0-1) */
  confidence: number;
  /** 建议的反问提示 */
  suggestion: string;
}

/** 歧义检测规则 */
export interface AmbiguityRule {
  type: AmbiguityType;
  /** 匹配模式（正则表达式） */
  pattern: RegExp;
  /** 描述 */
  description: string;
  /** 反问提示模板 */
  clarificationPrompt: string;
  /** 权重系数 (0-1) */
  weight: number;
}

// ── 规则集 ──────────────────────────────────────────────

/** 模糊指代检测规则 */
const FUZZY_REFERENCE_RULES: AmbiguityRule[] = [
  {
    type: AmbiguityType.FuzzyReference,
    pattern: /那个|这个/g,
    description: "未明确的指代词",
    clarificationPrompt: "'{matched_text}' 具体指什么？请提供明确的名称或标识。",
    weight: 0.8,
  },
  {
    type: AmbiguityType.FuzzyReference,
    pattern: /他们|她们|它们/g,
    description: "未明确的主体指代",
    clarificationPrompt: "'{matched_text}' 具体指代哪些人或事物？请列出具体名称或角色。",
    weight: 0.8,
  },
  {
    type: AmbiguityType.FuzzyReference,
    pattern: /那个文档|那个文件|那个项目/g,
    description: "缺上下文的文档/项目指代",
    clarificationPrompt: "'{matched_text}' 是当前打开的这个，还是其他某个文档/项目？",
    weight: 0.9,
  },
  {
    type: AmbiguityType.FuzzyReference,
    pattern: /他们组|她们组/g,
    description: "未明确列出的人或组",
    clarificationPrompt: "'{matched_text}' 具体指哪些人？请列出姓名或角色。",
    weight: 0.85,
  },
  {
    type: AmbiguityType.FuzzyReference,
    pattern: /上回|上次那个|之前那个/g,
    description: "引用历史上下文中未明确的实体",
    clarificationPrompt: "'{matched_text}' 具体指哪个任务、项目或文件？请提供标识。",
    weight: 0.75,
  },
];

/** 缺省上下文检测规则 */
const MISSING_CONTEXT_RULES: AmbiguityRule[] = [
  {
    type: AmbiguityType.MissingContext,
    pattern: /(?:^|[^组])文档(?!名|名称|id|ID|标题|路径|的|里|中)/g,
    description: "未指定哪个文档",
    clarificationPrompt: "请问是哪个文档？请提供文档名称或路径。",
    weight: 0.7,
  },
  {
    type: AmbiguityType.MissingContext,
    pattern: /改成|改为|修改成/g,
    description: "缺少目标值",
    clarificationPrompt: "请问要改成什么值？请提供具体的目标内容。",
    weight: 0.6,
  },
  {
    type: AmbiguityType.MissingContext,
    pattern: /通知|告诉|知会/g,
    description: "缺少接收人和通知内容",
    clarificationPrompt: "请问要通知谁？通知什么内容？通过什么方式？",
    weight: 0.65,
  },
  {
    type: AmbiguityType.MissingContext,
    pattern: /发邮件|发送邮件/g,
    description: "缺少收件人、主题或正文",
    clarificationPrompt: "请问邮件发给谁？主题和正文是什么？",
    weight: 0.6,
  },
];

/** 多义参数检测规则 */
const AMBIGUOUS_PARAMETER_RULES: AmbiguityRule[] = [
  {
    type: AmbiguityType.AmbiguousParameter,
    pattern: /尽快|赶紧|马上/g,
    description: "不明确的截止日期或优先级",
    clarificationPrompt: "'{matched_text}' 具体指多久完成？请提供具体的截止时间。",
    weight: 0.5,
  },
  {
    type: AmbiguityType.AmbiguousParameter,
    pattern: /下周五|下周一|下周/g,
    description: "模糊的日期指代",
    clarificationPrompt: "'{matched_text}' 指的是哪一天？请确认具体日期。",
    weight: 0.7,
  },
  {
    type: AmbiguityType.AmbiguousParameter,
    pattern: /几个|一些|部分/g,
    description: "不明确的数量",
    clarificationPrompt: "'{matched_text}' 具体是多少？请提供具体数量或范围。",
    weight: 0.4,
  },
];

/** 不完整指令检测规则 */
const INCOMPLETE_INSTRUCTION_RULES: AmbiguityRule[] = [
  {
    type: AmbiguityType.IncompleteInstruction,
    pattern: /帮我(?!.*(?:什么|如何|怎么))/,
    description: "指令缺少具体操作内容",
    clarificationPrompt: "请问需要帮你做什么具体操作？",
    weight: 0.3,
  },
  {
    type: AmbiguityType.IncompleteInstruction,
    pattern: /处理|操作|弄/g,
    description: "操作动词过于模糊",
    clarificationPrompt: "请问具体要执行什么操作？请提供明确的指令。",
    weight: 0.5,
  },
];

/** 完整规则集 */
export const ALL_AMBIGUITY_RULES: AmbiguityRule[] = [
  ...FUZZY_REFERENCE_RULES,
  ...MISSING_CONTEXT_RULES,
  ...AMBIGUOUS_PARAMETER_RULES,
  ...INCOMPLETE_INSTRUCTION_RULES,
];

/** 按类型获取规则 */
export function getRulesByType(type: AmbiguityType): AmbiguityRule[] {
  return ALL_AMBIGUITY_RULES.filter((r) => r.type === type);
}
