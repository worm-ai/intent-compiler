# Plan: 意图生成与确认渲染

## Metadata

- ID: plan-003-intent-confirmation
- Status: closed
- Attractor: docs/architecture/attractors/intent-compiler-attractor.md
- Baseline: 产品需求文档（PRD）.md
- Owner: sdk
- Created: 2026-05-27T15:58:48.780014+00:00
- Updated: 2026-05-27T16:08:12.131914+00:00

## Goals

- 定义结构化意图 JSON Schema（意图→子任务→动作+参数）
- 实现输出格式校验（Schema + 标记检测）
- 渲染对比视图确认卡片（左：用户原话，右：AI 结构化理解）
- 实现文本级自由编辑与重译
- 执行指令注入（确认后明确要求直接执行，不要再次确认）

## Non-Goals

- 差异回退机制
- 演化链追溯

## Exit Criteria

- 生成的结构化意图符合预定义 JSON Schema
- 确认卡片展示可读内容而非原始 JSON
- 编辑后可重新进入评估流程

## Validation Checklist

- JSON Schema 校验测试
- 确认卡片渲染测试

## Closure Evidence

- docs/plans/plan-003-intent-confirmation.md
- audit-003-confirmation

## Verification Runs

- ver-fcf05de1610b
- ver-c56dd0dd2217
- ver-1fa00bf064dd

## Audits

- audit-003-confirmation
