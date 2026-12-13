import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { GLOSSARY_TERMS } from "../islands/glossary-definitions";
import { METRIC_DEFINITIONS } from "../islands/metric-definitions";
import { JA_KEYS, ja, jaf, jax } from "./ja";

// test-setup.ts が ja() を素通しにしている。ここでは本物を使う。
vi.unmock("./ja");

const here = dirname(fileURLToPath(import.meta.url));

describe("ja", () => {
	it("辞書に無い文は英語のまま返す", () => {
		expect(ja("Not in the dictionary.")).toBe("Not in the dictionary.");
		expect(ja(undefined)).toBeUndefined();
	});

	it("Metrics の i の説明（定義と式）はすべて日本語になる", () => {
		for (const [id, def] of Object.entries(METRIC_DEFINITIONS)) {
			expect(ja(def.definition), `${id} definition`).not.toBe(def.definition);
			expect(ja(def.computation), `${id} computation`).not.toBe(def.computation);
			// 名前（label）は英語のまま。
			expect(ja(def.label)).toBe(def.label);
		}
	});

	it("ナビとタブの i の説明はすべて日本語になる", () => {
		for (const [id, term] of Object.entries(GLOSSARY_TERMS)) {
			expect(ja(term.definition), id).not.toBe(term.definition);
			expect(ja(term.label)).toBe(term.label);
		}
	});

	it("値を差し込む文は、英語と日本語で差し込む名前が揃い、値で埋まる", () => {
		const names = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
		for (const en of JA_KEYS) expect(names(ja(en)), en).toEqual(names(en));
		expect(jaf("Failed to load projects: {error}", { error: "boom" })).toBe(
			"Project を読み込めなかった: boom"
		);
		expect(jaf("Not in the dictionary: {x}", { x: 1 })).toBe("Not in the dictionary: 1");
	});

	it("部品を差し込む文は、部品を日本語の文の中の位置に置く", () => {
		const code = { tag: "code" };
		expect(jax("No issue ID provided. Add {code} to the URL.", { code })).toEqual([
			"Issue の ID がない。URL に ",
			code,
			" を足してください。",
		]);
	});

	it("日本語は元の英語より長くしない", () => {
		for (const en of JA_KEYS) expect(ja(en).length, en).toBeLessThanOrEqual(en.length);
	});

	// 上流が英語の文を変えると辞書に当たらなくなる。鍵が今も上流のソースにあるかを見る。
	it("辞書の鍵はどれも上流のソースに今もある", () => {
		const files = ["../islands", "../pages"].flatMap((dir) =>
			readdirSync(join(here, dir), { recursive: true, encoding: "utf8" })
				.filter((f) => /\.(tsx?|astro)$/.test(f) && !/\.test\./.test(f))
				.map((f) => join(here, dir, f))
		);
		const sources = files
			.map((f) => readFileSync(f, "utf8"))
			// 上流は長い文を "…" +\n "…" で折る。つなぎ直してから探す。
			.map((s) => s.replace(/"\s*\+\s*\n\s*"/g, ""))
			.join("\n");
		const missing = JA_KEYS.filter((en) => !sources.includes(en));
		expect(missing).toEqual([]);
	});
});
