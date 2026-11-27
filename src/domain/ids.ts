import type { Id } from "./types";

/**
 * Stable entity IDs. Uses Web Crypto `randomUUID` (available in modern
 * browsers, Node 19+, and workers) so the domain layer has no runtime deps.
 */
export function createId(): Id {
  return globalThis.crypto.randomUUID();
}
