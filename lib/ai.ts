import { generateObject } from "ai";
import { google } from "@ai-sdk/google";
import type { z } from "zod";

/**
 * Shared Gemini structured-output call with multi-model fallback.
 *
 * Model IDs die (404 "no longer available") and get throttled (503 "high demand"),
 * so a single hardcoded id makes every AI route brittle. Candidates are tried in
 * order and the first success wins.
 *
 * Fallbacks are verified against this project's API key. `gemini-1.5-*` and
 * `gemini-2.0-*` are NOT included — they are fully retired and always 404.
 */
const FALLBACK_MODELS = [
  "gemini-3.5-flash",
  "gemini-3-flash-preview",
  "gemini-3.8-flash",
  "gemini-flash-latest",
];

/** `GEMINI_MODEL` first, then the fallbacks, without duplicates. */
export function candidateModels(): string[] {
  const configured = (process.env.GEMINI_MODEL ?? "").trim();
  const all = configured ? [configured, ...FALLBACK_MODELS] : [...FALLBACK_MODELS];
  return all.filter((model, index) => all.indexOf(model) === index);
}

/**
 * Hard ceiling for a single model attempt. A hung or rate-limited model is
 * aborted here (instead of the default SDK exponential backoff) so the fallback
 * chain moves on immediately rather than freezing the request for minutes.
 */
const PER_ATTEMPT_TIMEOUT_MS = 30_000;

/** Trim provider errors down to a short, log-friendly one-liner. */
function shortReason(error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  return reason.replace(/\s+/g, " ").slice(0, 300);
}

type GenerateArgs<T extends z.ZodType> = {
  /** Log prefix, e.g. "[POST /api/smart-swap]". */
  step: string;
  system: string;
  prompt: string;
  schema: T;
  /** Optional inline image (base64) — switches the call to a multimodal message. */
  image?: { mediaType: string; base64: string };
};

/**
 * Runs `generateObject` against each candidate model until one succeeds.
 * Throws the last captured error when every candidate fails.
 */
export async function generateObjectWithFallback<T extends z.ZodType>({
  step,
  system,
  prompt,
  schema,
  image,
}: GenerateArgs<T>): Promise<{ object: z.infer<T>; model: string }> {
  let lastError: unknown = null;

  // A base64 image goes through `messages`; plain text stays on `prompt`.
  const promptField = image
    ? {
        messages: [
          {
            role: "user" as const,
            content: [
              { type: "text" as const, text: prompt },
              {
                type: "file" as const,
                mediaType: image.mediaType,
                data: { type: "data" as const, data: image.base64 },
              },
            ],
          },
        ],
      }
    : { prompt };

  for (const modelName of candidateModels()) {
    const startedAt = Date.now();
    console.info(`${step} Trying model "${modelName}"…`);
    try {
      const { object } = await generateObject({
        model: google(modelName),
        instructions: system,
        ...promptField,
        schema,
        // Fail fast: no SDK-level retry/backoff so a throttled or dead model
        // hands off to the next candidate immediately.
        maxRetries: 0,
        // A single attempt can never hang for minutes.
        abortSignal: AbortSignal.timeout(PER_ATTEMPT_TIMEOUT_MS),
        // Structured JSON generation needs no chain-of-thought; disabling
        // reasoning keeps Gemini Flash structured responses in the seconds range.
        reasoning: "none",
      });
      const ms = Date.now() - startedAt;
      console.info(`${step} Model "${modelName}" succeeded in ${ms}ms`);
      return { object: object as z.infer<T>, model: modelName };
    } catch (error: unknown) {
      lastError = error;
      const ms = Date.now() - startedAt;
      console.warn(
        `${step} Model "${modelName}" failed after ${ms}ms, trying next candidate: ${shortReason(error)}`,
      );
    }
  }

  throw lastError ?? new Error("No Gemini model candidates configured");
}
