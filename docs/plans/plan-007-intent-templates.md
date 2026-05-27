# Plan: 意图模板库

## Metadata

- ID: plan-007-intent-templates
- Status: closed
- Attractor: docs/architecture/attractors/intent-compiler-attractor.md
- Baseline: 产品需求文档（PRD）.md
- Owner: sdk
- Created: 2026-05-27T16:14:24.358793+00:00
- Updated: 2026-05-27T16:16:54.028271+00:00

## Goals

- 定义 IntentTemplate 类型（领域+工具集+子任务模板）
- 预置编码领域模板（修改代码/重构/调试）
- 预置项目管理模板（修改计划/分配任务/通知成员）
- 预置文档处理模板（创建/修改/格式化文档）
- 实现 IntentTemplateMatcher 根据用户输入自动匹配推荐模板

## Non-Goals

- 模板编辑工具（UI）
- 跨平台模板适配

## Exit Criteria

- 支持按领域(dimension)查询和检索模板
- 至少 3 个领域共 8 个模板

## Validation Checklist

- 模板库单元测试
- 模板匹配集成测试

## Closure Evidence

- docs/plans/plan-007-intent-templates.md
- audit-007-templates

## Verification Runs

- ver-cf49e5ade624

## Audits

- audit-007-templates
