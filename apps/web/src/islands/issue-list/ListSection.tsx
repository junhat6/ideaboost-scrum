import { Fragment } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { ja } from "../../laminar/ja";
import { formatIssueRef } from "../../lib/issue-ref";
import { issueTree, type TreeRow } from "../../school/issues/tree";
import { issueUrl } from "../../utils/issue-url";
import { projectColorForIssue, projectRefStyle } from "../../utils/project-color";
import { useMediaQuery } from "../../utils/use-media-query";
import type { Issue, SortKey, TaskStatus } from "../board-utils";
import { assigneeLabel, assigneeNames, issueAssignees } from "../board-utils";
import {
	getStoryPoints,
	PrioritySelect,
	SortableHeader,
	StatusSelect,
	spBadge,
	statusBadge,
} from "./issue-render-helpers";
import type { ProjectMeta } from "./types";

interface ListSectionProps {
	issues: Issue[];
	statuses: TaskStatus[];
	/** Projects for the ref tint — a row's ref takes its project's colour. */
	projects: ProjectMeta[];
	updatingId: string | null;
	updatingPriorityId: string | null;
	changeStatus: (issueId: string, statusId: string) => void;
	changePriority: (issueId: string, priority: string) => void;
	sortBy: SortKey;
	sortDir: "asc" | "desc";
	onSort: (key: SortKey) => void;
	nextCursor: string | number | null;
	loadingMore: boolean;
	loadMore: () => void;
	/** Laminar fork: the school project's Epics. Given, the list shows Epic → PBI → Task. */
	epics?: Issue[];
}

interface RowsProps {
	issues: Issue[];
	statuses: TaskStatus[];
	/** Projects for the ref tint — a row's ref takes its project's colour. */
	projects: ProjectMeta[];
	updatingId: string | null;
	updatingPriorityId: string | null;
	changeStatus: (issueId: string, statusId: string) => void;
	changePriority: (issueId: string, priority: string) => void;
	/** Laminar fork: the rows as a tree (school project). */
	tree?: TreeRow<Issue>[];
}

/** Laminar fork: the Epic heading of a tree, or a blank one before the rows with no Epic. */
function treeHeading(row: TreeRow<Issue> | undefined) {
	if (!row?.epic && !row?.noEpic) return null;
	const epic = row.epic;
	return epic ? (
		<a
			href={issueUrl(epic.project_key ?? null, epic.number, epic.title, epic.id)}
			class="text-[0.8rem] font-semibold tracking-wide text-epic-text no-underline hover:underline"
		>
			{epic.title}
		</a>
	) : (
		<span class="text-[0.8rem] text-text-muted">—</span>
	);
}

/** Laminar fork: a PBI's title is set heavier, a Task's indented and lighter. */
function treeTitleClass(row: TreeRow<Issue> | undefined, base: string) {
	if (!row) return base;
	return row.depth === 0
		? `${base} font-semibold`
		: `${base} text-[0.85rem] text-text-muted hover:text-text-base`;
}

