// Turns any error into the one JSON format every API route uses.

import { Problem, type ProblemKind } from "../../domain/errors";

const STATUS: Record<ProblemKind, number> = {
  invalid: 400,
  signed_out: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  unavailable: 503, // another service we depend on is not answering
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
    requestId: string;
  };
};

export function errorResponse(error: unknown, requestId: string): Response {
  let status = 500;
  let body: ApiErrorBody["error"] = {
    code: "internal_error",
    message: "Something went wrong. Please try again.",
    requestId,
  };

  if (error instanceof Problem) {
    status = STATUS[error.kind];
    body = {
      code: error.code,
      message: error.message,
      ...(error.fields ? { fields: error.fields } : {}),
      requestId,
    };
  } else {
    // A failed query's own message includes the values sent to it, which could
    // be salaries or ID numbers. Log where it failed, not what it contained.
    console.error(`Request ${requestId} failed: ${describe(error)}`);
  }

  return Response.json({ error: body } satisfies ApiErrorBody, {
    status,
    headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
  });
}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return "unknown error";
  const root = error.cause instanceof Error ? error.cause : error;
  const code = "code" in root ? ` ${String(root.code)}` : "";
  const place = error.stack?.split("\n").filter((line) => line.trimStart().startsWith("at ")).slice(0, 4).join("\n") ?? "";
  return `${root.name}${code}\n${place}`;
}
