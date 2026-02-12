import { xai } from "@ai-sdk/xai";

/**
 * Central model registry.
 * Switch primary/fallback models in one place.
 * All callers use `primaryModel` / `fallbackModel` — no hardcoded strings.
 */

export const primaryModel = xai("grok-4-1-fast-reasoning");
export const fallbackModel = xai("grok-4-fast-reasoning");

// For post generation (needs to be high quality)
export const postGenerationModel = xai("grok-4-1-fast-reasoning");

// For quick tasks (insights, reply suggestions)
export const fastModel = xai("grok-4-1-fast-reasoning");
