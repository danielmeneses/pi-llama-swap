/**
 * Shared types for the pi llama-swap extension.
 */

import type { OpenAICompletionsCompat, ThinkingLevelMap as PiThinkingLevelMap } from "@earendil-works/pi-ai";

/** Persisted connection settings for llama-swap. */
export interface LlamaSwapConfig {
	/** Origin without path, e.g. `http://127.0.0.1`. */
	origin: string;
	/** TCP port (1–65535). */
	port: number;
	/** OpenAI API path prefix (default `/v1`). */
	basePath?: string;
	/** Optional API key sent as Bearer when set. */
	apiKey?: string;
	/** Per-model context window overrides (model id -> tokens). */
	contextOverrides?: Record<string, number>;
}

/**
 * Compat block authored in llama-swap `metadata:` and rendered under
 * `meta.llamaswap.compat`. The authored shape matches pi's
 * `OpenAICompletionsCompat` (the openai-completions API this provider uses),
 * including `chatTemplateKwargs` with `$var` placeholders — passed through
 * verbatim.
 */
export type ModelCompat = OpenAICompletionsCompat;

/**
 * pi thinking-level map: pi levels (`off` + minimal..max) mapped to
 * provider/model-specific values; `null` marks a level as unsupported.
 */
export type ThinkingLevelMap = PiThinkingLevelMap;

/** `capabilities:` block from llama-swap PR #842, rendered at top level. */
export interface ModelCapabilities {
	function_calling?: boolean;
	vision?: boolean;
	[key: string]: unknown;
}

/** `architecture:` block rendered by llama-swap. */
export interface ModelArchitecture {
	input_modalities?: string[];
	output_modalities?: string[];
	modality?: string;
}

/** `status:` block rendered by llama-swap (`unloaded`/`loaded`/...). */
export interface ModelStatus {
	value?: string;
}

/** `meta.llamaswap` block — the authored `metadata:` rendered under `meta.llamaswap`. */
export interface LlamaSwapMeta {
	/** Always `"model"`. */
	type?: string;
	/** Display name override (falls back to top-level `name`, then `id`). */
	name?: string;
	/** Whether the model supports extended thinking. */
	reasoning?: boolean;
	/** Maximum output tokens. */
	maxTokens?: number;
	/** pi thinking-level → model-specific value map. */
	thinkingLevelMap?: ThinkingLevelMap;
	/** OpenAI-completions compatibility settings. */
	compat?: ModelCompat;
	/** Forward-compat: unknown metadata keys pass through untouched. */
	[key: string]: unknown;
}

/** `meta:` block from `/v1/models`. */
export interface ModelMeta {
	llamaswap?: LlamaSwapMeta;
	/** llama-swap also mirrors context length here as `n_ctx`. */
	n_ctx?: number;
	[key: string]: unknown;
}

/** OpenAI-compatible model entry from GET /v1/models, with llama-swap extensions. */
export interface OpenAIModelEntry {
	id: string;
	name?: string;
	/** Top-level context length (llama-swap PR #842 `capabilities.context`). */
	context_length?: number;
	/** Legacy aliases some upstreams report. */
	max_context_length?: number;
	context_window?: number;
	output_length?: number;
	max_tokens?: number;
	/** `capabilities:` block. */
	capabilities?: ModelCapabilities;
	/** `supported_parameters` list (e.g. `["tools","tool_choice"]`). */
	supported_parameters?: string[];
	/** `architecture:` block. */
	architecture?: ModelArchitecture;
	/** `meta:` block (holds `llamaswap` metadata). */
	meta?: ModelMeta;
	/** `status:` block (`unloaded` means no backend launched by discovery). */
	status?: ModelStatus;
	/** Forward-compat: unknown keys pass through. */
	[key: string]: unknown;
}

/** OpenAI-compatible models list response. */
export interface OpenAIModelsListResponse {
	object?: string;
	data: OpenAIModelEntry[];
}

/** Result of a provider refresh attempt. */
export interface RefreshResult {
	baseUrl: string;
	modelCount: number;
	error?: string;
}
