// Laminar: the Epics page opens in place, Epic → PBI → Task, like the school board's PBI view
// (ideaboost-whiteboard #pbi). Every issue under the listed Epics is read once with its body, so
// opening a row never waits; a row shows its status, its children's progress and its SP (a Task
// its hours). An open PBI shows its story and the rest of its body (the demo steps), an open Task
// its body (the done criteria). What is open is kept across tabs (lib/remembered-state.ts).
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { Fragment } from "preact";
import { useCallback, useEffect, useState } from "preact/hooks";
import type { Issue } from "../islands/board-utils";
import { CATEGORY_COLORS } from "../islands/board-utils";
import { formatIssueRef } from "../lib/issue-ref";
import { hasRememberedState, useRememberedState } from "../lib/remembered-state";
import { statusDisplayName } from "../lib/status";
import { parseStory, splitLead } from "../school/issues/story";
import { issueUrl } from "../utils/issue-url";
import { renderMd } from "../utils/markdown";
import { fetchAllIssues } from "../utils/paginate";

export type TreeItem = Issue & { body?: string | null };

const isDone = (i: Issue) => i.status_category === "done";
const isDropped = (i: Issue) => i.status_category === "cancelled";

function numberField(i: Issue, key: string): number | null {
	const v = (i.customFields ?? []).find((f) => f.key === key)?.value;
	const n = v == null || v === "" ? Number.NaN : Number(v);
	return Number.isFinite(n) ? n : null;
}
export const storyPoints = (i: Issue) => numberField(i, "story_points");
export const estimateHours = (i: Issue) => numberField(i, "estimate_hours");

/** Children by parent id, in number order. Epics never sit under another row. */
export function childrenIndex(items: readonly TreeItem[]): Map<string, TreeItem[]> {
	const out = new Map<string, TreeItem[]>();
	for (const i of items) {
		if (!i.parent_id || i.type_key === "epic") continue;
		out.set(i.parent_id, [...(out.get(i.parent_id) ?? []), i]);
	}
	for (const list of out.values()) list.sort((a, b) => a.number - b.number);
	return out;
}

/** Done / all of the children (dropped ones not counted), and the SP of each side. */
export function progressOf(children: readonly Issue[]) {
	const counted = children.filter((c) => !isDropped(c));
	const sp = (list: Issue[]) => list.reduce((a, c) => a + (storyPoints(c) ?? 0), 0);
	const done = counted.filter(isDone);
	return { done: done.length, total: counted.length, doneSp: sp(done), totalSp: sp(counted) };
}

