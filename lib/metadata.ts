/**
 * Pure extraction of pi-relevant model metadata from a llama-swap `/v1/models`
 * entry. No I/O — kept separate so it is trivially unit-testable.
 *
 * Field paths are confirmed against llama-swap v250 (PR #842 `capabilities` +
 * the `metadata`/`meta.llamaswap` feature):
 *
 *   id                 -> id
 *   contextWindow      -> context_length (top-level)
 *   input              -> architecture.input_modalities (["text","image"])
 *   reasoning          -> meta.llamaswap.reasoning
 *   maxTokens          -> meta.llamaswap.maxTokens
 *   thinkingLevelMap   -> meta.llamaswap.thinkingLevelMap
 *   compat             -> meta.llamaswap.compat (incl. chatTemplateKwargs $var)
 *   name               -> meta.llamaswap.name (if set) or name
 *
 * `cmd`/`cmdStop`/`env` are NOT exposed by `/v1/models` — only `capabilities`
 * + `metadata` — so serving over the wire leaks no launch commands or secrets.
 */

import type {
	ModelCompat,
	OpenAIModelEntry,
	ThinkingLevelMap,
} from "./types.js";

/** Default input modalities when `/v1/models` reports none. */
const DEFAULT_INPUT: ("text" | "image")[] = ["text", "image"];

/** Returns `meta.llamaswap` if present and object-shaped, else undefined. */
function getLlamaSwapMeta(entry: OpenAIModelEntry): Record<string, unknown> | undefined {
	const meta = entry.meta;
	if (!meta || typeof meta !== "object") return undefined;
	const ls = meta.llamaswap;
	if (ls && typeof ls === "object") return ls as Record<string, unknown>;
	return undefined;
}

/**
 * Resolves the display name: `meta.llamaswap.name` → top-level `name` → `id`.
 * Empty strings are treated as absent.
 * @param entry - Model object from `/v1/models`.
 */
export function extractName(entry: OpenAIModelEntry): string {
	const ls = getLlamaSwapMeta(entry);
	const fromMeta = ls ? ls.name : undefined;
	if (typeof fromMeta === "string" && fromMeta.length > 0) return fromMeta;
	if (typeof entry.name === "string" && entry.name.length > 0) return entry.name;
	return entry.id;
}

/**
 * Resolves input modalities from `architecture.input_modalities`, falling back
 * to `["text","image"]` when absent (preserves the pre-existing default and the
 * intent of upstream PR #1 — "allow input to accept both text and image types").
 * Adds `"image"` when `capabilities.vision` is true but modality list omits it.
 * @param entry - Model object from `/v1/models`.
 */
export function extractInput(entry: OpenAIModelEntry): ("text" | "image")[] {
	const raw = entry.architecture?.input_modalities;
	const set = new Set<"text" | "image">();
	if (Array.isArray(raw)) {
		for (const m of raw) {
			if (m === "text" || m === "image") set.add(m);
		}
	}
	if (entry.capabilities?.vision === true) set.add("image");
	if (set.size === 0) return [...DEFAULT_INPUT];
	// Keep a stable, readable order: text first.
	const out: ("text" | "image")[] = [];
	if (set.has("text")) out.push("text");
	if (set.has("image")) out.push("image");
	return out.length > 0 ? out : [...DEFAULT_INPUT];
}

/**
 * Resolves the reasoning flag from `meta.llamaswap.reasoning` (default false).
 * @param entry - Model object from `/v1/models`.
 */
export function extractReasoning(entry: OpenAIModelEntry): boolean {
	const ls = getLlamaSwapMeta(entry);
	return ls?.reasoning === true;
}

/**
 * Resolves the thinking-level map from `meta.llamaswap.thinkingLevelMap`.
 * @param entry - Model object from `/v1/models`.
 */
export function extractThinkingLevelMap(entry: OpenAIModelEntry): ThinkingLevelMap | undefined {
	const ls = getLlamaSwapMeta(entry);
	const raw = ls?.thinkingLevelMap;
	if (!raw || typeof raw !== "object") return undefined;
	// Pass through verbatim; the authored shape already matches pi's
	// ThinkingLevelMap (off|minimal|low|medium|high|xhigh|max -> string|null).
	return raw as ThinkingLevelMap;
}

/**
 * Resolves the compat block from `meta.llamaswap.compat`, including
 * `chatTemplateKwargs` with `$var` placeholders. Passed through verbatim.
 * @param entry - Model object from `/v1/models`.
 */
export function extractCompat(entry: OpenAIModelEntry): ModelCompat | undefined {
	const ls = getLlamaSwapMeta(entry);
	const raw = ls?.compat;
	if (!raw || typeof raw !== "object") return undefined;
	return raw as ModelCompat;
}

/**
 * Whether the model advertises tool/function calling. Informational only — pi's
 * `ProviderModelConfig` has no per-model tool flag; openai-completions sends
 * tools when defined. Surfaced for logging/future use.
 * @param entry - Model object from `/v1/models`.
 */
export function extractToolCalling(entry: OpenAIModelEntry): boolean {
	if (entry.capabilities?.function_calling === true) return true;
	const params = entry.supported_parameters;
	if (Array.isArray(params) && params.includes("tools")) return true;
	return false;
}
