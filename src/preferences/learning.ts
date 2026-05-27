/**
 * 歧义评估个性化学习模块
 * PRD 7.2 节 P2：基于用户编辑和反问数据优化评估准确率
 */

import { ALL_AMBIGUITY_RULES } from "../ambiguity/rules.js";
import type { AmbiguityMatch } from "../ambiguity/rules.js";
import { AmbiguityAssessor, type AssessmentResult } from "../ambiguity/assessor.js";

export interface ClarificationEvent {
  matchSignature: string;
  userProvidedInfo: boolean;
  timestamp: string;
  inputText: string;
}

export interface EditEvent {
  ambiguityType: string;
  editedText: string;
  timestamp: string;
}

export interface RuleAdjustment {
  rulePattern: string;
  originalWeight: number;
  currentWeight: number;
  adjustmentReason: string;
}

export class LearningDataRecorder {
  private clarificationHistory: ClarificationEvent[] = [];
  private editHistory: EditEvent[] = [];
  private skipCounters: Map<string, number> = new Map();
  private editCounters: Map<string, number> = new Map();

  recordClarification(match: AmbiguityMatch, userProvidedInfo: boolean, inputText: string): void {
    const s = `${match.type}:${match.matched_text}`;
    this.clarificationHistory.push({ matchSignature: s, userProvidedInfo, timestamp: new Date().toISOString(), inputText });
    if (!userProvidedInfo) this.skipCounters.set(s, (this.skipCounters.get(s) ?? 0) + 1);
  }

  recordEdit(match: AmbiguityMatch, editedText: string): void {
    const s = `${match.type}:${match.matched_text}`;
    this.editHistory.push({ ambiguityType: match.type, editedText, timestamp: new Date().toISOString() });
    this.editCounters.set(s, (this.editCounters.get(s) ?? 0) + 1);
  }

  getSkipCount(matchSignature: string): number { return this.skipCounters.get(matchSignature) ?? 0; }
  getEditCount(matchSignature: string): number { return this.editCounters.get(matchSignature) ?? 0; }
  getAllSkipCounters(): Map<string, number> { return new Map(this.skipCounters); }
  getAllEditCounters(): Map<string, number> { return new Map(this.editCounters); }
  getClarificationCount(): number { return this.clarificationHistory.length; }
  getEditTotal(): number { return this.editHistory.length; }

  getSummary() {
    return {
      clarificationCount: this.clarificationHistory.length,
      editCount: this.editHistory.length,
      topSkipped: [...this.skipCounters.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k),
    };
  }
}

export class PatternAdjuster {
  private adjustments: Map<string, RuleAdjustment> = new Map();

  adjust(recorder: LearningDataRecorder): RuleAdjustment[] {
    const result: RuleAdjustment[] = [];
    const skipAll = recorder.getAllSkipCounters();
    const editAll = recorder.getAllEditCounters();

    for (const rule of ALL_AMBIGUITY_RULES) {
      let totalSkip = 0;
      let totalEdit = 0;
      for (const [key, count] of skipAll) { if (key.startsWith(rule.type)) totalSkip += count; }
      for (const [key, count] of editAll) { if (key.startsWith(rule.type)) totalEdit += count; }

      let newWeight = rule.weight;
      let reason = "";
      if (totalSkip >= 3) {
        const reduction = Math.min(totalSkip * 0.05, 0.3);
        newWeight = Math.max(rule.weight - reduction, 0.1);
        reason = `用户跳过反问 ${totalSkip} 次，权重从 ${rule.weight} 降为 ${newWeight}`;
      } else if (totalEdit >= 3) {
        const reduction = Math.min(totalEdit * 0.03, 0.2);
        newWeight = Math.max(rule.weight - reduction, 0.1);
        reason = `用户编辑 ${totalEdit} 次，权重从 ${rule.weight} 降为 ${newWeight}`;
      }

      if (newWeight !== rule.weight) {
        const adj: RuleAdjustment = { rulePattern: rule.pattern.source, originalWeight: rule.weight, currentWeight: newWeight, adjustmentReason: reason };
        this.adjustments.set(rule.pattern.source, adj);
        result.push(adj);
      }
    }
    return result;
  }

  getAdjustments(): RuleAdjustment[] { return [...this.adjustments.values()]; }
}

export class LearningAssessor {
  private baseAssessor: AmbiguityAssessor;
  private recorder: LearningDataRecorder;
  private adjuster: PatternAdjuster;

  constructor(threshold?: number) {
    this.baseAssessor = new AmbiguityAssessor({ threshold: threshold ?? 0.4 });
    this.recorder = new LearningDataRecorder();
    this.adjuster = new PatternAdjuster();
  }

  assess(input: string): AssessmentResult { return this.baseAssessor.assess(input); }
  assessDiff(input: string): AssessmentResult { return this.baseAssessor.assessDiff(input); }
  getBaseAssessor(): AmbiguityAssessor { return this.baseAssessor; }

  feedbackClarificationUseful(match: AmbiguityMatch, inputText: string): void {
    this.recorder.recordClarification(match, true, inputText);
  }

  feedbackClarificationSkipped(match: AmbiguityMatch, inputText: string): void {
    this.recorder.recordClarification(match, false, inputText);
  }

  feedbackEdit(match: AmbiguityMatch, editedText: string): void {
    this.recorder.recordEdit(match, editedText);
  }

  applyLearning(): void {
    const adjustments = this.adjuster.adjust(this.recorder);
    if (adjustments.length > 0) {
      const skipCount = this.recorder.getClarificationCount();
      if (skipCount > 5) {
        this.baseAssessor.updateConfig({ threshold: Math.min(0.4 + skipCount * 0.02, 0.8) });
      }
    }
  }

  getLearningSummary() {
    return {
      recorder: this.recorder.getSummary(),
      adjustments: this.adjuster.getAdjustments(),
      currentThreshold: this.baseAssessor.getThreshold(),
    };
  }
}
