/**
 * 结构化意图输出格式校验器
 *
 * 参考 PRD 3.3.2 节第二层保证：
 * - 必须包含 compiled_intent 标记
 * - 必须通过预定义 JSON Schema 校验
 * - 不符合标准的输出不会被展示
 */

import type { CompiledIntent } from "../types/intent.js";

export interface ValidationResult {
  valid: boolean;
  intent?: CompiledIntent;
  errors: ValidationError[];
}

export interface ValidationError {
  field: string;
  message: string;
}

const COMPILED_INTENT_MARKER = /```compiled_intent\s*\n([\s\S]*?)\n```/;

export class IntentValidator {
  validate(response: string): ValidationResult {
    const errors: ValidationError[] = [];

    const markerMatch = COMPILED_INTENT_MARKER.exec(response);
    if (!markerMatch) {
      errors.push({ field: "marker", message: "缺少 compiled_intent 标记" });
      return { valid: false, errors };
    }

    const jsonStr = markerMatch[1]!.trim();
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      errors.push({ field: "json", message: `JSON 解析失败: ${(e as Error).message}` });
      return { valid: false, errors };
    }

    const schemaErrors = this.validateSchema(parsed);
    errors.push(...schemaErrors);

    if (errors.length > 0) return { valid: false, errors };
    return { valid: true, intent: parsed as CompiledIntent, errors: [] };
  }

  private validateSchema(obj: unknown): ValidationError[] {
    const errors: ValidationError[] = [];
    const intent = obj as Record<string, unknown>;

    if (!intent.intent_id || typeof intent.intent_id !== "string") {
      errors.push({ field: "intent_id", message: "intent_id 必填且为字符串" });
    }
    if (!intent.intent_summary || typeof intent.intent_summary !== "string") {
      errors.push({ field: "intent_summary", message: "intent_summary 必填且为字符串" });
    }
    if (!Array.isArray(intent.sub_tasks)) {
      errors.push({ field: "sub_tasks", message: "sub_tasks 必填且为数组" });
    } else {
      (intent.sub_tasks as unknown[]).forEach((task, index) => {
        const t = task as Record<string, unknown>;
        if (!t.task_id || typeof t.task_id !== "string") {
          errors.push({ field: `sub_tasks[${index}].task_id`, message: "task_id 必填且为字符串" });
        }
        if (!t.tool_name || typeof t.tool_name !== "string") {
          errors.push({ field: `sub_tasks[${index}].tool_name`, message: "tool_name 必填且为字符串" });
        }
        if (!t.parameters || typeof t.parameters !== "object") {
          errors.push({ field: `sub_tasks[${index}].parameters`, message: "parameters 必填且为对象" });
        }
      });
    }
    return errors;
  }

  generateExecutionInstruction(intent: CompiledIntent): string {
    return [
      "以下为经过用户确认的最终结构化意图，直接执行，不要再次确认：",
      "",
      "```compiled_intent",
      JSON.stringify(intent, null, 2),
      "```",
      "",
      "请严格按照上述意图执行所有子任务。确认后即执行，不需要征求用户意见。",
    ].join("\n");
  }
}
