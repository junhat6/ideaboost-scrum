import { forgetRememberedState } from "../lib/remembered-state";

function buildHeaders(
	workspaceSlug: string | undefined,
	extra: Record<string, string> = {}
): Record<string, string> {
	const h: Record<string, string> = { ...extra };
	if (workspaceSlug) h["X-Workspace-Slug"] = workspaceSlug;
	return h;
}

/**
 * Thrown when `apiFetch`'s underlying `fetch` call rejects (network failure/offline), as opposed
 * to a completed HTTP error response.
 */
export class ApiOfflineError extends Error {
	constructor(path: string, method: string) {
		super(`API ${method} ${path} failed: network unavailable`);
		this.name = "ApiOfflineError";
	}
}

/** Thrown when the Cloudflare Access session is gone and reloading has already failed to restore it. */
export class SessionExpiredError extends Error {
	constructor() {
		super("Your session has expired. Use Log in to start a new one.");
		this.name = "SessionExpiredError";
	}
}

// PROJ-602: several callers (WikiPage's 409/404 handling, ShareView's 404 handling) pattern-match
// on `message`'s `failed: ${status}` suffix, so it can't be widened to carry the server's detail
// text without breaking them. Carry the parsed detail separately instead — `message` keeps its
// original shape, `detail` is for callers (like IssueDetail's type-change error) that want to
// show the actual reason.
export class ApiError extends Error {
	readonly status: number;
	readonly detail: string;
	constructor(path: string, method: string, status: number, detail: string) {
		super(`API ${method} ${path} failed: ${status}`);
		this.name = "ApiError";
		this.status = status;
		this.detail = detail;
	}
}

// Set once a 401 triggers window.location.reload(). The reload doesn't tear down the
// page instantly, so other in-flight calls can still land (or get aborted by the
// navigation) in the meantime — once we're reloading, suppress their errors too rather
// than flashing an unrelated "failed to load"/offline error right before the page goes away.
let reauthReloadInFlight = false;

// PROJ-430: the reload above only restores a session if the navigation actually
// reaches Cloudflare Access. When it doesn't, the reloaded page 401s immediately and
// reloads again — an unattended tab did this all night, thousands of times. Persist the
// attempt across the navigation (module state doesn't survive it) so the second 401
// surfaces to the user instead of starting another lap.
const REAUTH_MARKER_KEY = "projektor:reauth-attempted-at";
const REAUTH_MARKER_TTL_MS = 60_000;

// Read once per page load rather than on every response: the marker only changes
// when we set or clear it below.
let reauthAttemptedAt: number | null = readReauthMarker();

function readReauthMarker(): number | null {
	try {
		const raw = sessionStorage.getItem(REAUTH_MARKER_KEY);
		const at = raw === null ? Number.NaN : Number(raw);
		return Number.isFinite(at) && Date.now() - at < REAUTH_MARKER_TTL_MS ? at : null;
	} catch {
		// Storage blocked (private mode, cookies-off). Degrade to the pre-PROJ-430
		// behaviour — reload every time — rather than refusing to re-authenticate.
		return null;
	}
}

function markReauthAttempt(): void {
	reauthAttemptedAt = Date.now();
	try {
		sessionStorage.setItem(REAUTH_MARKER_KEY, String(reauthAttemptedAt));
	} catch {}
}

function clearReauthMarker(): void {
	reauthAttemptedAt = null;
	try {
		sessionStorage.removeItem(REAUTH_MARKER_KEY);
	} catch {}
}

// PROJ-443: dedupe concurrent identical GETs so e.g. several islands mounting at once
// don't each fire the same request. Not a cache — no TTL, no stored responses; an entry
// only exists while its request is in flight, and every joiner shares the outcome
// (success or failure) of that one request. Note joiners receive the SAME parsed JSON
// object — treat responses as immutable (no current caller mutates them in place).
const inFlightGets = new Map<string, Promise<unknown>>();

// Laminar: who you are and your workspace (role, members) were re-asked on every tab
// move — each island that needs them mounts again. Keep a successful answer for a short
// while instead: /auth/me for 5 minutes (it does not change within a session), the
// workspace for 30 seconds (it carries the member list, which others can change). Any
// successful write drops them along with everything else.
const STABLE_GETS: ReadonlyArray<readonly [RegExp, number]> = [
	[/^\/auth\/me$/, 5 * 60_000],
	[/^\/api\/workspaces\/[^/?]+$/, 30_000],
];
const stableGets = new Map<string, { at: number; data: unknown }>();

function stableTtl(path: string): number {
	return STABLE_GETS.find(([re]) => re.test(path))?.[1] ?? 0;
}

