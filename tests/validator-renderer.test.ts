import { describe, it, expect } from "vitest";
import { IntentValidator } from "../src/validator/index.js";
import { ConfirmationCardRenderer } from "../src/renderer/index.js";
import type { CompiledIntent } from "../src/types/intent.js";

// ── IntentValidator 测试 ───────────────────────────────

const VALID_RESPONSE = [
  "好的，我来生成结构化意图。",
  "",
  "```compiled_intent",
  JSON.stringify({
    intent_id: "exec_20260527_001",
    intent_summary: "推迟项目计划并提醒测试组",
    sub_tasks: [
      {
        task_id: "t1",
        tool_name: "update_project_plan",
        parameters: { project_id: "proj_987654", new_deadline: "2026-06-03" },
      },
      {
        task_id: "t2",
        tool_name: "send_instant_message",
        parameters: { recipient_ids: ["user_tester_zhang"], message_template: "请关注项目 {proj_987654}" },
      },
    ],
    execution_context: { resolved_references: {}, parent_session_id: "sess_12345" },
  }, null, 2),
  "```",
  "",
  "请确认以上意图是否正确。",
].join("\n");

describe("IntentValidator", () => {
  it("校验有效的 compiled_intent 返回 valid=true", () => {
    const validator = new IntentValidator();
    const result = validator.validate(VALID_RESPONSE);
    expect(result.valid).toBe(true);
    expect(result.intent).toBeDefined();
    expect(result.intent!.intent_id).toBe("exec_20260527_001");
    expect(result.intent!.sub_tasks).toHaveLength(2);
  });

  it("缺少标记返回 valid=false", () => {
    const validator = new IntentValidator();
    const result = validator.validate("这是一条普通回复，没有结构化意图标记。");
    expect(result.valid).toBe(false);
    expect(result.errors[0]!.field).toBe("marker");
  });

  it("JSON 格式错误返回 valid=false", () => {
    const validator = new IntentValidator();
    const result = validator.validate("```compiled_intent\n{invalid json}\n```");
    expect(result.valid).toBe(false);
    expect(result.errors[0]!.field).toBe("json");
  });

  it("缺少必填字段返回 valid=false", () => {
    const validator = new IntentValidator();
    const result = validator.validate("```compiled_intent\n{}\n```");
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3); // intent_id + intent_summary + sub_tasks
  });

  it("sub_tasks 中缺少必填字段返回 valid=false", () => {
    const validator = new IntentValidator();
    const content = JSON.stringify({
      intent_id: "test-001",
      intent_summary: "测试",
      sub_tasks: [{ task_id: "t1" }], // 缺少 tool_name 和 parameters
    });
    const result = validator.validate("```compiled_intent\n" + content + "\n```");
    expect(result.valid).toBe(false);
    const fields = result.errors.map((e) => e.field);
    expect(fields).toContain("sub_tasks[0].tool_name");
    expect(fields).toContain("sub_tasks[0].parameters");
  });

  it("执行指令包含明确的'不要再次确认'指令", () => {
    const validator = new IntentValidator();
    const intent: CompiledIntent = {
      intent_id: "test-001",
      intent_summary: "测试",
      sub_tasks: [{ task_id: "t1", tool_name: "test_tool", parameters: {} }],
    };
    const instruction = validator.generateExecutionInstruction(intent);
    expect(instruction).toContain("直接执行，不要再次确认");
    expect(instruction).toContain("```compiled_intent");
    expect(instruction).toContain(intent.intent_id);
  });
});

// ── ConfirmationCardRenderer 测试 ───────────────────────

const SAMPLE_INTENT: CompiledIntent = {
  intent_id: "exec_20260527_001",
  intent_summary: "推迟项目计划并提醒测试组",
  sub_tasks: [
    {
      task_id: "t1",
      tool_name: "update_project_plan",
      parameters: { project_id: "proj_987654", new_deadline: "2026-06-03" },
    },
    {
      task_id: "t2",
      tool_name: "send_instant_message",
      parameters: { recipient_ids: ["user_tester_zhang"], priority: "high" },
    },
  ],
  execution_context: {
    resolved_references: { "测试组": "测试工程师张" },
    parent_session_id: "sess_12345",
  },
};

describe("ConfirmationCardRenderer", () => {
  it("渲染完整确认卡片包含用户摘要和意图展示", () => {
    const renderer = new ConfirmationCardRenderer();
    const card = renderer.render("帮我把项目A的截止日期改成下周五，然后通知测试组的张工", SAMPLE_INTENT);
    expect(card.user_summary).toBeTruthy();
    expect(card.intent_display.summary).toBe("推迟项目计划并提醒测试组");
    expect(card.intent_display.sub_tasks).toHaveLength(2);
    expect(card.contrast_sections.length).toBeGreaterThanOrEqual(3); // 摘要 + 2 子任务
  });

  it("子任务显示正确的工具名映射", () => {
    const renderer = new ConfirmationCardRenderer();
    const card = renderer.render("测试输入", SAMPLE_INTENT);
    expect(card.intent_display.sub_tasks[0]!.action).toBe("更新项目计划");
    expect(card.intent_display.sub_tasks[1]!.action).toBe("发送即时消息");
  });

  it("子任务参数以键值对列表展示", () => {
    const renderer = new ConfirmationCardRenderer();
    const card = renderer.render("测试输入", SAMPLE_INTENT);
    const t1Params = card.intent_display.sub_tasks[0]!.parameters;
    expect(t1Params.some((p) => p.key === "project_id" && p.value === "proj_987654")).toBe(true);
    expect(t1Params.some((p) => p.key === "new_deadline" && p.value === "2026-06-03")).toBe(true);
  });

  it("差异回退模式下被标记子任务为 highlighted，其余 locked", () => {
    const renderer = new ConfirmationCardRenderer();
    const card = renderer.renderRollback("测试输入", SAMPLE_INTENT, ["t2"]);
    const t1 = card.intent_display.sub_tasks.find((st) => st.task_id === "t1")!;
    const t2 = card.intent_display.sub_tasks.find((st) => st.task_id === "t2")!;
    expect(t1.locked).toBe(true);
    expect(t1.highlighted).toBe(false);
    expect(t2.locked).toBe(false);
    expect(t2.highlighted).toBe(true);
  });

  it("迷你确认卡仅展示被修改的子任务", () => {
    const renderer = new ConfirmationCardRenderer();
    const card = renderer.renderMini("测试输入", SAMPLE_INTENT, ["t1"]);
    expect(card.intent_display.sub_tasks).toHaveLength(1);
    expect(card.intent_display.sub_tasks[0]!.task_id).toBe("t1");
  });

  it("迷你确认卡的对比区块仅包含被修改子任务相关", () => {
    const renderer = new ConfirmationCardRenderer();
    const card = renderer.renderMini("测试输入", SAMPLE_INTENT, ["t2"]);
    const subtaskSections = card.contrast_sections.filter((s) => s.title.startsWith("子任务 "));
    expect(subtaskSections).toHaveLength(1);
    expect(subtaskSections[0]!.title).toContain("t2");
  });

  it("上下文信息可选展示", () => {
    const renderer = new ConfirmationCardRenderer();
    const card = renderer.render("测试输入", SAMPLE_INTENT);
    expect(card.intent_display.context).toContain("sess_12345");

    const noContext: CompiledIntent = { intent_id: "t", intent_summary: "t", sub_tasks: [] };
    const card2 = renderer.render("测试输入", noContext);
    expect(card2.intent_display.context).toBeUndefined();
  });
});
