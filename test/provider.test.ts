/**
 * Tests for lib/provider.ts — mapModelToPi end-to-end mapping, including the
 * no-metadata backward-compat case.
 */

import { describe, expect, it } from "vitest";

import { mapModelToPi, mapOpenAIModelsToPi } from "../lib/provider.js";
import type { ModelCompat } from "../lib/types.js";
import type { OpenAIModelEntry } from "../lib/types.js";

const RICH: OpenAIModelEntry = {
	id: "qwen3.8-27b-mtp",
	name: "",
	architecture: { input_modalities: ["text", "image"] },
	capabilities: { function_calling: true, vision: true },
	supported_parameters: ["tools", "tool_choice"],
	context_length: 262144,
	meta: {
		llamaswap: {
			type: "model",
			maxTokens: 131072,
			reasoning: true,
			thinkingLevelMap: { off: "low", minimal: null, low: "low", medium: "medium", high: null, xhigh: "xhigh", max: null },
			compat: {
				supportsDeveloperRole: false,
				supportsReasoningEffort: false,
				thinkingFormat: "chat-template",
				chatTemplateKwargs: {
					enable_thinking: { $var: "thinking.enabled" },
					reasoning_effort: { $var: "thinking.effort", omitWhenOff: true },
					preserve_thinking: true,
				},
			},
		},
	},
	status: { value: "unloaded" },
};

const MINIMAL: OpenAIModelEntry = {
	id: "gemma-4-E4B-it",
	name: "",
	architecture: { input_modalities: ["text"] },
	meta: { llamaswap: { type: "model" } },
	status: { value: "unloaded" },
};

const BARE: OpenAIModelEntry = { id: "bare-model", name: "Bare", owned_by: "x" };

const EMPTY_CONTEXT = new Map<string, number>();
const EMPTY_MAX = new Map<string, number>();

describe("mapModelToPi — rich metadata", () => {
	it("maps every field from capabilities + meta.llamaswap", () => {
		const ctx = new Map([["qwen3.8-27b-mtp", 262144]]);
		const max = new Map([["qwen3.8-27b-mtp", 131072]]);
		const m = mapModelToPi(RICH, ctx, max);

		expect(m.id).toBe("qwen3.8-27b-mtp");
		expect(m.name).toBe("qwen3.8-27b-mtp"); // empty top-level name falls back to id
		expect(m.reasoning).toBe(true);
		expect(m.input).toEqual(["text", "image"]);
		expect(m.contextWindow).toBe(262144);
		expect(m.maxTokens).toBe(131072);
		expect(m.cost).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });

		expect(m.thinkingLevelMap).toEqual({
			off: "low", minimal: null, low: "low", medium: "medium", high: null, xhigh: "xhigh", max: null,
		});
		const compat = m.compat as ModelCompat | undefined;
		expect(compat?.supportsDeveloperRole).toBe(false);
		expect(compat?.thinkingFormat).toBe("chat-template");
	});
});

describe("mapModelToPi — minimal metadata", () => {
	it("uses defaults for absent metadata but keeps real input modalities", () => {
		const m = mapModelToPi(MINIMAL, EMPTY_CONTEXT, EMPTY_MAX);
		expect(m.id).toBe("gemma-4-E4B-it");
		expect(m.name).toBe("gemma-4-E4B-it");
		expect(m.reasoning).toBe(false);
		expect(m.input).toEqual(["text"]); // from architecture, not the text+image default
		expect(m.contextWindow).toBe(262144); // DEFAULT_CONTEXT_WINDOW
		expect(m.maxTokens).toBe(8192); // min(8192, floor(262144/4))
		expect(m.thinkingLevelMap).toBeUndefined();
		expect(m.compat).toBeUndefined();
	});
});

describe("mapModelToPi — backward-compat (no metadata)", () => {
	it("defaults input to text+image and reasoning to false", () => {
		const m = mapModelToPi(BARE, EMPTY_CONTEXT, EMPTY_MAX);
		expect(m.name).toBe("Bare");
		expect(m.reasoning).toBe(false);
		// Preserves the intent of upstream PR #1 (allow text+image) for unknown models.
		expect(m.input).toEqual(["text", "image"]);
		expect(m.thinkingLevelMap).toBeUndefined();
		expect(m.compat).toBeUndefined();
	});
});

describe("mapOpenAIModelsToPi", () => {
	it("maps a list preserving order", () => {
		const models = mapOpenAIModelsToPi([RICH, MINIMAL, BARE], EMPTY_CONTEXT, EMPTY_MAX);
		expect(models).toHaveLength(3);
		expect(models.map((m) => m.id)).toEqual(["qwen3.8-27b-mtp", "gemma-4-E4B-it", "bare-model"]);
	});
});