// Who may use the school's addresses (fork-only). The school record — the scrum record, the daily, the
// review notes — belongs to the workspace's SCRUM project, so the addresses follow that project's access
// (services/access.ts): read needs the project to be visible, write needs a role that may write it.
// Owner/admin pass as everywhere (the board bot's key is the owner's). With no SCRUM project yet there is
// nothing to guard and the workspace check alone stays.
//
// Only the addresses people and agents call go through here. The keyed doors stay as they were: the
// classroom mic (/api/daily/*, its own service token), the sheet relay (passphrase) and the crons.
import type { HonoEnv } from "@projektor/types";
import type { Context, Next } from "hono";
import { serviceErrToResponse } from "../http/error-adapter";
import { type AccessMode, assertProjectAccess } from "../services/access";
import { ctxFromHono, type ServiceCtx } from "../services/types";

/** The SCRUM project's key (the same as scrum/service.ts's SCHOOL_PROJECT). */
const SCHOOL_PROJECT_KEY = "SCRUM";

/** Throw (404 unseen, 403 read-only) unless the caller may `mode` the school's project. */
export async function assertSchoolAccess(ctx: ServiceCtx, mode: AccessMode): Promise<void> {
	const row = await ctx.db
		.prepare("SELECT id FROM projects WHERE workspace_id = ? AND key = ?")
		.bind(ctx.workspaceId, SCHOOL_PROJECT_KEY)
		.first<{ id: string }>();
	if (!row) return;
	await assertProjectAccess(ctx, row.id, mode, { projectLoadedFromWorkspaceRow: true });
}

/** Hono middleware for a school router: GET/HEAD read, anything else writes. After auth and workspace. */
export async function schoolAccessMiddleware(c: Context<HonoEnv>, next: Next) {
	const mode: AccessMode = c.req.method === "GET" || c.req.method === "HEAD" ? "read" : "edit";
	try {
		await assertSchoolAccess(ctxFromHono(c), mode);
	} catch (err) {
		return serviceErrToResponse(c, err);
	}
	await next();
}
