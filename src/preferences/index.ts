/**
 * 用户偏好设置
 * 参考 PRD 3.2.1 / 7.2 节
 * - 反问策略：总是先问 / 尽量不问 / 智能判断
 * - 确认模式：全卡确认 / 迷你确认卡 / 跳过确认
 */

export type ClarificationStrategy = "always_ask" | "minimal_ask" | "smart";
export type ConfirmationMode = "full_card" | "mini_card" | "auto_execute";

export interface UserPreferences {
  clarification: ClarificationStrategy;
  confirmation: ConfirmationMode;
  ambiguityThreshold: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  clarification: "smart",
  confirmation: "full_card",
  ambiguityThreshold: 0.4,
};

export class PreferencesManager {
  private prefs: UserPreferences;

  constructor(prefs?: Partial<UserPreferences>) {
    this.prefs = { ...DEFAULT_PREFERENCES, ...prefs };
  }

  get(): UserPreferences {
    return { ...this.prefs };
  }

  update(partial: Partial<UserPreferences>): void {
    this.prefs = { ...this.prefs, ...partial };
  }

  shouldClarify(ambiguityScore: number): boolean {
    switch (this.prefs.clarification) {
      case "always_ask": return ambiguityScore > 0;
      case "minimal_ask": return ambiguityScore >= 0.8;
      case "smart": return ambiguityScore >= this.prefs.ambiguityThreshold;
    }
  }

  shouldShowConfirmation(): boolean {
    return this.prefs.confirmation !== "auto_execute";
  }

  shouldShowMiniConfirmation(): boolean {
    return this.prefs.confirmation !== "auto_execute";
  }

  reset(): void {
    this.prefs = { ...DEFAULT_PREFERENCES };
  }
}
