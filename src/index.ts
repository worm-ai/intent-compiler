export type {
  ToolParameter, SubTask, ResolvedReferences, ExecutionContext,
  CompiledIntent, TriggerSource, OperationType, OperationLog,
  IntentVersion, IntentCompilationRecord, UserInputEvent, AIResponseEvent,
  SystemInstruction,
} from "./types/intent.js";

export { HookManager } from "./hooks/index.js";
export type { HookPhase, UserInputHandler, AIResponseHandler, UserInputResult, AIResponseResult, HookManagerConfig } from "./hooks/index.js";

export { ProcessState, ProcessEvent, getNextState, isValidTransition, StateMachine } from "./state-machine/index.js";
export type { StateChangeListener, StateMachineOptions } from "./state-machine/index.js";
export type { Transition } from "./state-machine/states.js";
export { TRANSITIONS } from "./state-machine/states.js";

export { AmbiguityType, ALL_AMBIGUITY_RULES, getRulesByType, AmbiguityAssessor } from "./ambiguity/index.js";
export type { AmbiguityMatch, AmbiguityRule, AssessmentResult, AssessorConfig } from "./ambiguity/index.js";

export { IntentValidator } from "./validator/index.js";
export type { ValidationResult, ValidationError } from "./validator/index.js";

export { ConfirmationCardRenderer } from "./renderer/index.js";
export type { ConfirmationCard, IntentDisplay, SubTaskDisplay, ContrastSection } from "./renderer/index.js";

export { EvolutionTracer } from "./tracing/index.js";
export type { JsonPatchOp, SideEffectWarning, WarningSeverity } from "./tracing/index.js";

export { PreferencesManager, DEFAULT_PREFERENCES } from "./preferences/index.js";
export type { UserPreferences, ClarificationStrategy, ConfirmationMode } from "./preferences/index.js";

export { LearningAssessor, LearningDataRecorder, PatternAdjuster } from "./preferences/learning.js";
export type { ClarificationEvent, EditEvent, RuleAdjustment } from "./preferences/learning.js";

export { ALL_PREDEFINED_TEMPLATES, getTemplatesByDomain, listDomains, IntentTemplateMatcher } from "./intent-templates/index.js";
export type { TemplateDomain, IntentTemplate, SubTaskTemplate, TemplateMatch } from "./intent-templates/index.js";