/** Every non-epic issue in the page's scope, kept for the next visit like the epics are. */
export function useEpicChildren(opts: {
	scope: string | null;
	ready: boolean;
	epicTypeId: string | null;
	projectId: string | null;
	isGlobal: boolean;
	workspaceSlug: string | undefined;
}) {
	const { scope, ready, epicTypeId, projectId, isGlobal, workspaceSlug } = opts;
	const key = scope ? `epics:children:${scope}` : null;
	const [items, setItems] = useRememberedState<TreeItem[]>(key, []);
	const [loaded, setLoaded] = useState(() => hasRememberedState(key));
	useEffect(() => {
		if (!ready || !epicTypeId || (!isGlobal && !projectId)) return;
		let live = true;
		const qs = new URLSearchParams({ excludeTypeIds: epicTypeId, includeBody: "1" });
		if (!isGlobal && projectId) qs.set("project", projectId);
		fetchAllIssues<TreeItem>(qs, workspaceSlug)
			.then((list) => {
				if (!live) return;
				setItems(list.filter((i) => i.type_key !== "epic"));
				setLoaded(true);
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	}, [ready, epicTypeId, projectId, isGlobal, workspaceSlug]);
	return { items, loaded };
}

/** The open rows (by issue id), kept across tabs. */
export function useOpenRows(scope: string | null) {
	const [open, setOpen] = useRememberedState<string[]>(scope ? `epics:open:${scope}` : null, []);
	const toggle = useCallback(
		(id: string) =>
			setOpen((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
		[setOpen]
	);
	return { open: new Set(open), toggle, setAll: setOpen };
}

const BAR = "inline-block w-16 h-1.5 rounded-full bg-border overflow-hidden align-middle";

/** The children's progress: a bar and done/all. */
export function Progress({ done, total }: { done: number; total: number }) {
	if (total === 0) return <span class="font-mono text-xs text-text-muted">—</span>;
	return (
		<span class="inline-flex items-center gap-2 text-xs text-text-muted tabular-nums">
			<span class={BAR} aria-hidden="true">
				<span
					class="block h-full rounded-full"
					style={{ width: `${(done / total) * 100}%`, background: CATEGORY_COLORS.done }}
				/>
			</span>
			{done}/{total}
		</span>
	);
}

/** The status as a dot: hollow (not started), half (going), full (done), faint (dropped). */
export function StatusDot({ issue, share }: { issue: Issue; share?: number }) {
	const cat = issue.status_category ?? "";
	const color = CATEGORY_COLORS[cat] ?? "var(--text-muted)";
	const going = cat === "in_progress" || cat === "in_review";
	const fill = cat === "done" ? 1 : going ? Math.max(0.5, Math.min(share ?? 0.5, 0.9)) : 0;
	return (
		<span
			aria-hidden="true"
			class="inline-block h-3 w-3 shrink-0 rounded-full"
			style={{
				border: `1.5px solid ${color}`,
				opacity: cat === "cancelled" ? 0.5 : 1,
				background:
					fill === 0
						? "transparent"
						: `conic-gradient(${color} ${fill * 360}deg, transparent 0deg)`,
			}}
		/>
	);
}

/** The title cell: the toggle (when there is anything to open), the dot, the title and a link. */
export function TitleCell({
	issue,
	depth,
	canOpen,
	isOpen,
	onToggle,
	share,
}: {
	issue: Issue;
	depth: number;
	canOpen: boolean;
	isOpen: boolean;
	onToggle: () => void;
	share?: number;
}) {
	const crossed = isDropped(issue) || (depth > 1 && isDone(issue));
	const label = (
		<>
			<ChevronRightIcon
				aria-hidden="true"
				className={`h-3.5 w-3.5 shrink-0 text-text-muted transition-transform ${
					isOpen ? "rotate-90" : ""
				} ${canOpen ? "" : "invisible"}`}
			/>
			<StatusDot issue={issue} share={share} />
			<span
				class={`${depth === 0 ? "font-medium" : ""} ${
					crossed ? "line-through text-text-muted" : "text-text-base"
				}`}
			>
				{issue.title}
			</span>
		</>
	);
	return (
		<span class="flex items-center gap-2" style={{ paddingLeft: `${depth * 1.5}rem` }}>
			{canOpen ? (
				<button
					type="button"
					aria-expanded={isOpen}
					class="flex items-center gap-2 text-left bg-transparent border-0 p-0 cursor-pointer"
					onClick={(e) => {
						e.stopPropagation();
						onToggle();
					}}
				>
					{label}
				</button>
			) : (
				<span class="flex items-center gap-2">{label}</span>
			)}
			<a
				href={issueUrl(issue.project_key, issue.number, issue.title, issue.id)}
				class="ml-auto shrink-0 font-mono text-xs text-text-muted no-underline hover:underline"
				onClick={(e) => e.stopPropagation()}
			>
				{formatIssueRef(issue.project_key, issue.number)}
			</a>
		</span>
	);
}

/** What an open row shows above its children: the story, then the rest of the body. */
export function BodyPart({ body }: { body: string | null | undefined }) {
	const story = parseStory(body);
	const rest = story ? splitLead(body).rest : String(body ?? "").trim();
	if (!story && !rest) return null;
	return (
		<div class="max-w-3xl">
			{story &&
				(story.kind === "short" ? (
					<p class="m-0 font-semibold text-text-base">{story.text}</p>
				) : (
					<p class="m-0 leading-snug">
						<span class="text-text-muted">{story.who}</span>
						<span class="font-semibold text-text-base">{story.what}</span>
						<span class="text-text-muted">{story.why}</span>
					</p>
				))}
			{rest && (
				<div
					class={`${BODY_PROSE} ${story ? "mt-2" : ""}`}
					dangerouslySetInnerHTML={{ __html: renderMd(rest) }}
				/>
			)}
		</div>
	);
}

const ROW = "group cursor-pointer";
// The body's headings (デモ手順・完了条件) as small labels, not page headings.
const BODY_PROSE =
	"prose prose-sm max-w-none break-words prose-headings:text-xs prose-headings:font-semibold " +
	"prose-headings:text-text-muted prose-headings:mt-3 prose-headings:mb-1 prose-ul:my-1 prose-p:my-1 prose-li:my-0 [&>:first-child]:mt-0 [&>:last-child]:mb-0";
const CELL =
	"px-3 py-[0.625rem] border-b border-border align-middle group-hover:bg-surface [tr:last-child_&]:border-b-0";

/** The rows under an open row, and theirs when open, as table rows. */
export function ChildRows({
	parentId,
	depth,
	index,
	open,
	toggle,
	cols,
	projectCol,
}: {
	parentId: string;
	depth: number;
	index: Map<string, TreeItem[]>;
	open: Set<string>;
	toggle: (id: string) => void;
	cols: number;
	projectCol: boolean;
}) {
	return (
		<>
			{(index.get(parentId) ?? []).map((c) => {
				const kids = index.get(c.id) ?? [];
				const body = String(c.body ?? "").trim();
				const canOpen = kids.length > 0 || body !== "";
				const isOpen = canOpen && open.has(c.id);
				const p = progressOf(kids);
				const sp = storyPoints(c);
				const h = estimateHours(c);
				const statusColor = CATEGORY_COLORS[c.status_category ?? ""] ?? "var(--text-muted)";
				return (
					<Fragment key={c.id}>
						<tr class={ROW} onClick={() => canOpen && toggle(c.id)}>
							<td class={CELL}>
								<TitleCell
									issue={c}
									depth={depth}
									canOpen={canOpen}
									isOpen={isOpen}
									onToggle={() => toggle(c.id)}
									share={p.total ? p.done / p.total : undefined}
								/>
							</td>
							{projectCol && <td class={CELL} />}
							<td class={CELL}>
								<span class="text-[0.8rem]" style={{ color: statusColor }}>
									{statusDisplayName(c.status_name, c.status_key)}
								</span>
							</td>
							<td class={CELL} />
							<td class={CELL}>{kids.length > 0 && <Progress done={p.done} total={p.total} />}</td>
							<td class={`${CELL} text-xs text-text-muted tabular-nums whitespace-nowrap`}>
								{sp != null ? `${sp} SP` : h != null ? `${h}h` : ""}
							</td>
						</tr>
						{isOpen && body && (
							<tr>
								<td colSpan={cols} class={`${CELL} pb-4`}>
									<div style={{ paddingLeft: `${depth * 1.5 + 2.75}rem` }}>
										<BodyPart body={body} />
									</div>
								</td>
							</tr>
						)}
						{isOpen && (
							<ChildRows
								parentId={c.id}
								depth={depth + 1}
								index={index}
								open={open}
								toggle={toggle}
								cols={cols}
								projectCol={projectCol}
							/>
						)}
					</Fragment>
				);
			})}
		</>
	);
}

/** Every row id that can open: the epics and everything under them. */
export function allOpenable(epicIds: readonly string[], index: Map<string, TreeItem[]>): string[] {
	const out = [...epicIds];
	const walk = (id: string) => {
		for (const c of index.get(id) ?? []) {
			if ((index.get(c.id)?.length ?? 0) > 0 || String(c.body ?? "").trim()) out.push(c.id);
			walk(c.id);
		}
	};
	for (const id of epicIds) walk(id);
	return out;
}
