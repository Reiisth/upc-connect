import "server-only";
import type { DecisionSupportErrorCode } from "./errors";

/** Temporary provider failures worth one more try. Configuration and key errors are never retried. */
export const RETRYABLE_PROVIDER_ERRORS: ReadonlySet<string> = new Set<DecisionSupportErrorCode>(["PROVIDER_UNAVAILABLE", "RATE_LIMITED", "PROVIDER_CONNECTION", "INVALID_RESPONSE"]);
/** Waits before the 2nd and 3rd attempt. */
export const PROVIDER_RETRY_DELAYS_MS = [2_000, 4_000] as const;
/** No new attempt starts once this much time has passed, keeping the request within the page's time limit. */
export const PROVIDER_RETRY_BUDGET_MS = 15_000;

export type ProviderAttempt = { attempt: number; outcome: string; latencyMs: number };

function errorCode(error: unknown): string | undefined {
  // Duck-typed so the check also works across separately loaded module copies (research harness).
  if (!error || typeof error !== "object") return undefined;
  const value = error as { name?: unknown; code?: unknown };
  return value.name === "DecisionSupportError" && typeof value.code === "string" ? value.code : undefined;
}

/** Up to three provider attempts for temporary failures, within a fixed time budget. */
export async function withProviderRetry<T>(request: () => Promise<T>, options: {
  onAttempt?: (attempt: ProviderAttempt) => void; sleep?: (ms: number) => Promise<void>; now?: () => number;
} = {}): Promise<T> {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const started = now();
  for (let attempt = 1; ; attempt++) {
    const t0 = now();
    try {
      const result = await request();
      options.onAttempt?.({ attempt, outcome: "returned", latencyMs: now() - t0 });
      return result;
    } catch (error) {
      const code = errorCode(error);
      options.onAttempt?.({ attempt, outcome: code ?? "UNKNOWN", latencyMs: now() - t0 });
      const delay = PROVIDER_RETRY_DELAYS_MS[attempt - 1];
      if (!code || !RETRYABLE_PROVIDER_ERRORS.has(code) || delay === undefined || now() - started + delay > PROVIDER_RETRY_BUDGET_MS) throw error;
      await sleep(delay);
    }
  }
}
