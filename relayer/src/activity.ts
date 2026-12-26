import type { Deps } from "./app";
import { invalidRequest } from "./errors";
import { jsonInt } from "./ledger";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/** A session's served requests, newest first: model, tokens, and charge, never prompt or reply content.
 * `before` is the id of the last one already read, for the page after it. */
export async function activity(deps: Deps, session: string, limitParam: string | undefined, beforeParam?: string) {
  const limit = limitParam === undefined ? DEFAULT_LIMIT : Number(limitParam);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw invalidRequest(`limit must be a whole number from 1 to ${MAX_LIMIT}`);
  const before = beforeParam === undefined ? null : Number(beforeParam);
  if (before !== null && (!Number.isSafeInteger(before) || before < 1)) throw invalidRequest("before must be the id of a request");
  return {
    object: "list",
    session,
    data: (await deps.store.requestsFor(session, limit, before)).map((entry) => ({
      id: entry.id,
      model: deps.ledger.aliasFor(entry.modelId)?.alias ?? `model ${entry.modelId}`,
      model_id: entry.modelId,
      prompt_tokens: entry.promptTokens,
      completion_tokens: entry.completionTokens,
      charge: jsonInt(entry.charge),
      client: entry.client,
      key_name: entry.keyName,
      created_at: entry.createdAt,
    })),
  };
}
