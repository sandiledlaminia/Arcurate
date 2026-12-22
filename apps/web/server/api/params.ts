import { z } from "zod";
import { Problem } from "../../domain/errors";

// A badly formed ID cannot match anything, so it is simply "not found".
export function requireId(value: string, notFound: string): string {
  const parsed = z.uuid().safeParse(value);
  if (!parsed.success) throw new Problem("not_found", "not_found", notFound);
  return parsed.data;
}
