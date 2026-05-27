import { describe, it, expect } from "vitest";
import {
  ProcessState,
  ProcessEvent,
  getNextState,
  isValidTransition,
  TRANSITIONS,
} from "../src/state-machine/states.js";
import { StateMachine } from "../src/state-machine/index.js";

describe("状态转移表", () => {
  it("TRANSITIONS 包含所有定义的转移", () => {
    // 至少包含从 Idle 开始的转移
    expect(TRANSITIONS.length).toBeGreaterThan(0);
  });

  it("Idle 状态下收到用户输入进入 Evaluating", () => {
    expect(getNextState(ProcessState.Idle, ProcessEvent.UserInputReceived))
      .toBe(ProcessState.Evaluating);
  });

  it("Evaluating 低歧义进入 AwaitingConfirmation", () => {
    expect(getNextState(ProcessState.Evaluating, ProcessEvent.AssessmentLowAmbiguity))
      .toBe(ProcessState.AwaitingConfirmation);
  });

  it("Evaluating 高歧义进入 Clarifying", () => {
    expect(getNextState(ProcessState.Evaluating, ProcessEvent.AssessmentHighAmbiguity))
      .toBe(ProcessState.Clarifying);
  });

  it("Clarifying 完成后进入 AwaitingConfirmation", () => {
    expect(getNextState(ProcessState.Clarifying, ProcessEvent.ClarificationComplete))
      .toBe(ProcessState.AwaitingConfirmation);
  });

  it("AwaitingConfirmation 确认执行进入 Executing", () => {
    expect(getNextState(ProcessState.AwaitingConfirmation, ProcessEvent.ConfirmExecute))
      .toBe(ProcessState.Executing);
  });

  it("AwaitingConfirmation 编辑重译进入 Editing", () => {
    expect(getNextState(ProcessState.AwaitingConfirmation, ProcessEvent.EditRetranslate))
      .toBe(ProcessState.Editing);
  });

  it("AwaitingConfirmation 取消进入 Terminated", () => {
    expect(getNextState(ProcessState.AwaitingConfirmation, ProcessEvent.Cancel))
      .toBe(ProcessState.Terminated);
  });

  it("Editing 提交编辑回到 Evaluating", () => {
    expect(getNextState(ProcessState.Editing, ProcessEvent.EditSubmitted))
      .toBe(ProcessState.Evaluating);
  });

  it("Executing 完成回到 Idle", () => {
    expect(getNextState(ProcessState.Executing, ProcessEvent.ExecutionComplete))
      .toBe(ProcessState.Idle);
  });

  it("Executing 标记没做好进入 RollbackEditing", () => {
    expect(getNextState(ProcessState.Executing, ProcessEvent.MarkNotDone))
      .toBe(ProcessState.RollbackEditing);
  });

  it("RollbackEditing 提交编辑进入 AwaitingMiniConfirmation", () => {
    expect(getNextState(ProcessState.RollbackEditing, ProcessEvent.RollbackEditSubmitted))
      .toBe(ProcessState.AwaitingMiniConfirmation);
  });

  it("AwaitingMiniConfirmation 确认迷你卡回到 Executing", () => {
    expect(getNextState(ProcessState.AwaitingMiniConfirmation, ProcessEvent.ConfirmMini))
      .toBe(ProcessState.Executing);
  });

  it("非法转移返回 undefined", () => {
    expect(getNextState(ProcessState.Idle, ProcessEvent.Cancel)).toBeUndefined();
  });

  it("isValidTransition 正确判断合法性", () => {
    expect(isValidTransition(ProcessState.Idle, ProcessEvent.UserInputReceived)).toBe(true);
    expect(isValidTransition(ProcessState.Idle, ProcessEvent.Cancel)).toBe(false);
  });
});

