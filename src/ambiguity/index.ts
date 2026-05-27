/**
 * 歧义评估模块 - 入口
 */

export { AmbiguityType, ALL_AMBIGUITY_RULES, getRulesByType } from "./rules.js";
export type { AmbiguityMatch, AmbiguityRule } from "./rules.js";

export { AmbiguityAssessor } from "./assessor.js";
export type { AssessmentResult, AssessorConfig } from "./assessor.js";
