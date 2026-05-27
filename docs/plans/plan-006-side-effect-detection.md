# Plan: 副作用检测增强与警告

## Metadata

- ID: plan-006-side-effect-detection
- Status: closed
- Attractor: docs/architecture/attractors/intent-compiler-attractor.md
- Baseline: 产品需求文档（PRD）.md
- Owner: sdk
- Created: 2026-05-27T16:10:14.053357+00:00
- Updated: 2026-05-27T16:13:34.122682+00:00

## Goals

- 增强 detectSideEffects 检测范围（参数值变化、时间戳变化、引用链追踪）
- 实现 SideEffectWarning 警告UI结构（级别、描述、影响子任务列表）
- 状态机集成：差异回退时自动检测副作用

## Non-Goals

- 语义级依赖分析（AST 解析）
- 自动修正建议生成

## Exit Criteria

- 修改截止日期时检测到邮件正文中引用了旧日期
- 警告结构包含 severity / description / affected_tasks

## Validation Checklist

- 副作用检测单元测试
- 状态机集成测试

## Closure Evidence

- docs/plans/plan-006-side-effect-detection.md
- audit-006-side-effect

## Verification Runs

- ver-548478d2f94b

## Audits

- audit-006-side-effect