function DesktopTable({
	issues,
	statuses,
	projects,
	updatingId,
	updatingPriorityId,
	changeStatus,
	changePriority,
	sortBy,
	sortDir,
	onSort,
	tree,
}: RowsProps & { sortBy: SortKey; sortDir: "asc" | "desc"; onSort: (key: SortKey) => void }) {
	const rows =
		tree ?? issues.map((issue) => ({ issue }) as Partial<TreeRow<Issue>> & { issue: Issue });
	return (
		<div class="overflow-x-auto max-sm:hidden">
			<table class="w-full border-collapse text-[0.9rem]">
				<thead>
					<tr class="bg-surface">
						<SortableHeader
							label="#"
							sortKey="number"
							sortBy={sortBy}
							sortDir={sortDir}
							onSort={onSort}
						/>
						<SortableHeader
							label="Title"
							sortKey="title"
							sortBy={sortBy}
							sortDir={sortDir}
							onSort={onSort}
							extraClass="w-full"
						/>
						<SortableHeader
							label="Priority"
							sortKey="priority"
							sortBy={sortBy}
							sortDir={sortDir}
							onSort={onSort}
						/>
						<SortableHeader
							label="Assignee"
							sortKey="assignee"
							sortBy={sortBy}
							sortDir={sortDir}
							onSort={onSort}
						/>
						<SortableHeader
							label="Status"
							sortKey="status"
							sortBy={sortBy}
							sortDir={sortDir}
							onSort={onSort}
						/>
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => {
						const issue = row.issue;
						const node = tree ? (row as TreeRow<Issue>) : undefined;
						const heading = treeHeading(node);
						const pts = getStoryPoints(issue);
						// Multiple assignees (Dec 2026): first name + overflow, with the
						// full set in the tooltip.
						const assignees = issueAssignees(issue);
						return (
							<Fragment key={issue.id}>
								{heading && (
									<tr>
										<td colSpan={5} class="px-3 pt-5 pb-1.5 border-b border-border">
											{heading}
										</td>
									</tr>
								)}
								<tr class="border-b border-border">
									<td class="px-3 py-2 align-middle whitespace-nowrap">
										<a
											href={issueUrl(issue.project_key, issue.number, issue.title, issue.id)}
											class="text-text-muted font-mono text-[0.8rem] no-underline hover:underline focus:underline"
											style={projectRefStyle(
												projectColorForIssue(projects, issue.project_id ?? null)
											)}
										>
											{formatIssueRef(issue.project_key, issue.number)}
										</a>
									</td>
									<td
										class={`px-3 py-2 align-middle text-text-base${node?.depth === 1 ? " pl-8" : ""}`}
									>
										<a
											href={issueUrl(issue.project_key, issue.number, issue.title, issue.id)}
											class={treeTitleClass(
												node,
												"text-text-base no-underline hover:underline focus:underline"
											)}
										>
											{issue.title}
										</a>
									</td>
									<td class="px-3 py-2 align-middle whitespace-nowrap">
										<div class="flex items-center gap-[0.375rem]">
											<PrioritySelect
												issue={issue}
												busy={updatingPriorityId === issue.id}
												onChange={(v) => changePriority(issue.id, v)}
											/>
											{pts && spBadge(pts)}
										</div>
									</td>
									<td class="px-3 py-2 align-middle whitespace-nowrap text-text-base">
										{assignees.length === 0 ? (
											<span class="text-text-muted">—</span>
										) : (
											<span title={assigneeNames(assignees)}>{assigneeLabel(assignees)}</span>
										)}
									</td>
									<td class="px-3 py-2 align-middle whitespace-nowrap">
										<StatusSelect
											issue={issue}
											statuses={statuses}
											busy={updatingId === issue.id}
											onChange={(v) => changeStatus(issue.id, v)}
										/>
									</td>
								</tr>
							</Fragment>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}

function MobileCards({ issues, projects, updatingPriorityId, changePriority, tree }: RowsProps) {
	const rows =
		tree ?? issues.map((issue) => ({ issue }) as Partial<TreeRow<Issue>> & { issue: Issue });
	return (
		<div class="hidden max-sm:flex max-sm:flex-col max-sm:gap-3">
			{rows.map(({ issue, ...row }) => (
				<Fragment key={issue.id}>
					{tree && treeHeading({ issue, ...row } as TreeRow<Issue>) && (
						<div class="pt-3">{treeHeading({ issue, ...row } as TreeRow<Issue>)}</div>
					)}
					<div
						class={`py-3 px-4 border border-border rounded-md bg-surface${row.depth === 1 ? " ml-5" : ""}`}
					>
						<a
							href={issueUrl(issue.project_key, issue.number, issue.title, issue.id)}
							class="block no-underline mb-2 group"
						>
							<span
								class="block font-mono text-[0.75rem] text-text-muted mb-0.5"
								style={projectRefStyle(projectColorForIssue(projects, issue.project_id ?? null))}
							>
								{formatIssueRef(issue.project_key, issue.number)}
							</span>
							<span
								class={`block leading-snug text-text-base group-hover:underline group-focus:underline ${
									row.depth === 1 ? "text-[0.85rem]" : "text-[0.95rem] font-medium"
								}${tree && row.depth === 0 ? " font-semibold" : ""}`}
							>
								{issue.title}
							</span>
						</a>
						<div class="flex gap-2 flex-wrap items-center">
							<PrioritySelect
								issue={issue}
								busy={updatingPriorityId === issue.id}
								onChange={(v) => changePriority(issue.id, v)}
							/>
							{statusBadge(issue)}
						</div>
					</div>
				</Fragment>
			))}
		</div>
	);
}

export default function ListSection({
	issues,
	statuses,
	projects,
	updatingId,
	updatingPriorityId,
	changeStatus,
	changePriority,
	sortBy,
	sortDir,
	onSort,
	nextCursor,
	loadingMore,
	loadMore,
	epics,
}: ListSectionProps) {
	const tree = epics ? issueTree(issues, epics) : undefined;
	// Auto-paginate on scroll (PROJ-303): load the next page as soon as the sentinel
	// at the bottom of the list scrolls into view, instead of requiring a manual click.
	const sentinelRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		// Laminar fork: in tree mode the pages load at once (below); two callers would fetch
		// the same page twice before loadingMore turns true.
		if (nextCursor == null || epics) return;
		const node = sentinelRef.current;
		if (!node) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) loadMore();
			},
			{ rootMargin: "400px" }
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [nextCursor, loadMore, epics]);

	// Laminar fork: the tree needs every row (a Task's PBI may be on a later page), so in tree
	// mode the remaining pages load at once instead of on scroll.
	useEffect(() => {
		if (epics && nextCursor != null && !loadingMore) loadMore();
	}, [epics, nextCursor, loadingMore, loadMore]);

	// PROJ-862: render ONE layout (Tailwind's max-sm breakpoint), not both hidden by CSS.
	const isMobile = useMediaQuery("(max-width: 639.98px)");

	if (issues.length === 0) {
		return <p class="text-text-base">{ja("No issues match the current filters.")}</p>;
	}

	return (
		<>
			{!isMobile && (
				<DesktopTable
					issues={issues}
					statuses={statuses}
					projects={projects}
					updatingId={updatingId}
					updatingPriorityId={updatingPriorityId}
					changeStatus={changeStatus}
					changePriority={changePriority}
					sortBy={sortBy}
					sortDir={sortDir}
					onSort={onSort}
					tree={tree}
				/>
			)}

			{isMobile && (
				<MobileCards
					issues={issues}
					statuses={statuses}
					projects={projects}
					updatingId={updatingId}
					updatingPriorityId={updatingPriorityId}
					changeStatus={changeStatus}
					changePriority={changePriority}
					tree={tree}
				/>
			)}

			{/* Auto-load sentinel (PROJ-201/303): fetches the next page once it scrolls
			    into view; only rendered while the server has another page. */}
			{nextCursor != null && (
				<div ref={sentinelRef} class="flex justify-center mt-4 py-2">
					{loadingMore && <span class="text-sm text-text-muted">Loading more…</span>}
				</div>
			)}
		</>
	);
}
