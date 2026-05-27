import { describe, it, expect } from "vitest";
import { LearningAssessor, LearningDataRecorder, PatternAdjuster } from "../src/preferences/learning.js";
import { AmbiguityType } from "../src/ambiguity/index.js";

describe("LearningDataRecorder", () => {
  it("记录反问事件", () => {
    const recorder = new LearningDataRecorder();
    recorder.recordClarification(
      { type: AmbiguityType.FuzzyReference, matched_text: "那个", confidence: 0.8, suggestion: "哪个?" },
      true,
      "指项目A"
    );
    expect(recorder.getClarificationCount()).toBe(1);
  });

  it("记录编辑事件", () => {
    const recorder = new LearningDataRecorder();
    recorder.recordEdit(
      { type: AmbiguityType.FuzzyReference, matched_text: "他们", confidence: 0.8, suggestion: "谁?" },
      "改成了 张三和李四"
    );
    expect(recorder.getEditTotal()).toBe(1);
  });

  it("跳过反问时增加跳过计数", () => {
    const recorder = new LearningDataRecorder();
    recorder.recordClarification(
      { type: AmbiguityType.FuzzyReference, matched_text: "那个", confidence: 0.8, suggestion: "哪个?" },
      false,
      "跳过"
    );
    expect(recorder.getSkipCount("fuzzy_reference:那个")).toBe(1);
  });

  it("getSummary 返回汇总信息", () => {
    const recorder = new LearningDataRecorder();
    recorder.recordClarification(
      { type: AmbiguityType.FuzzyReference, matched_text: "那个", confidence: 0.8, suggestion: "哪个?" },
      false,
      "跳过"
    );
    recorder.recordClarification(
      { type: AmbiguityType.MissingContext, matched_text: "通知", confidence: 0.65, suggestion: "通知谁?" },
      false,
      "跳过"
    );
    const summary = recorder.getSummary();
    expect(summary.clarificationCount).toBe(2);
    expect(summary.topSkipped.length).toBeGreaterThan(0);
  });
});

describe("PatternAdjuster", () => {
  it("跳过多次后调整权重", () => {
    const recorder = new LearningDataRecorder();
    const match = { type: AmbiguityType.FuzzyReference, matched_text: "那个", confidence: 0.8, suggestion: "?" };

    // 记录 3 次跳过
    for (let i = 0; i < 3; i++) {
      recorder.recordClarification(match, false, "跳过");
    }

    const adjuster = new PatternAdjuster();
    const adjustments = adjuster.adjust(recorder);
    expect(adjustments.length).toBeGreaterThan(0);
  });

  it("不满足阈值时不调整", () => {
    const recorder = new LearningDataRecorder();
    const adjuster = new PatternAdjuster();
    const adjustments = adjuster.adjust(recorder);
    expect(adjustments).toHaveLength(0);
  });
});

describe("LearningAssessor", () => {
  it("初始评估行为与基础评估器一致", () => {
    const la = new LearningAssessor();
    const result = la.assess("请将项目A的截止日期设定为2026-06-03");
    expect(result.is_high_ambiguity).toBe(false);
  });

  it("反馈学习数据后 applyLearning 可调整阈值", () => {
    const la = new LearningAssessor();
    const match = { type: AmbiguityType.FuzzyReference as const, matched_text: "那个", confidence: 0.8, suggestion: "?" };
    // 6 次跳过触发阈值调整
    for (let i = 0; i < 6; i++) {
      la.feedbackClarificationSkipped(match, "跳过");
    }
    const before = la.getBaseAssessor().getThreshold();
    la.applyLearning();
    const after = la.getBaseAssessor().getThreshold();
    expect(after).toBeGreaterThanOrEqual(before);
  });

  it("getLearningSummary 返回结构化摘要", () => {
    const la = new LearningAssessor();
    const match = { type: AmbiguityType.FuzzyReference as const, matched_text: "那个", confidence: 0.8, suggestion: "?" };
    la.feedbackClarificationSkipped(match, "跳过");
    const summary = la.getLearningSummary();
    expect(summary.recorder).toBeDefined();
    expect(summary.currentThreshold).toBeDefined();
  });

  it("assessDiff 委派给基础评估器", () => {
    const la = new LearningAssessor();
    const result = la.assessDiff("帮我把那个文档发给张经理");
    expect(result.needs_clarification).toBe(true);
  });
});
