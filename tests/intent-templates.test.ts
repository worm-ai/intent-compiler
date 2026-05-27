import { describe, it, expect } from "vitest";
import {
  ALL_PREDEFINED_TEMPLATES, getTemplatesByDomain, listDomains, IntentTemplateMatcher,
} from "../src/intent-templates/index.js";

describe("意图模板库", () => {
  it("预置至少 10 个模板", () => {
    expect(ALL_PREDEFINED_TEMPLATES.length).toBeGreaterThanOrEqual(10);
  });

  it("覆盖 4 个领域", () => {
    const domains = listDomains();
    expect(domains).toContain("coding");
    expect(domains).toContain("project_management");
    expect(domains).toContain("document_processing");
    expect(domains).toContain("communication");
  });

  it("按领域查询正确", () => {
    const coding = getTemplatesByDomain("coding");
    expect(coding.length).toBeGreaterThanOrEqual(4);
    coding.forEach((t) => expect(t.domain).toBe("coding"));
  });

  it("每个模板都有有效的关键词", () => {
    ALL_PREDEFINED_TEMPLATES.forEach((t) => {
      expect(t.keywords.length).toBeGreaterThan(0);
      expect(t.sub_task_templates.length).toBeGreaterThan(0);
    });
  });
});

describe("IntentTemplateMatcher", () => {
  it("匹配编码相关输入返回 coding 模板", () => {
    const matcher = new IntentTemplateMatcher();
    const results = matcher.match("帮我改一下这段代码，有个bug");
    expect(results.length).toBeGreaterThan(0);
    const domains = results.map((r) => r.template.domain);
    expect(domains).toContain("coding");
  });

  it("匹配项目截止日期输入返回 pm-update-deadline", () => {
    const matcher = new IntentTemplateMatcher();
    const results = matcher.match("把项目A的截止日期改成下周五");
    const ids = results.map((r) => r.template.id);
    expect(ids).toContain("pm-update-deadline");
  });

  it("匹配文档修改输入返回 doc-modify", () => {
    const matcher = new IntentTemplateMatcher();
    const results = matcher.match("帮我修改一下这个文档");
    const ids = results.map((r) => r.template.id);
    expect(ids).toContain("doc-modify");
  });

  it("匹配邮件输入返回 comm-email", () => {
    const matcher = new IntentTemplateMatcher();
    const results = matcher.match("发邮件通知张经理");
    const ids = results.map((r) => r.template.id);
    expect(ids).toContain("comm-email");
  });

  it("不匹配时返回空数组", () => {
    const matcher = new IntentTemplateMatcher();
    const results = matcher.match("今天天气怎么样");
    expect(results).toHaveLength(0);
  });

  it("topK 控制返回数量", () => {
    const matcher = new IntentTemplateMatcher();
    const results = matcher.match("帮我改代码写文档发通知", 2);
    expect(results.length).toBeLessThanOrEqual(2);
  });

  it("instantiate 生成可用的 CompiledIntent", () => {
    const matcher = new IntentTemplateMatcher();
    const templates = getTemplatesByDomain("project_management");
    const pmTemplate = templates.find((t) => t.id === "pm-update-deadline")!;
    const intent = matcher.instantiate(pmTemplate, {
      t1: { project_id: "proj-001", new_deadline: "2026-06-15" },
    });
    expect(intent.intent_summary).toBe("修改项目截止日期");
    expect(intent.sub_tasks).toHaveLength(1);
    expect(intent.sub_tasks[0]!.parameters.project_id).toBe("proj-001");
    expect(intent.sub_tasks[0]!.parameters.new_deadline).toBe("2026-06-15");
  });

  it("instantiate 保留默认参数", () => {
    const matcher = new IntentTemplateMatcher();
    const templates = getTemplatesByDomain("document_processing");
    const docTemplate = templates.find((t) => t.id === "doc-create")!;
    const intent = matcher.instantiate(docTemplate, {});
    expect(intent.sub_tasks[0]!.parameters.format).toBe("markdown");
  });
});
