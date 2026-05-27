# Plan: 差异回退与演化链追溯

## Metadata

- ID: plan-004-rollback-tracing
- Status: closed
- Attractor: docs/architecture/attractors/intent-compiler-attractor.md
- Baseline: 产品需求文档（PRD）.md
- Owner: sdk
- Created: 2026-05-27T15:58:55.214929+00:00
- Updated: 2026-05-27T16:09:20.984313+00:00

## Goals

- 实现子任务粒度的差异回退（全卡锁定+高亮可编辑）
- 实现迷你对比确认卡（仅展示修改部分）
- 实现副作用检测与警告（局部修改影响其他锁定部分时给出醒目提醒）
- 实现完整演化链追溯（版本链+触发源+操作日志）
- 实现结构化差异记录（JSON Patch 格式）

## Non-Goals

- 用户偏好设置（全卡/迷你卡跳过）
- 跨平台适配

## Exit Criteria

- 回退后仅被标记子任务可编辑，其余锁定
- 迷你确认卡仅展示修改部分
- 演化链可完整回溯到初始输入

## Validation Checklist

- 差异回退集成测试
- 演化链追溯记录检查

## Closure Evidence

- docs/plans/plan-004-rollback-tracing.md
- audit-004-tracing

## Verification Runs

- ver-b94376ba1f29
- ver-a14bf31ed58c
- ver-0dac3d7db863

## Audits

- audit-004-tracing
