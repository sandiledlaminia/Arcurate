// An expected problem, such as "not allowed" or "already reviewed".
// Its message is written for the user, so it is safe to show them.
// Anything else that is thrown is treated as a bug and hidden from the client.

export type ProblemKind = "invalid" | "signed_out" | "forbidden" | "not_found" | "conflict" | "unavailable";

export class Problem extends Error {
  constructor(
    readonly kind: ProblemKind,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>
  ) {
    super(message);
    this.name = "Problem";
  }
}