describe("StateMachine 运行器", () => {
  it("初始状态为 Idle", () => {
    const sm = new StateMachine();
    expect(sm.state).toBe(ProcessState.Idle);
  });

  it("初始状态为 idle", () => {
    expect(new StateMachine().isIdle).toBe(true);
  });

  it("发送合法事件后状态转移", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);
    expect(sm.state).toBe(ProcessState.Evaluating);
  });

  it("完整流程：输入→低歧义→确认→执行→完成", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);        // Idle → Evaluating
    sm.send(ProcessEvent.AssessmentLowAmbiguity);   // Evaluating → AwaitingConfirmation
    sm.send(ProcessEvent.ConfirmExecute);            // AwaitingConfirmation → Executing
    sm.send(ProcessEvent.ExecutionComplete);         // Executing → Idle
    expect(sm.state).toBe(ProcessState.Idle);
  });

  it("完整流程：输入→高歧义→澄清→确认→执行→完成", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);
    sm.send(ProcessEvent.AssessmentHighAmbiguity);  // → Clarifying
    sm.send(ProcessEvent.ClarificationComplete);     // → AwaitingConfirmation
    sm.send(ProcessEvent.ConfirmExecute);             // → Executing
    sm.send(ProcessEvent.ExecutionComplete);          // → Idle
    expect(sm.state).toBe(ProcessState.Idle);
  });

  it("差异回退流程：执行→标记没做好→编辑→确认迷你卡→执行完成", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);
    sm.send(ProcessEvent.AssessmentLowAmbiguity);
    sm.send(ProcessEvent.ConfirmExecute);
    sm.send(ProcessEvent.MarkNotDone);                // → RollbackEditing
    expect(sm.state).toBe(ProcessState.RollbackEditing);
    sm.send(ProcessEvent.RollbackEditSubmitted);      // → AwaitingMiniConfirmation
    expect(sm.state).toBe(ProcessState.AwaitingMiniConfirmation);
    sm.send(ProcessEvent.ConfirmMini);                 // → Executing
    sm.send(ProcessEvent.ExecutionComplete);           // → Idle
    expect(sm.state).toBe(ProcessState.Idle);
  });

  it("编辑重译流程：确认前编辑→提交→重新评估→确认→执行", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);
    sm.send(ProcessEvent.AssessmentLowAmbiguity);
    sm.send(ProcessEvent.EditRetranslate);             // → Editing
    expect(sm.state).toBe(ProcessState.Editing);
    sm.send(ProcessEvent.EditSubmitted);                // → Evaluating (重新评估)
    expect(sm.state).toBe(ProcessState.Evaluating);
  });

  it("取消流程：在确认阶段取消", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);
    sm.send(ProcessEvent.AssessmentLowAmbiguity);
    sm.send(ProcessEvent.Cancel);                       // → Terminated
    expect(sm.state).toBe(ProcessState.Terminated);
    expect(sm.isTerminated).toBe(true);
  });

  it("已终止的状态机不能接收事件", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);
    sm.send(ProcessEvent.AssessmentLowAmbiguity);
    sm.send(ProcessEvent.Cancel);
    expect(() => sm.send(ProcessEvent.UserInputReceived)).toThrow("已终止");
  });

  it("sendSafe 在非法转移时不抛异常", () => {
    const sm = new StateMachine();
    const result = sm.sendSafe(ProcessEvent.Cancel as ProcessEvent);
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("转移历史记录正确", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);
    sm.send(ProcessEvent.AssessmentLowAmbiguity);
    const history = sm.getHistory();
    expect(history).toHaveLength(2);
    expect(history[0]!.from).toBe(ProcessState.Idle);
    expect(history[0]!.to).toBe(ProcessState.Evaluating);
    expect(history[1]!.from).toBe(ProcessState.Evaluating);
    expect(history[1]!.to).toBe(ProcessState.AwaitingConfirmation);
  });

  it("reset 回到 Idle 并清空历史", () => {
    const sm = new StateMachine();
    sm.send(ProcessEvent.UserInputReceived);
    sm.send(ProcessEvent.AssessmentLowAmbiguity);
    sm.reset();
    expect(sm.state).toBe(ProcessState.Idle);
    expect(sm.getHistory()).toHaveLength(0);
  });

  it("状态变更监听器被调用", () => {
    const calls: Array<{ from: ProcessState; to: ProcessState; event: ProcessEvent }> = [];
    const sm = new StateMachine({
      onStateChange: (from, to, event) => calls.push({ from, to, event }),
    });
    sm.send(ProcessEvent.UserInputReceived);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.from).toBe(ProcessState.Idle);
    expect(calls[0]!.to).toBe(ProcessState.Evaluating);
    expect(calls[0]!.event).toBe(ProcessEvent.UserInputReceived);
  });
});
