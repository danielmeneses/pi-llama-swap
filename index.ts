/**
 * Pi extension entry: llama-swap provider with dynamic model discovery.
 *
 * Usage: pi -e /path/to/pi-llama-swap  (or live-linked into ~/.pi/agent/extensions/)
 *
 * Config (optional): ~/.pi/agent/pi-llama-swap.json overrides defaults.
 * Env (optional): LLAMA_SWAP_URL / LLAMA_SWAP_PORT / LLAMA_SWAP_API_KEY.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { loadConfig, saveContextOverride } from "./lib/config.js";
import { refreshProvider, PROVIDER_ID } from "./lib/provider.js";

/**
 * Pi extension factory (async for model discovery before startup).
 * @param pi - Extension API instance.
 */
export default async function llamaSwapExtension(pi: ExtensionAPI): Promise<void> {
	const config = await loadConfig();
	const result = await refreshProvider(pi, config, { isInitial: true });

	if (result.error) {
		console.warn(`[llama-swap] ${result.error}`);
	}

	pi.registerCommand("llama-swap:refresh", {
		description: "Re-fetch models from llama-swap /v1/models and re-register the provider",
		handler: async (_args, ctx) => {
			const fresh = await loadConfig();
			const r = await refreshProvider(pi, fresh);
			if (r.error) {
				ctx.ui.notify(`llama-swap refresh failed: ${r.error}`, "error");
				return;
			}
			ctx.ui.notify(`llama-swap refreshed: ${r.modelCount} models from ${r.baseUrl}.`);
		},
	});

	pi.registerCommand("llama-swap-set-context-length", {
		description: "Set or clear context window override for the current model",
		handler: async (args, ctx) => {
			const model = ctx.model;
			if (!model || model.provider !== PROVIDER_ID) {
				ctx.ui.notify("No llama-swap model selected. Use /model first.", "warning");
				return;
			}

			const trimmed = args.trim();

			if (trimmed === "auto") {
				const ok = await ctx.ui.confirm(
					"Clear context override",
					`Use auto-detected context window for "${model.id}"?`,
				);
				if (!ok) return;

				await saveContextOverride(model.id, undefined);
				// ponyail: reload config + refresh to pick up removed override
				const fresh = await loadConfig();
				await refreshProvider(pi, fresh);
				ctx.ui.notify(`Context override removed for ${model.id}. Now auto-detected.`);
				return;
			}

			const ctxSize = Number(trimmed);
			if (!Number.isInteger(ctxSize) || ctxSize < 1) {
				ctx.ui.notify(
					"Invalid context size. Use a positive integer or \"auto\".\nExample: /llama-swap-set-context-length 32768",
					"error",
				);
				return;
			}

			const ok = await ctx.ui.confirm(
				"Set context override",
				`Set context window to ${ctxSize} for "${model.id}"?`,
			);
			if (!ok) return;

			await saveContextOverride(model.id, ctxSize);
			// ponyail: reload config + refresh to pick up new override
			const fresh = await loadConfig();
			await refreshProvider(pi, fresh);
			ctx.ui.notify(`Context window for ${model.id} set to ${ctxSize}.`);
		},
	});
}
