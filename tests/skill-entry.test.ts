import { describe, expect, it } from "vitest";
import { createSkill } from "../src/skill-entry.js";
import { ProcessEvent, ProcessState } from "../src/state-machine/index.js";
import type { CompiledIntent } from "../src/types/intent.js";

const SESSION_ID = "sess-loop";

const INTENT_V1: CompiledIntent = {
  intent_id: "exec_loop_001",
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
      parameters: {
        recipient_ids: ["user_tester_zhang"],
        message_template: "请关注项目 {proj_987654}，截止日期为 2026-06-03。",
      },
    },
  ],
  execution_context: {
    resolved_references: { "测试组": "测试工程师张" },
    parent_session_id: SESSION_ID,
  },
};

const INTENT_V2: CompiledIntent = {
  ...INTENT_V1,
  sub_tasks: [
    INTENT_V1.sub_tasks[0]!,
    {
      task_id: "t2",
      tool_name: "send_instant_message",
      parameters: {
        recipient_ids: ["user_tester_zhang"],
        message_template: "请关注项目 {proj_987654}，截止日期为 2026-06-10。",
      },
    },
  ],
};

function compiledIntentResponse(intent: CompiledIntent): string {
  return ["```compiled_intent", JSON.stringify(intent, null, 2), "```"].join("\n");
}

describe("createSkill 端到端入口闭环", () => {
  it("用户输入会先进入评估状态并返回可执行的下一步动作", async () => {
    const skill = createSkill();

    const result = await skill.hooks.onUserInput("请将项目A的截止日期设定为2026-06-03", SESSION_ID);

    expect(result.action).toBe("compile");
    expect(result.injection).toContain("compiled_intent");
    expect(skill.state.getState()).toBe(ProcessState.Evaluating);
    expect(skill.state.getHistory().map((h) => h.event)).toEqual([
      ProcessEvent.UserInputReceived,
    ]);
  });

  it("高歧义用户输入会进入澄清状态并注入反问指令", async () => {
    const skill = createSkill();

    const result = await skill.hooks.onUserInput("帮我把那个文档发给张经理他们组的人", SESSION_ID);

    expect(result.action).toBe("clarify");
    expect(result.injection).toContain("请对用户的输入进行澄清反问");
    expect(skill.state.getState()).toBe(ProcessState.Clarifying);
  });

  it("compiled_intent 回复会被拦截为确认卡并写入初始演化版本", async () => {
    const skill = createSkill();
    await skill.hooks.onUserInput("请将项目A的截止日期设定为2026-06-03", SESSION_ID);

    const result = await skill.hooks.onAIResponse(compiledIntentResponse(INTENT_V1), SESSION_ID);

    expect(result.intercepted).toBe(true);
    expect(result.displayContent).toContain("推迟项目计划并提醒测试组");
    expect(skill.state.getState()).toBe(ProcessState.AwaitingConfirmation);
    expect(skill.trace.getRecord(SESSION_ID)?.versions).toHaveLength(1);
  });

  it("确认执行会生成执行注入并记录确认操作", async () => {
    const skill = createSkill();
    await skill.hooks.onUserInput("请将项目A的截止日期设定为2026-06-03", SESSION_ID);
    await skill.hooks.onAIResponse(compiledIntentResponse(INTENT_V1), SESSION_ID);

    const result = await skill.actions.confirmExecute(SESSION_ID);

    expect(result.action).toBe("execute");
    expect(result.injection).toContain("直接执行，不要再次确认");
    expect(result.injection).toContain(INTENT_V1.intent_id);
    expect(skill.state.getState()).toBe(ProcessState.Executing);
    expect(skill.trace.getRecord(SESSION_ID)?.operation_logs.at(-1)?.operation).toBe("confirm_execution");
  });

  it("取消会终止流程并记录取消操作", async () => {
    const skill = createSkill();
    await skill.hooks.onUserInput("请将项目A的截止日期设定为2026-06-03", SESSION_ID);
    await skill.hooks.onAIResponse(compiledIntentResponse(INTENT_V1), SESSION_ID);

    const result = await skill.actions.cancel(SESSION_ID);

    expect(result.action).toBe("cancelled");
    expect(skill.state.getState()).toBe(ProcessState.Terminated);
    expect(skill.trace.getRecord(SESSION_ID)?.operation_logs.at(-1)?.operation).toBe("cancel");
  });

  it("编辑重译会回到评估态并用编辑文本生成重新编译指令", async () => {
    const skill = createSkill();
    await skill.hooks.onUserInput("请将项目A的截止日期设定为2026-06-03", SESSION_ID);
    await skill.hooks.onAIResponse(compiledIntentResponse(INTENT_V1), SESSION_ID);

    const edit = await skill.actions.editRetranslate(SESSION_ID);
    expect(edit.action).toBe("edit");
    expect(skill.state.getState()).toBe(ProcessState.Editing);

    const submit = await skill.actions.submitEdit(SESSION_ID, "请将项目A的截止日期设定为2026-06-10");
    expect(submit.action).toBe("compile");
    expect(submit.injection).toContain("2026-06-10");
    expect(skill.state.getState()).toBe(ProcessState.Evaluating);
    expect(skill.trace.getRecord(SESSION_ID)?.operation_logs.at(-1)?.operation).toBe("start_edit");
  });

  it("差异回退会渲染锁定全卡，提交修改后渲染迷你确认卡并记录 diff", async () => {
    const skill = createSkill();
    await skill.hooks.onUserInput("请将项目A的截止日期设定为2026-06-03，并提醒测试组", SESSION_ID);
    await skill.hooks.onAIResponse(compiledIntentResponse(INTENT_V1), SESSION_ID);
    await skill.actions.confirmExecute(SESSION_ID);

    const rollback = await skill.actions.markNotDone(SESSION_ID, "t2");
    expect(rollback.action).toBe("rollback_edit");
    expect(rollback.displayContent).toContain("\"locked\": true");
    expect(rollback.displayContent).toContain("\"highlighted\": true");
    expect(skill.state.getState()).toBe(ProcessState.RollbackEditing);

    const mini = await skill.actions.submitRollbackEdit(SESSION_ID, INTENT_V2, ["t2"]);
    expect(mini.action).toBe("mini_confirm");
    expect(mini.displayContent).toContain("2026-06-10");
    expect(skill.state.getState()).toBe(ProcessState.AwaitingMiniConfirmation);
    expect(skill.trace.getRecord(SESSION_ID)?.versions).toHaveLength(2);
    expect(skill.trace.getRecord(SESSION_ID)?.versions[1]?.diff).toBeDefined();

    const execute = await skill.actions.confirmMini(SESSION_ID);
    expect(execute.action).toBe("execute");
    expect(execute.injection).toContain("t2");
    expect(execute.injection).not.toContain("t1");
    expect(skill.state.getState()).toBe(ProcessState.Executing);
  });
});
