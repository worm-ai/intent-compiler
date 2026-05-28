export function createSkill() {
  return {
    hooks: {
      async onUserInput(prompt, sessionId) {
        return {
          action: "clarify",
          injection: `fixture injection for ${sessionId}: ${prompt}`,
        };
      },
    },
  };
}
