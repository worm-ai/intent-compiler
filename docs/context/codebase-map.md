# Codebase Map — Intent Compiler

```
.
├── .abh/                    # ABH 运行时结构化数据（JSON）
│   ├── attractors/          # 吸引子注册记录
│   ├── audits/              # 审计记录
│   ├── memory/              # 记忆记录
│   ├── plans/               # 计划记录
│   ├── verifications/       # 验证记录
│   └── roadmap.json         # 路线图队列
├── docs/                    # ABH 人类可读文档
│   ├── architecture/
│   │   └── attractors/      # 吸引子文档
│   ├── audits/              # 审计文档
│   ├── context/             # 项目上下文
│   ├── design/              # 设计文档
│   ├── memory/              # 记忆文档
│   ├── plans/               # 计划文档
│   └── requirements/        # 需求文档
├── 产品需求文档（PRD）.md   # 完整 PRD
└── README.md                # 项目介绍
```

## 当前活跃计划

| 计划 ID | 标题 | 状态 |
|---------|------|------|
| plan-001-foundation | 项目骨架与 Hook 管理器 | draft |
| plan-002-ambiguity-clarification | 歧义评估与澄清对话 | draft |
| plan-003-intent-confirmation | 意图生成与确认渲染 | draft |
| plan-004-rollback-tracing | 差异回退与演化链追溯 | draft |

> 通过 `abh plan list` 获取最新状态。
