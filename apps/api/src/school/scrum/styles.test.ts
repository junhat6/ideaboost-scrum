// The style op (how an item reads in Laminar): kept apart from the issue, read back by
// GET /bot/scrum/styles, replaced by ref, removed by unstyle, and checked like any other op.
import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { seedDefaultCustomFields } from "../../services/custom-fields";
import { seedDefaultTaskStatuses } from "../../services/task-statuses";
import { seedDefaultTaskTypes } from "../../services/task-types";
import { authHeaders, seedFixture } from "../../test/helpers";
import { seedSchoolDefaults } from "../seed";

// biome-ignore lint/suspicious/noExplicitAny: response bodies are checked field by field
type Json = any;
let headers: Record<string, string>;
let n = 0;
const rid = () => `style-request-${Date.now()}-${++n}`;

beforeEach(async () => {
	const f = await seedFixture({ role: "admin" });
	await seedDefaultTaskTypes(env.DB, f.workspace.id);
	await seedDefaultTaskStatuses(env.DB, f.workspace.id);
	await seedDefaultCustomFields(env.DB, f.workspace.id);
	await seedSchoolDefaults(env.DB, f.workspace.id);
	headers = authHeaders(f.token, f.workspace.slug);
});

async function write(ops: unknown[]) {
	const res = await SELF.fetch("http://localhost/bot/scrum", {
		method: "POST",
		headers,
		body: JSON.stringify({ requestId: rid(), ops }),
	});
	return { status: res.status, body: (await res.json()) as Record<string, Json> };
}
async function styles() {
	const res = await SELF.fetch("http://localhost/bot/scrum/styles", { headers });
	expect(res.status).toBe(200);
	return ((await res.json()) as { styles: Json[] }).styles;
}

const story = {
	op: "style",
	ref: "github:1",
	source: "abc",
	title: "架空の取り組み",
	body: "架空の利用者として、架空の操作をしたい。なぜなら、架空の理由だからだ。",
	genre: "アプリ",
};

describe("style op", () => {
	it("keeps a style for a ref that is not an item yet, and reads it back", async () => {
		const r = await write([story]);
		expect(r.status).toBe(200);
		expect(r.body.results).toEqual([
			{ op: "style", ref: "github:1", created: false, changed: ["style"] },
		]);
		const s = await styles();
		expect(s).toHaveLength(1);
		expect(s[0]).toMatchObject({
			ref: "github:1",
			source: "abc",
			title: "架空の取り組み",
			genre: "アプリ",
		});
		expect(typeof s[0].updatedAt).toBe("number");
	});

	it("replaces by ref, and unstyle removes it", async () => {
		await write([story, { op: "style", ref: "t1", source: "x", title: "架空を直す", body: "" }]);
		await write([{ ...story, source: "def", title: "別の名前", genre: null }]);
		const s = await styles();
		expect(s.map((x: Json) => [x.ref, x.source, x.title, x.genre])).toEqual([
			["github:1", "def", "別の名前", null],
			["t1", "x", "架空を直す", null],
		]);
		await write([{ op: "unstyle", ref: "t1" }]);
		expect((await styles()).map((x: Json) => x.ref)).toEqual(["github:1"]);
	});

	it("refuses a style without a title, and writes nothing from that request", async () => {
		const r = await write([story, { ...story, ref: "github:2", title: "" }]);
		expect(r.status).toBe(400);
		expect(await styles()).toEqual([]);
	});

	it("does not change the issue itself", async () => {
		await write([
			{ op: "sprint", number: 1, title: "Sprint 1", start: "2026-12-01", review: "2026-12-07" },
			{ op: "pbi", ref: "github:1", sprint: 1, title: "元の題", status: "着手可能" },
			story,
		]);
		const res = await SELF.fetch("http://localhost/bot/scrum", { headers });
		const snap = (await res.json()) as Json;
		expect(snap.pbis.find((p: Json) => p.ref === "github:1").title).toBe("元の題");
	});
});
