/**
 * Codex Skills 适配桥接层
 *
 * Codex 加载 skill.json 后：
 *   1. 执行 entry (dist/skill-entry.js)
 *   2. 调用 createSkill() 获取实例
 *   3. 注册 hooks 到对话流程
 *
 * 如果 Codex SDK API 与下方假设不同，只需改此文件。
 */

import { createSkill } from "./skill-entry.js";

export function registerOnCodex(): void {
  const skill = createSkill();

  // Codex 平台应按以下模式注册 hooks：
  //
  // CodexSDK.onUserInput(skill.hooks.onUserInput);
  // CodexSDK.onAIResponse(skill.hooks.onAIResponse);
  //
  // 具体 API 名称取决于 Codex 平台 Skills SDK。

  console.log("[Intent Compiler] Skills 已就绪");
}
