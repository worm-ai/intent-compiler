# Intent Compiler (意图编译器)

> 运行在 **Codex 平台**的 Skills，作为人与 AI 之间的"意图编译层"。
>
> **自然语言 → 结构化意图翻译 → 人类确认 → AI 执行 → 不满意回退**

---

## Quickstart — 一键安装到 Codex

```bash
git clone <repo-url> && cd intent-compiler
npm install
bash scripts/install.sh          # 一键构建 + 安装到 Codex
```

`install.sh` 做了什么：
1. 自动检测 Codex Skills 目录（`~/.codex/skills`、`~/.config/codex/skills` 等）
2. 构建项目（`npm run build`）
3. 复制 `dist/` 和 `skill.json` 到 Codex Skills 路径
4. 验证安装完整性

**指定路径**（如果不在默认位置）：

```bash
bash scripts/install.sh /your/custom/codex/skills
```

**手动验证**：

```bash
npm test    # 89 个测试全部通过
```

---

## 在 Codex 中使用

### 它是怎么工作的

Codex 加载 Skills 的流程是：

```
Codex 平台
  │
  ├─ 扫描 Skills 路径 ──────────→ 找到 skill.json
  │
  ├─ 读取 skill.json
  │    ├─ entry: "dist/skill-entry.js"   ← 入口文件
  │    ├─ hooks: { on_user_input, on_ai_response }  ← 声明要拦截的事件
  │    └─ config: { ... }               ← 默认配置
  │
  ├─ 动态 import(entry) ─────────→ 加载 skill-entry.js
  │
  ├─ 调用 createSkill(config) ───→ 获取 SkillInstance
  │    └─ 返回 { hooks, state }
  │
  ├─ 注册 hooks
  │    ├─ hooks.onUserInput(input, sessionId)  绑定到"用户发消息"事件
  │    └─ hooks.onAIResponse(resp, sessionId) 绑定到"AI 回复"事件
  │
  └─ 对话流程中：
       用户输入 → onUserInput → [反问/编译/继续] → AI 回复 → onAIResponse → [拦截/展示确认卡]
```

### 安装方式

**方式一：一键安装（推荐）**

```bash
bash scripts/install.sh
```

**方式二：本地 Skills 目录**

```bash
# 构建完成后，把 dist/ 和 skill.json 放到 Codex 的 Skills 加载路径下
cp -r dist /path/to/codex/skills/intent-compiler/
cp skill.json /path/to/codex/skills/intent-compiler/
```

Codex 重启后会自动发现并加载。验证是否加载成功：

```bash
# 在 Codex 日志中应看到：
[Intent Compiler] Skills 已就绪
```

**方式三：NPM 包引用**

```bash
npm publish
# 然后在 Codex 的 Skills 配置中引用包名
```

---

## 编程使用

### 基本用法

```js
import { createSkill } from "intent-compiler";

// 创建 Skills 实例（所有参数可选）
const skill = createSkill({
  ambiguityThreshold: 0.4,        // 歧义触发阈值 (0-1)
  clarificationStrategy: "smart",  // always_ask | minimal_ask | smart
  confirmationMode: "full_card",   // full_card | mini_card | auto_execute
});

// 注册到 Codex（假设 Codex SDK 提供以下 API）
CodexSDK.registerSkill({
  name: "intent-compiler",
  onUserInput: skill.hooks.onUserInput,
  onAIResponse: skill.hooks.onAIResponse,
});
```

### 钩子说明

**`onUserInput(input, sessionId)`** — 用户发送消息时调用

| 返回值 | 说明 |
|--------|------|
| `{ action: "continue" }` | 低歧义，正常放行 |
| `{ action: "clarify", injection }` | 高歧义，注入反问指令给 AI |
| `{ action: "compile" }` | 直接编译意图 |

**`onAIResponse(response, sessionId)`** — AI 回复时调用

| 返回值 | 说明 |
|--------|------|
| `{ intercepted: false }` | 普通回复，放行展示 |
| `{ intercepted: true, displayContent }` | 是 compiled_intent，替换为确认卡片 |

### 状态查询

```js
// 查看当前流程状态
const currentState = skill.state.getState();
// "idle" | "evaluating" | "clarifying" | "awaiting_confirmation" | ...

// 查看状态转移历史
const history = skill.state.getHistory();
// [{ from, to, event, timestamp }, ...]
```

---

## 配置参数

| 参数 | 默认值 | 说明 |
|------|--------|------|
| `ambiguityThreshold` | `0.4` | 歧义评估触发阈值（0-1） |
| `clarificationStrategy` | `"smart"` | 反问策略：`always_ask`（全量）/ `minimal_ask`（仅高歧义）/ `smart`（阈值驱动） |
| `confirmationMode` | `"full_card"` | 确认模式：`full_card`（全卡确认）/ `mini_card`（迷你确认）/ `auto_execute`（自动执行） |

---

## 架构概览

```
用户输入 → ┌─────────────────────────────────────────┐
            │         Intent Compiler Skills          │
            │                                         │
            │  ┌─────────────┐    ┌────────────────┐  │
            │  │ 歧义评估器  │───→│ 状态机调度     │  │
            │  │ (15条规则)  │    │ (9状态15事件)  │  │
            │  └──────┬──────┘    └────────┬───────┘  │
            │         │                    │          │
            │  ┌──────▼──────┐   ┌────────▼───────┐  │
            │  │ 澄清对话    │   │ 输出校验器     │  │
            │  │ (差异感知)  │   │ (Schema+标记)  │  │
            │  └─────────────┘   └────────┬───────┘  │
            │  ┌──────────────────────────▼───────┐  │
            │  │ 确认卡片 → 差异回退 → 迷你确认 │  │
            │  └──────────────────────────────────┘  │
            │                                         │
            │  ┌──────────┐  ┌───────────────────┐  │
            │  │ 模板库   │  │ 个性化学习        │  │
            │  │ (4领域)  │  │ (权重自适应调整)  │  │
            │  └──────────┘  └───────────────────┘  │
            └─────────────────────────────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │  Codex 大模型执行  │
                    └───────────────────┘
```

## 模块清单

| 模块 | 路径 | 功能 |
|------|------|------|
| Skills 入口 | `src/skill-entry.ts` | `createSkill()` — Codex 加载入口 |
| Codex 桥接 | `src/codex-bridge.ts` | SDK 注册适配模板 |
| 状态机 | `src/state-machine/` | 9 状态 15 事件（评估→澄清→确认→执行→回退） |
| 歧义评估 | `src/ambiguity/` | 4 类歧义 15 条规则 + 差异感知反问 |
| 校验器 | `src/validator/` | compiled_intent 标记检测 + JSON Schema 校验 |
| 渲染器 | `src/renderer/` | 对比视图 + 回退锁定卡 + 迷你确认卡 |
| 追溯 | `src/tracing/` | 版本链 + JSON Patch diff + 副作用检测 |
| 偏好 | `src/preferences/` | 反问策略 / 确认模式 / 个性化学习自适应 |
| 模板 | `src/intent-templates/` | 4 领域 11 模板 + 关键词匹配器 |

## 文件清单

```
intent-compiler/
├── skill.json              # Codex Skills 清单（入口/钩子声明/配置）
├── scripts/
│   └── install.sh          # 一键安装脚本
├── dist/                   # 构建产出（Codex 实际加载）
├── src/                    # 源码
├── tests/                  # 测试
└── package.json
```

## 开发

```bash
npm test                  # vitest run（89 个测试）
npm run test:watch        # 监听模式
npm run build             # tsc → dist/
npm run lint              # tsc --noEmit
```
