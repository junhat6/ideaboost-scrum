// The school's addresses follow the SCRUM project's access (./access.ts): a member the project was
// never granted to gets 404 everywhere, a viewer grant reads but cannot write (403), a member grant
// reads and writes, and owner — whose key the board bot uses — passes as before. Made-up people only.
import { SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
	authHeaders,
	seedGroupGrant,
	seedMember,
	seedProject,
	seedToken,
	seedUser,
	seedWorkspace,
} from "../test/helpers";

let slug: string;
let wsId: string;
let owner: string;
let member: string;
let viewer: string;
let outsider: string;
let n = 0;
const rid = () => `access-request-${Date.now()}-${++n}`;

async function person(role: string, grant: "member" | "viewer" | null, projectId: string) {
	const u = await seedUser(`${role}-${crypto.randomUUID().slice(0, 8)}@example.com`);
	await seedMember(wsId, u.id, role);
	if (grant) await seedGroupGrant(wsId, u.id, projectId, grant);
	return seedToken(wsId, u.id);
}

const call = (token: string, path: string, init: RequestInit = {}) =>
	SELF.fetch(`http://localhost${path}`, {
		...init,
		headers: { ...authHeaders(token, slug), ...(init.headers ?? {}) },
	});
const writeScrum = (token: string, path = "/api/school/scrum") =>
	call(token, path, {
		method: "POST",
		body: JSON.stringify({
			requestId: rid(),
			ops: [{ op: "sprint", number: 1, start: "2026-12-01", review: "2026-12-08" }],
		}),
	});
const putNote = (token: string) =>
	call(token, "/api/school/daily/notes/2026-12-01/general", {
		method: "PUT",
		body: JSON.stringify({ rev: 0, body: "作り物のメモ" }),
	});
const postReview = (token: string) =>
	call(token, "/api/school/review/notes", {
		method: "POST",
		body: JSON.stringify({ ops: [{ op: "note", sprint: 1, field: "good", text: "作り物" }] }),
	});

beforeEach(async () => {
	({ id: wsId, slug } = await seedWorkspace());
	const scrum = (await seedProject(wsId, "SCRUM")).id;
	const other = (await seedProject(wsId, "OTH")).id;
	owner = await person("owner", null, scrum);
	member = await person("member", "member", scrum);
	viewer = await person("member", "viewer", scrum);
	// A member of the workspace who can see another project, never SCRUM.
	outsider = await person("member", "member", other);
});

describe("school access: the SCRUM project's grants", () => {
	it("hides every school read from a member without SCRUM (404)", async () => {
		expect((await call(outsider, "/api/school/scrum")).status).toBe(404);
		expect((await call(outsider, "/api/school/scrum/flow")).status).toBe(404);
		expect((await call(outsider, "/api/school/daily")).status).toBe(404);
		expect((await call(outsider, "/api/school/review/notes?sprint=1")).status).toBe(404);
	});

	it("refuses every school write from a member without SCRUM (404)", async () => {
		expect((await writeScrum(outsider)).status).toBe(404);
		expect((await putNote(outsider)).status).toBe(404);
		expect((await postReview(outsider)).status).toBe(404);
	});

	it("lets a viewer grant read but not write (403)", async () => {
		expect((await call(viewer, "/api/school/scrum")).status).toBe(200);
		expect((await call(viewer, "/api/school/daily")).status).toBe(200);
		expect((await writeScrum(viewer)).status).toBe(403);
		expect((await putNote(viewer)).status).toBe(403);
		expect((await postReview(viewer)).status).toBe(403);
	});

	it("lets a member grant read and write", async () => {
		expect((await call(member, "/api/school/scrum")).status).toBe(200);
		expect((await writeScrum(member)).status).toBe(200);
		expect((await putNote(member)).status).toBe(200);
		expect((await postReview(member)).status).toBe(200);
	});

	it("lets the owner (the bot's key) through as before, on both addresses", async () => {
		expect((await call(owner, "/api/school/scrum")).status).toBe(200);
		expect((await writeScrum(owner, "/bot/scrum")).status).toBe(200);
		expect((await call(owner, "/api/school/daily")).status).toBe(200);
		expect((await call(owner, "/api/school/review/notes?sprint=1")).status).toBe(200);
	});
});
