# Plan: 用户偏好设置

## Metadata

- ID: plan-005-user-preferences
- Status: closed
- Attractor: docs/architecture/attractors/intent-compiler-attractor.md
- Baseline: 产品需求文档（PRD）.md
- Owner: sdk
- Created: 2026-05-27T16:10:05.745617+00:00
- Updated: 2026-05-27T16:11:45.294518+00:00

## Goals

- 实现 UserPreferences 配置类型定义（反问策略、确认模式、阈值）
- AssessorConfig 接入用户偏好设置
- Renderer 接入确认模式配置（全卡/迷你卡跳过）

## Non-Goals

- 用户持久化存储（localStorage/file）
- 个性化学习系统

## Exit Criteria

- UserPreferences 可控制反问策略（总是先问/尽量不问/智能判断）
- 确认模式可配置全卡或直接执行

## Validation Checklist

- UserPreferences 单元测试
- 偏好配置集成测试

## Closure Evidence

- docs/plans/plan-005-user-preferences.md
- audit-005-preferences

## Verification Runs

- ver-a956ac6aa47f

## Audits

- audit-005-preferences
