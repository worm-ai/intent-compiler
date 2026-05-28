---
name: intent-compiler
description: Use when the user wants session-scoped strict intent interception, clarification, structured intent compilation, and confirmation before side effects.
---

# Intent Compiler

Intent Compiler is installed as a Codex `UserPromptSubmit` hook. At the start of a Codex session, it asks whether strict interception should be enabled for that session only.

- If the user enables strict interception, ambiguous requests are converted into clarification or structured-intent instructions before any side effects.
- If the user declines, the current session proceeds with normal Codex behavior.
- The choice is keyed by Codex `session_id`, not a global permanent setting.
