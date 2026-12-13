import { vi } from "vitest";

// 上流の試験は英語の文を確かめている。上流の試験を書き換えずに済むよう、試験の中では ja() を素通しにする。
// 訳そのものは ja.test.ts（vi.unmock で本物を使う）で確かめる。
vi.mock("./ja", async (importOriginal) => {
	const real = await importOriginal<typeof import("./ja")>();
	return {
		...real,
		ja: (en: string | undefined) => en,
		jaf: (en: string, vars: Readonly<Record<string, string | number>>) => real.fill(en, vars),
		jax: <T>(en: string, parts: Readonly<Record<string, T>>) => real.split(en, parts),
	};
});