// Laminar: POSTs that only ask for something back and store nothing — the daily's AI
// draft (the teacher saves the result with a separate write). Opening Daily fires one,
// and it must not count as a write that drops every remembered tab.
const NON_WRITING_POSTS: ReadonlyArray<RegExp> = [/^\/api\/school\/daily\/ai$/];

function writesData(path: string, method: string): boolean {
	if (method === "GET") return false;
	return !(method === "POST" && NON_WRITING_POSTS.some((re) => re.test(path)));
}

function forgetAfterWrite(): void {
	stableGets.clear();
	forgetRememberedState();
}

/** Test-only: reset module state between tests (see the module-level state above). */
export function __resetApiFetchStateForTests(): void {
	reauthReloadInFlight = false;
	reauthAttemptedAt = readReauthMarker();
	inFlightGets.clear();
	forgetAfterWrite();
}

type ApiFetchOpts = {
	workspaceSlug?: string;
	method?: string;
	body?: unknown;
	headers?: Record<string, string>;
	on401?: "reload" | "throw";
	retryDeleteOnNetworkError?: boolean;
	/** Laminar: let the request finish after the page is left (the daily sends what is unsaved). */
	keepalive?: boolean;
};

export async function apiFetch<T = unknown>(path: string, opts: ApiFetchOpts = {}): Promise<T> {
	const method = opts.method ?? "GET";
	const dedupeKey = dedupeKeyFor(path, method, opts);
	if (dedupeKey === null) {
		const result = apiFetchUncached<T>(path, opts, method);
		// Laminar: after any successful write, no screen may draw from before it — drop
		// what islands remembered from earlier tabs (lib/remembered-state.ts). This runs
		// before the caller's own continuation, so the caller's follow-up state is kept.
		if (writesData(path, method)) result.then(forgetAfterWrite, () => {});
		return result;
	}

	const ttl = stableTtl(path);
	const stable = ttl ? stableGets.get(dedupeKey) : undefined;
	if (stable && Date.now() - stable.at < ttl) return Promise.resolve(stable.data as T);

	let promise = inFlightGets.get(dedupeKey);
	if (!promise) {
		const created: Promise<unknown> = apiFetchUncached<T>(path, opts, method, true);
		promise = created;
		inFlightGets.set(dedupeKey, created);
		created.then(
			(data) => {
				clearInFlightEntry(dedupeKey, created);
				if (ttl) stableGets.set(dedupeKey, { at: Date.now(), data });
			},
			() => clearInFlightEntry(dedupeKey, created)
		);
	}
	return (promise as Promise<T>).catch((e) =>
		e instanceof SharedUnauthorized
			? handleUnauthorized<T>(path, method, opts.on401)
			: Promise.reject(e)
	);
}

class SharedUnauthorized extends Error {}

function dedupeKeyFor(path: string, method: string, opts: ApiFetchOpts): string | null {
	const dedupeable =
		method === "GET" &&
		opts.body === undefined &&
		opts.headers === undefined &&
		(path.startsWith("/api/") || path.startsWith("/auth/"));
	return dedupeable ? `${path}\x00${opts.workspaceSlug ?? ""}` : null;
}

function clearInFlightEntry(dedupeKey: string, promise: Promise<unknown>): void {
	if (inFlightGets.get(dedupeKey) === promise) inFlightGets.delete(dedupeKey);
}

function buildRequestInit(method: string, opts: ApiFetchOpts, isFormData: boolean): RequestInit {
	return {
		method,
		credentials: "include",
		...(opts.keepalive ? { keepalive: true } : {}),
		headers: {
			...buildHeaders(opts.workspaceSlug, opts.headers),
			...(opts.body && !isFormData ? { "Content-Type": "application/json" } : {}),
		},
		...(opts.body
			? { body: isFormData ? (opts.body as FormData) : JSON.stringify(opts.body) }
			: {}),
	};
}

// A 401 here means the Cloudflare Access session expired mid-use (the app itself
// never prompts re-login). Reload so Access can challenge and bounce the user back.
function handleUnauthorized<T>(
	path: string,
	method: string,
	on401: "reload" | "throw" | undefined
): Promise<T> {
	if (on401 === "throw") {
		throw new Error(`API ${method} ${path} failed: 401`);
	}
	// A reload this page load has already been triggered by an earlier 401 — this
	// is the same expiry, not a second failed attempt. Without this, whichever
	// request happens to 401 second surfaces "your session has expired" on screen
	// for the instant before the reload navigates away. Which request that is comes
	// down to effect ordering, so it moves whenever the page's fetches are
	// rearranged (it moved onto the issue page in PROJ-438).
	if (reauthReloadInFlight) return new Promise<T>(() => {});
	if (reauthAttemptedAt !== null) throw new SessionExpiredError();
	markReauthAttempt();
	reauthReloadInFlight = true;
	window.location.reload();
	return new Promise<T>(() => {});
}

