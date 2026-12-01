/**
 * Tests for lib/metadata.ts — pure extraction from `/v1/models` entries.
 */

import { describe, expect, it } from "vitest";

import {
	extractCompat,
	extractInput,
	extractName,
	extractReasoning,
	extractThinkingLevelMap,
	extractToolCalling,
} from "../lib/metadata.js";
import type { OpenAIModelEntry } from "../lib/types.js";

/** A full rich-metadata entry (qwen3.8-27b-mtp, as rendered by llama-swap v250). */
const RICH: OpenAIModelEntry = {
	id: "qwen3.8-27b-mtp",
	name: "",
	object: "model",
	created: 1787167483,
	owned_by: "llama-swap",
	architecture: {
		input_modalities: ["text", "image"],
		modality: "text+image->text",
		output_modalities: ["text"],
	},
	capabilities: { function_calling: true, vision: true },
	supported_parameters: ["tools", "tool_choice"],
	context_length: 262144,
	meta: {
		llamaswap: {
			type: "model",
			maxTokens: 131072,
			reasoning: true,
			thinkingLevelMap: {
				off: "low",
				minimal: null,
				low: "low",
				medium: "medium",
				high: null,
				xhigh: "xhigh",
				max: null,
			},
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
		n_ctx: 262144,
	},
	status: { value: "unloaded" },
};

/** A minimal entry (gemma-4-E4B-it) — only architecture + status, no metadata. */
const MINIMAL: OpenAIModelEntry = {
	id: "gemma-4-E4B-it",
	name: "",
	object: "model",
	created: 1787167482,
	owned_by: "llama-swap",
	architecture: {
		input_modalities: ["text"],
		modality: "text->text",
		output_modalities: ["text"],
	},
	meta: { llamaswap: { type: "model" } },
	status: { value: "unloaded" },
};

/** A bare OpenAI entry with no llama-swap extensions at all. */
const BARE: OpenAIModelEntry = {
	id: "some-model",
	name: "Some Model",
	object: "model",
	owned_by: "other",
};

describe("extractName", () => {
	it("prefers meta.llamaswap.name", () => {
		expect(extractName({ ...RICH, meta: { llamaswap: { ...RICH.meta!.llamaswap, name: "Custom" } } })).toBe("Custom");
	});

	it("falls back to top-level name when meta name absent", () => {
		expect(extractName({ id: "x", name: "Top Name" })).toBe("Top Name");
	});

	it("ignores empty-string names", () => {
		expect(extractName(MINIMAL)).toBe("gemma-4-E4B-it");
		expect(extractName({ id: "x", name: "" })).toBe("x");
	});

	it("falls back to id", () => {
		expect(extractName({ id: "only-id" })).toBe("only-id");
	});
});

describe("extractInput", () => {
	it("uses architecture.input_modalities when present", () => {
		expect(extractInput(RICH)).toEqual(["text", "image"]);
		expect(extractInput(MINIMAL)).toEqual(["text"]);
	});

	it("adds image when capabilities.vision is true even if modality list omits it", () => {
		const entry: OpenAIModelEntry = {
			id: "x",
			architecture: { input_modalities: ["text"] },
			capabilities: { vision: true },
		};
		expect(extractInput(entry)).toEqual(["text", "image"]);
	});

	it("defaults to text+image when nothing is reported (backward compat with PR #1)", () => {
		expect(extractInput({ id: "x" })).toEqual(["text", "image"]);
	});

	it("ignores unknown modalities", () => {
		const entry: OpenAIModelEntry = {
			id: "x",
			architecture: { input_modalities: ["text", "audio", "video"] as string[] },
		};
		expect(extractInput(entry)).toEqual(["text"]);
	});
});

describe("extractReasoning", () => {
	it("reads meta.llamaswap.reasoning", () => {
		expect(extractReasoning(RICH)).toBe(true);
	});

	it("defaults to false when absent", () => {
		expect(extractReasoning(MINIMAL)).toBe(false);
		expect(extractReasoning(BARE)).toBe(false);
	});
});

describe("extractThinkingLevelMap", () => {
	it("returns the authored map verbatim, including nulls", () => {
		const map = extractThinkingLevelMap(RICH)!;
		expect(map.off).toBe("low");
		expect(map.minimal).toBeNull();
		expect(map.xhigh).toBe("xhigh");
		expect(map.max).toBeNull();
	});

	it("returns undefined when not authored", () => {
		expect(extractThinkingLevelMap(MINIMAL)).toBeUndefined();
		expect(extractThinkingLevelMap(BARE)).toBeUndefined();
	});
});

describe("extractCompat", () => {
	it("returns the authored compat block, including chatTemplateKwargs with $var", () => {
		const compat = extractCompat(RICH)!;
		expect(compat.supportsDeveloperRole).toBe(false);
		expect(compat.thinkingFormat).toBe("chat-template");
		const kwargs = compat.chatTemplateKwargs as Record<string, unknown>;
		expect(kwargs.enable_thinking).toEqual({ $var: "thinking.enabled" });
		expect(kwargs.reasoning_effort).toEqual({ $var: "thinking.effort", omitWhenOff: true });
		expect(kwargs.preserve_thinking).toBe(true);
	});

	it("returns undefined when not authored", () => {
		expect(extractCompat(MINIMAL)).toBeUndefined();
		expect(extractCompat(BARE)).toBeUndefined();
	});
});

describe("extractToolCalling", () => {
	it("detects via capabilities.function_calling", () => {
		expect(extractToolCalling(RICH)).toBe(true);
	});

	it("detects via supported_parameters including tools", () => {
		const entry: OpenAIModelEntry = {
			id: "x",
			capabilities: { function_calling: false },
			supported_parameters: ["tools"],
		};
		expect(extractToolCalling(entry)).toBe(true);
	});

	it("returns false when neither signal present", () => {
		expect(extractToolCalling(MINIMAL)).toBe(false);
		expect(extractToolCalling(BARE)).toBe(false);
	});
});