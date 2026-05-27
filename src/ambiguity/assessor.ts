import { ALL_AMBIGUITY_RULES, type AmbiguityMatch, type AmbiguityRule } from "./rules.js";

export interface AssessmentResult {
  is_high_ambiguity: boolean;
  ambiguity_score: number;
  matches: AmbiguityMatch[];
  needs_clarification: boolean;
}

export interface AssessorConfig {
  threshold?: number;
  previous_matches?: AmbiguityMatch[];
}

const DEFAULT_THRESHOLD = 0.4;

export class AmbiguityAssessor {
  private threshold: number;
  private previousMatches: AmbiguityMatch[];

  constructor(config: AssessorConfig = {}) {
    this.threshold = config.threshold ?? DEFAULT_THRESHOLD;
    this.previousMatches = config.previous_matches ?? [];
  }

  assess(input: string): AssessmentResult {
    const matches = this.detect(input);
    if (matches.length === 0) return { is_high_ambiguity: false, ambiguity_score: 0, matches: [], needs_clarification: false };
    const avgScore = matches.reduce((sum, m) => sum + m.confidence, 0) / matches.length;
    return {
      is_high_ambiguity: avgScore >= this.threshold, ambiguity_score: avgScore,
      matches, needs_clarification: avgScore >= this.threshold,
    };
  }

  assessDiff(input: string): AssessmentResult {
    const allMatches = this.detect(input);
    const prevSet = new Set(this.previousMatches.map((m) => `${m.type}:${m.matched_text}`));
    const newMatches = allMatches.filter((m) => !prevSet.has(`${m.type}:${m.matched_text}`));
    if (newMatches.length === 0) return { is_high_ambiguity: false, ambiguity_score: 0, matches: [], needs_clarification: false };
    const avgScore = newMatches.reduce((s, m) => s + m.confidence, 0) / newMatches.length;
    return { is_high_ambiguity: avgScore >= this.threshold, ambiguity_score: avgScore, matches: newMatches, needs_clarification: avgScore >= this.threshold };
  }

  private detect(input: string): AmbiguityMatch[] {
    const matches: AmbiguityMatch[] = [];
    for (const rule of ALL_AMBIGUITY_RULES) matches.push(...this.applyRule(rule, input));
    return matches;
  }

  private applyRule(rule: AmbiguityRule, input: string): AmbiguityMatch[] {
    const results: AmbiguityMatch[] = [];
    const re = new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : rule.pattern.flags + "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(input)) !== null) {
      results.push({ type: rule.type, matched_text: m[0], confidence: rule.weight, suggestion: rule.clarificationPrompt.replace("{matched_text}", m[0]) });
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    return results;
  }

  updateConfig(config: Partial<AssessorConfig>): void {
    if (config.threshold !== undefined) this.threshold = config.threshold;
    if (config.previous_matches !== undefined) this.previousMatches = config.previous_matches;
  }

  getThreshold(): number { return this.threshold; }
}