// PROJ-602: a service-layer rejection (ValidationError) reaches here as `{ error: {
// formErrors: string[], fieldErrors: {...} } }` — see http/error-adapter.ts. Without this,
// every caller's catch block only ever saw the generic "failed: 400", never the actual
// reason (e.g. "Cannot change type: this epic still has child issues"), even though
// several call sites already show `String(e)` to the user assuming it would be useful.
async function describeApiError(res: Response): Promise<string> {
	try {
		const body = (await res.json()) as { error?: { formErrors?: string[] } | string };
		if (typeof body?.error === "string") return body.error;
		const formError = body?.error?.formErrors?.[0];
		if (formError) return formError;
	} catch {
		// Not JSON, or no body — fall through to the status code.
	}
	return String(res.status);
}

// A fetch that rejects got no response at all — the request may have reached
// the Worker or died on the way, so only an idempotent method may be retried.
// Browser verification of the v11 delete button saw the first DELETE of two
// different issues fail this way and the manual retry succeed, both times after
// the tab had sat blocked on the native confirm dialog for ~2 minutes; the
// in-app confirm (DeleteIssueButton) removes that stall, and this one retry
// covers the remaining transient class instead of making the user retry by hand.
// POST/PATCH/PUT are never retried: a lost response there must not re-run a
// non-idempotent mutation.
async function fetchWithTransientRetry(
	path: string,
	method: string,
	opts: ApiFetchOpts,
	isFormData: boolean
): Promise<Response> {
	try {
		return await fetch(path, buildRequestInit(method, opts, isFormData));
	} catch (e) {
		if (method !== "DELETE") throw e;
		await new Promise((resolve) => setTimeout(resolve, 200));
		return fetch(path, buildRequestInit(method, opts, isFormData));
	}
}

async function apiFetchUncached<T>(
	path: string,
	opts: ApiFetchOpts,
	method: string,
	shared = false
): Promise<T> {
	const isFormData = opts.body instanceof FormData;
	let res: Response;
	try {
		// Only DELETE goes through the retry wrapper: the extra await in it
		// adds a microtask tick to the resolution chain, and on the shared
		// GET path that tick delayed the in-flight-GET dedupe entry's
		// clearing past a remount's fetch — the remount joined the
		// still-pending fetch instead of issuing its own (IssueList date
		// filter test, PROJ-212). Every other method keeps the exact
		// original fetch call so shared timing is untouched.
		res =
			method === "DELETE" && opts.retryDeleteOnNetworkError
				? await fetchWithTransientRetry(path, method, opts, isFormData)
				: await fetch(path, buildRequestInit(method, opts, isFormData));
	} catch {
		if (reauthReloadInFlight) return new Promise<T>(() => {});
		throw new ApiOfflineError(path, method);
	}
	if (!res.ok) {
		if (res.status === 401) {
			if (shared) throw new SharedUnauthorized();
			return handleUnauthorized<T>(path, method, opts.on401);
		}
		if (reauthReloadInFlight) return new Promise<T>(() => {});
		throw new ApiError(path, method, res.status, await describeApiError(res));
	}
	// A working request proves the session is good again — re-arm the guard so a
	// later expiry gets its own reload attempt.
	if (reauthAttemptedAt !== null) clearReauthMarker();
	// PROJ-876: 204/205 and empty bodies have nothing to parse — res.json() would throw
	// and make a successful DELETE look like a failure to the caller.
	if (res.status === 204 || res.status === 205) return undefined as T;
	if (res.headers?.get?.("content-length") === "0") return undefined as T;
	return res.json() as Promise<T>;
}

/** Response of `POST /api/wiki/trash/:id/undelete` (wikiService.undeleteWikiPage). */
export interface UndeletedWikiPage {
	ok: true;
	id: string;
	slug: string;
	url: string;
	/** The page plus every descendant trashed in the same cascade batch. */
	restoredCount: number;
}

/**
 * PROJ-807: restore a trashed wiki page. Undelete is by id (a trashed page's slug can
 * already be reused by a live page) and restores the whole `trash_batch_id` batch, so a
 * page deleted with `?cascade=true` comes back with its children.
 */
export function undeleteWikiPage(
	pageId: string,
	workspaceSlug?: string
): Promise<UndeletedWikiPage> {
	return apiFetch<UndeletedWikiPage>(`/api/wiki/trash/${encodeURIComponent(pageId)}/undelete`, {
		method: "POST",
		workspaceSlug,
	});
}
