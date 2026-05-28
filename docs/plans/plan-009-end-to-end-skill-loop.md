# Plan: 端到端 Skill 闭环接线

## Metadata

- ID: plan-009-end-to-end-skill-loop
- Status: closed
- Attractor: docs/architecture/attractors/intent-compiler-attractor.md
- Baseline: 产品需求文档（PRD）.md
- Owner: sdk
- Created: 2026-05-28T07:38:32.161899+00:00
- Updated: 2026-05-28T11:01:24.096745+00:00

## Goals

- 修通 createSkill 真实入口闭环，使已实现模块通过 hook 流程协作完成拦截、确认、执行指令、回退和追溯。
- 新增入口级测试覆盖 onUserInput/onAIResponse/用户确认/编辑重译/取消/差异回退/迷你确认。

## Non-Goals

- 不实现真实 Codex 平台 UI 按钮 SDK 适配。
- 不引入跨 session 持久化存储。

## Exit Criteria

- createSkill hooks 在初始状态可正常处理用户输入和 compiled_intent，不再发生非法状态转移。
- 确认执行会生成直接执行指令并记录 confirm_execution 操作。
- 差异回退会渲染锁定全卡、迷你确认卡，并在确认后仅执行被修改子任务。
- 演化链记录包含版本快照、触发源、操作日志和结构化 diff。

## Validation Checklist

- npm test
- npm run build
- 入口级 smoke：createSkill 主闭环可完成输入→确认卡→确认执行→回退→迷你确认。

## Closure Evidence

- docs/plans/plan-009-end-to-end-skill-loop.md
- audit-009-end-to-end-skill-loop

## Verification Runs

- ver-6ef7edb6dfd6
- ver-8213f417f4ba
- ver-59e79bdf6cc5

## Audits

- audit-009-end-to-end-skill-loop
