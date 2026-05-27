import { ProcessState, ProcessEvent, getNextState, isValidTransition } from "./states.js";

export type StateChangeListener = (from: ProcessState, to: ProcessState, event: ProcessEvent) => void;

export interface StateMachineOptions {
  initialState?: ProcessState;
  onStateChange?: StateChangeListener;
}

export class StateMachine {
  private currentState: ProcessState;
  private onStateChange?: StateChangeListener;
  private transitionHistory: Array<{ from: ProcessState; to: ProcessState; event: ProcessEvent; timestamp: string }> = [];

  constructor(options: StateMachineOptions = {}) {
    this.currentState = options.initialState ?? ProcessState.Idle;
    this.onStateChange = options.onStateChange;
  }

  get state(): ProcessState { return this.currentState; }
  get isTerminated(): boolean { return this.currentState === ProcessState.Terminated; }
  get isIdle(): boolean { return this.currentState === ProcessState.Idle; }

  send(event: ProcessEvent): ProcessState {
    if (this.isTerminated) throw new Error("状态机已终止，无法接收事件");
    const next = getNextState(this.currentState, event);
    if (!next) throw new Error(`非法状态转移: ${this.currentState} + ${event}`);
    const from = this.currentState;
    this.currentState = next;
    this.transitionHistory.push({ from, to: next, event, timestamp: new Date().toISOString() });
    this.onStateChange?.(from, next, event);
    return this.currentState;
  }

  sendSafe(event: ProcessEvent): { success: boolean; state: ProcessState; error?: string } {
    if (this.isTerminated) return { success: false, state: this.currentState, error: "状态机已终止" };
    if (!isValidTransition(this.currentState, event)) return { success: false, state: this.currentState, error: `非法转移: ${this.currentState} + ${event}` };
    this.send(event);
    return { success: true, state: this.currentState };
  }

  getHistory() { return [...this.transitionHistory]; }

  reset(): void {
    this.currentState = ProcessState.Idle;
    this.transitionHistory = [];
    this.onStateChange?.(ProcessState.Terminated, ProcessState.Idle, ProcessEvent.UserInputReceived);
  }

  toString(): string { return `StateMachine[${this.currentState}]`; }
}

// Re-export states for consumers
export { ProcessState, ProcessEvent, getNextState, isValidTransition } from "./states.js";
