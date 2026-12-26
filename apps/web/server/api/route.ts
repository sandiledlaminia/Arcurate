// Wraps an API route so that every one follows the same steps: check the
// token, find the company and role, check permission, check the input, run the
// work in one transaction, and reply in one format.

import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { Problem } from "../../domain/errors";
import { mayAct, type Actor, type Permission } from "../../domain/permissions/permissions";
import { loadActor } from "../auth/load-actor";
import { verifyToken, type VerifiedUser } from "../auth/verify-token";
import { inUserTransaction, type Transaction } from "../db/transaction";
import { errorResponse } from "./errors";

const MAX_BODY_BYTES = 100_000;

type Options<Body> = {
  // "any" means any linked user. Naming it makes an open route a visible choice.
  permission: Permission | "any";
  body?: z.ZodType<Body>;
};

type Context<Params, Body> = { tx: Transaction; actor: Actor; params: Params; body: Body };
type Route<Params> = { params: Promise<Params> };

// For everything a linked user does.
//
// "finish" is optional. It runs after the database work has ended, so a slow
// call to another service never holds a database connection.
export function apiRoute<Params = Record<string, never>, Body = undefined, Result = unknown>(
  options: Options<Body>,
  work: (context: Context<Params, Body>) => Promise<Result>,
  finish?: (result: Result) => Promise<unknown>
) {
  return (request: Request, route: Route<Params>) =>
    handle(request, options.body, async (tx, user, rawBody) => {
      const actor = await loadActor(tx, user);
      if (options.permission !== "any" && !mayAct(actor, options.permission)) {
        throw new Problem("forbidden", "not_allowed", "You do not have permission to do this.");
      }
      return work({ tx, actor, params: await route.params, body: parseBody(options.body, rawBody) });
    }, finish);
}

// Only for sign-up and activation, where the user has no company yet. The work
// itself must decide which company applies, without trusting the client.
export function newUserRoute<Body>(
  options: { body: z.ZodType<Body> },
  work: (context: { tx: Transaction; user: VerifiedUser; body: Body }) => Promise<unknown>
) {
  return (request: Request) =>
    handle(request, options.body, (tx, user, rawBody) =>
      work({ tx, user, body: parseBody(options.body, rawBody) }));
}

async function handle<Result>(
  request: Request,
  bodySchema: z.ZodType | undefined,
  work: (tx: Transaction, user: VerifiedUser, rawBody: unknown) => Promise<Result>,
  finish?: (result: Result) => Promise<unknown>
): Promise<Response> {
  // Read before the "try": during a build, Next.js stops here on purpose,
  // and that signal must not be caught and reported as an error.
  const authorization = request.headers.get("authorization");
  const requestId = randomUUID();
  try {
    if (!authorization?.startsWith("Bearer ")) {
      throw new Problem("signed_out", "sign_in_required", "Sign in to continue.");
    }
    const isWrite = request.method !== "GET";
    const user = await verifyToken(authorization.slice("Bearer ".length), isWrite);
    const rawBody = bodySchema ? await readJson(request) : undefined;
    const result = await inUserTransaction(user.uid, (tx) => work(tx, user, rawBody));
    return Response.json(finish ? await finish(result) : result, {
      headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) {
    throw new Problem("invalid", "body_too_large", "The request is too large.");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Problem("invalid", "invalid_json", "The request is not valid JSON.");
  }
}

function parseBody<Body>(schema: z.ZodType<Body> | undefined, value: unknown): Body {
  if (!schema) return undefined as Body;
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    fields[issue.path.join(".") || "body"] ??= issue.message;
  }
  // Forms show one line of text, so a single problem becomes the message.
  const messages = Object.values(fields);
  const message = messages.length === 1 ? messages[0] : "Check the details and try again.";
  throw new Problem("invalid", "invalid_input", message, fields);
}
