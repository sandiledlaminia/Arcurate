// True when a change failed because it broke the named unique rule. This
// catches two people saving the same value at the same moment.
export function brokeUniqueRule(error: unknown, rule: string): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error && "code" in cause && cause.code === "23505"
    && "constraint" in cause && cause.constraint === rule;
}
