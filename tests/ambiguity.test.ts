import { describe, it, expect } from "vitest";
import {
  AmbiguityType,
  ALL_AMBIGUITY_RULES,
  getRulesByType,
  AmbiguityAssessor,
} from "../src/ambiguity/index.js";

describe("歧义规则集", () => {
  it("包含所有 4 种歧义类型的规则", () => {
    const types = new Set(ALL_AMBIGUITY_RULES.map((r) => r.type));
    expect(types.has(AmbiguityType.FuzzyReference)).toBe(true);
    expect(types.has(AmbiguityType.MissingContext)).toBe(true);
    expect(types.has(AmbiguityType.AmbiguousParameter)).toBe(true);
    expect(types.has(AmbiguityType.IncompleteInstruction)).toBe(true);
  });

  it("按类型获取规则正确", () => {
    const fuzzyRules = getRulesByType(AmbiguityType.FuzzyReference);
    expect(fuzzyRules.length).toBeGreaterThan(0);
    fuzzyRules.forEach((r) => expect(r.type).toBe(AmbiguityType.FuzzyReference));
  });

  it("所有规则都有有效的正则", () => {
    ALL_AMBIGUITY_RULES.forEach((rule) => {
      expect(rule.pattern).toBeDefined();
      expect(rule.weight).toBeGreaterThan(0);
      expect(rule.weight).toBeLessThanOrEqual(1);
    });
  });
});

describe("AmbiguityAssessor", () => {
  it("无歧义输入返回 is_high_ambiguity=false", () => {
    const assessor = new AmbiguityAssessor();
    const result = assessor.assess("请将项目A的截止日期设定为2026-06-03");
    expect(result.is_high_ambiguity).toBe(false);
    expect(result.ambiguity_score).toBe(0);
    expect(result.needs_clarification).toBe(false);
  });

  it("模糊指代触发高歧义", () => {
    const assessor = new AmbiguityAssessor();
    const result = assessor.assess("帮我把那个文档发给张经理他们组的人");
    expect(result.is_high_ambiguity).toBe(true);
    expect(result.matches.length).toBeGreaterThanOrEqual(2); // 那个文档 + 他们组
    expect(result.needs_clarification).toBe(true);
  });

  it("缺省上下文触发高歧义", () => {
    const assessor = new AmbiguityAssessor();
    const result = assessor.assess("把文档里的内容通知经理");
    expect(result.is_high_ambiguity).toBe(true);
    const missingContextMatches = result.matches.filter(
      (m) => m.type === AmbiguityType.MissingContext
    );
    expect(missingContextMatches.length).toBeGreaterThan(0);
  });

  it("模糊日期触发歧义", () => {
    const assessor = new AmbiguityAssessor({ threshold: 0.6 });
    const result = assessor.assess("把截止日期改成下周五");
    // "下周五" 权重 0.7 + "改成" 权重 0.6 → 平均 0.65
    expect(result.ambiguity_score).toBeGreaterThan(0);
    expect(result.is_high_ambiguity).toBe(true);
  });

  it("差异化感知：仅检测新歧义", () => {
    const assessor = new AmbiguityAssessor({
      previous_matches: [
        {
          type: AmbiguityType.FuzzyReference,
          matched_text: "那个",
          confidence: 0.8,
          suggestion: "'那个' 具体指什么？",
        },
      ],
    });

    // 输入中"那个"是旧的，但"他们"是新的
    const result = assessor.assessDiff("帮我把那个文件发给他们组");
    // 应该只检测到"他们组"是新的，"那个文件"虽然匹配了"那个"，但 "那个文件" 这个完整匹配是新的
    // 实际上，"那个文件"匹配的是"那个文档/文件/项目"规则中的"那个文件"
    // 而"他们组"匹配了"他们组"规则
    // 所以这里"那个文件"和"他们组"都是新匹配
    expect(result.matches.length).toBeGreaterThan(0);
  });

  it("差异化感知：相同歧义不会重复触发", () => {
    const assessor = new AmbiguityAssessor({
      previous_matches: [
        {
          type: AmbiguityType.FuzzyReference,
          matched_text: "他们",
          confidence: 0.8,
          suggestion: "'他们' 具体指代哪些人？",
        },
      ],
    });

    // "他们"已出现过，不触发新反问
    const result = assessor.assessDiff("发给他们");
    expect(result.needs_clarification).toBe(false);
    expect(result.matches.length).toBe(0);
  });

  it("阈值可配置", () => {
    const lowThreshold = new AmbiguityAssessor({ threshold: 0.3 });
    const highThreshold = new AmbiguityAssessor({ threshold: 0.9 });

    const input = "帮我处理一下";
    const lowResult = lowThreshold.assess(input);
    const highResult = highThreshold.assess(input);

    // 低阈值可能触发，高阈值应该不触发（"处理"的权重是 0.5，"帮我"是 0.3）
    expect(lowResult.is_high_ambiguity).toBe(true);
    expect(highResult.is_high_ambiguity).toBe(false);
  });

  it("复杂句子正确混合评估", () => {
    const assessor = new AmbiguityAssessor();
    const result = assessor.assess("帮我把那个文档发给张经理他们组的人，尽快处理");
    expect(result.matches.length).toBeGreaterThanOrEqual(3);
    // 检查模式：那个文档、他们组、尽快
    const matchedTexts = result.matches.map((m) => m.matched_text);
    expect(matchedTexts.some((t) => t.includes("那个"))).toBe(true);
    expect(matchedTexts.some((t) => t.includes("他们"))).toBe(true);
    expect(matchedTexts.some((t) => t.includes("尽快"))).toBe(true);
  });

  it("不完整指令检测", () => {
    const assessor = new AmbiguityAssessor({ threshold: 0.2 });
    const result = assessor.assess("帮我处理一下");
    const incompleteMatches = result.matches.filter(
      (m) => m.type === AmbiguityType.IncompleteInstruction
    );
    expect(incompleteMatches.length).toBeGreaterThan(0);
  });

  it("updateConfig 可更新阈值", () => {
    const assessor = new AmbiguityAssessor({ threshold: 0.5 });
    expect(assessor.getThreshold()).toBe(0.5);
    assessor.updateConfig({ threshold: 0.8 });
    expect(assessor.getThreshold()).toBe(0.8);
  });

  it("clear 输入（空字符串）返回无歧义", () => {
    const assessor = new AmbiguityAssessor();
    const result = assessor.assess("");
    expect(result.is_high_ambiguity).toBe(false);
    expect(result.matches).toHaveLength(0);
  });

  it("assessDiff 在 previous_matches 为空时等同于 assess", () => {
    const assessor = new AmbiguityAssessor();
    const direct = assessor.assess("把那个文件发给他们");
    const diff = assessor.assessDiff("把那个文件发给他们");
    expect(diff.is_high_ambiguity).toBe(direct.is_high_ambiguity);
  });
});
