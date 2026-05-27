/**
 * 演化链追溯模块 + 副作用检测增强
 * 参考 PRD 3.4 节 + 3.2.5 节副作用提醒
 */

import type { CompiledIntent, IntentCompilationRecord, IntentVersion, TriggerSource, OperationType } from "../types/intent.js";

// ── JSON Patch ─────────────────────────────────────

export interface JsonPatchOp {
  op: "add" | "remove" | "replace";
  path: string;
  value?: unknown;
}

// ── 副作用警告 ────────────────────────────────────

export type WarningSeverity = "info" | "warning" | "critical";

export interface SideEffectWarning {
  severity: WarningSeverity;
  description: string;
  affected_task_ids: string[];
  source_task_id: string;
}

// ── 主类 ──────────────────────────────────────────

export class EvolutionTracer {
  private records: Map<string, IntentCompilationRecord> = new Map();

  createRecord(sessionId: string): IntentCompilationRecord {
    const record: IntentCompilationRecord = {
      session_id: sessionId,
      versions: [],
      operation_logs: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.records.set(sessionId, record);
    return record;
  }

  addVersion(sessionId: string, intent: CompiledIntent, trigger: TriggerSource, previousIntent?: CompiledIntent): IntentVersion | null {
    const record = this.records.get(sessionId);
    if (!record) return null;
    const versionIndex = record.versions.length + 1;
    const diff = previousIntent ? this.computeDiff(previousIntent, intent) : undefined;
    const version: IntentVersion = {
      version_index: versionIndex,
      timestamp: new Date().toISOString(),
      trigger,
      intent_snapshot: { ...intent },
      diff: diff ? { operations: diff } : undefined,
    };
    record.versions.push(version);
    record.updated_at = new Date().toISOString();
    return version;
  }

  logOperation(sessionId: string, operation: OperationType, taskId?: string): void {
    const record = this.records.get(sessionId);
    if (!record) return;
    record.operation_logs.push({ operation, timestamp: new Date().toISOString(), task_id: taskId });
    record.updated_at = new Date().toISOString();
  }

  getRecord(sessionId: string): IntentCompilationRecord | undefined {
    return this.records.get(sessionId);
  }

  computeDiff(before: CompiledIntent, after: CompiledIntent): JsonPatchOp[] {
    const ops: JsonPatchOp[] = [];
    if (before.intent_summary !== after.intent_summary) {
      ops.push({ op: "replace", path: "/intent_summary", value: after.intent_summary });
    }
    const beforeMap = new Map(before.sub_tasks.map((t) => [t.task_id, t]));
    const afterMap = new Map(after.sub_tasks.map((t) => [t.task_id, t]));
    for (const [id, task] of afterMap) {
      if (!beforeMap.has(id)) ops.push({ op: "add", path: `/sub_tasks/${id}`, value: task });
    }
    for (const [id] of beforeMap) {
      if (!afterMap.has(id)) ops.push({ op: "remove", path: `/sub_tasks/${id}` });
    }
    for (const [id, afterTask] of afterMap) {
      const beforeTask = beforeMap.get(id);
      if (beforeTask) {
        if (beforeTask.tool_name !== afterTask.tool_name) {
          ops.push({ op: "replace", path: `/sub_tasks/${id}/tool_name`, value: afterTask.tool_name });
        }
        if (JSON.stringify(beforeTask.parameters) !== JSON.stringify(afterTask.parameters)) {
          ops.push({ op: "replace", path: `/sub_tasks/${id}/parameters`, value: afterTask.parameters });
        }
      }
    }
    return ops;
  }

  // ── 副作用检测增强 ─────────────────────────────

  /**
   * 检测局部修改的副作用
   * 返回结构化警告列表
   */
  detectSideEffects(intent: CompiledIntent, changedTaskIds: string[], previousIntent?: CompiledIntent): SideEffectWarning[] {
    const warnings: SideEffectWarning[] = [];
    const changedTasks = intent.sub_tasks.filter((t) => changedTaskIds.includes(t.task_id));
    const unchangedTasks = intent.sub_tasks.filter((t) => !changedTaskIds.includes(t.task_id));

    for (const changed of changedTasks) {
      const paramsJson = JSON.stringify(changed.parameters);

      // 1. 模板引用检测：参数中的 {ref} 是否被其他任务引用
      const refs = this.extractReferences(paramsJson);
      for (const other of unchangedTasks) {
        const otherParamsJson = JSON.stringify(other.parameters);
        for (const ref of refs) {
          if (otherParamsJson.includes(ref)) {
            warnings.push({
              severity: "warning",
              description: `子任务 ${changed.task_id} 修改了 "${ref}"，而子任务 ${other.task_id}（${other.tool_name}）的参数中引用了该值，数据可能不一致。`,
              affected_task_ids: [other.task_id],
              source_task_id: changed.task_id,
            });
          }
        }
      }

      // 2. 参数值交叉检测：修改的值是否在其他任务的参数中以相同键出现
      if (previousIntent) {
        const prevTask = previousIntent.sub_tasks.find((t) => t.task_id === changed.task_id);
        if (prevTask) {
          for (const [key, newVal] of Object.entries(changed.parameters)) {
            const oldVal = (prevTask.parameters as Record<string, unknown>)[key];
            if (oldVal !== undefined && JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
              // 这个参数值变化了，检查其他任务是否使用了相同的值
              for (const other of unchangedTasks) {
                const otherParams = other.parameters as Record<string, unknown>;
                for (const [otherKey, otherVal] of Object.entries(otherParams)) {
                  if (JSON.stringify(otherVal) === JSON.stringify(oldVal)) {
                    warnings.push({
                      severity: "info",
                      description: `子任务 ${changed.task_id} 的 "${key}" 从 ${JSON.stringify(oldVal)} 变为 ${JSON.stringify(newVal)}，子任务 ${other.task_id}（${other.tool_name}）的 "${otherKey}" 使用了相同的旧值，请确认是否需要同步更新。`,
                      affected_task_ids: [other.task_id],
                      source_task_id: changed.task_id,
                    });
                  }
                }
              }
            }
          }
        }
      }

      // 3. 时间/日期一致性检测
      for (const [key, val] of Object.entries(changed.parameters)) {
        if (typeof val === "string" && this.isDateLike(val)) {
          for (const other of unchangedTasks) {
            const otherParams = other.parameters as Record<string, unknown>;
            for (const [otherKey, otherVal] of Object.entries(otherParams)) {
              if (typeof otherVal === "string" && this.isDateLike(otherVal) && val !== otherVal) {
                warnings.push({
                  severity: "warning",
                  description: `子任务 ${changed.task_id} 的日期 "${key}" 修改为 ${val}，但子任务 ${other.task_id}（${other.tool_name}）的 "${otherKey}" 仍为 ${otherVal}，可能存在日期不一致。`,
                  affected_task_ids: [other.task_id],
                  source_task_id: changed.task_id,
                });
              }
            }
          }
        }
      }
    }

    return warnings;
  }

  /**
   * 生成人类可读的警告摘要（用于 UI 展示）
   */
  formatWarningSummary(warnings: SideEffectWarning[]): string {
    if (warnings.length === 0) return "";
    const lines: string[] = ["⚠️ 以下修改可能产生副作用："];
    for (const w of warnings) {
      const tag = w.severity === "critical" ? "🔴" : w.severity === "warning" ? "🟡" : "🔵";
      lines.push(`  ${tag} ${w.description}`);
    }
    lines.push("请确认是否继续执行。");
    return lines.join("\n");
  }

  // ── 私有方法 ────────────────────────────────────

  private extractReferences(params: string): string[] {
    const refs: string[] = [];
    const pattern = /\{(\w+)\}/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(params)) !== null) {
      refs.push(match[1]!);
    }
    return refs;
  }

  private isDateLike(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}/.test(value) || /^下[周星月]/.test(value) || /^明[天日年]/.test(value);
  }
}
