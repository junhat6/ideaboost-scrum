// The All Projects Overview (fork-only, /overview): every project the viewer can see, added up,
// instead of sending them to pick one. The school sprint (project SCRUM) first when they can see
// it: the progress ring, the burndown of what is left and what is next. Then what is in progress
// across the projects, each project's counts, and the workspace's flow charts.
//
// Permission: every number comes from an endpoint that already keeps to the viewer's projects
// (GET /api/projects, GET /api/issues and GET /api/flow-metrics: owner/admin see all, everyone
// else only their groups' projects). The school record is read only when SCRUM is one of them.
import { useEffect } from "preact/hooks";
import ProjectFlowCharts from "../../islands/ProjectFlowCharts";
import { useRememberedState } from "../../lib/remembered-state";
import { statusDisplayName } from "../../lib/status";
import { apiFetch } from "../../utils/api-client";
import { projectBadgeStyle } from "../../utils/project-color";
import { type ReviewSnapshot, reviewRows, reviewTotals } from "../review/model";
import { Ring } from "../review/Ring";
import { Burndown, firstSchoolDay } from "../scrum/Burndown";
import { SCHOOL_PROJECT_KEY, type SchoolFlow } from "../scrum/SchoolSprintPanel";

interface Project {
	id: string;
	name: string;
	key: string;
	color: string | null;
	open_issue_count?: number;
	backlog_issue_count?: number;
}
interface Issue {
	id: string;
	number: number;
	title: string;
	project_key: string | null;
	status_name?: string | null;
	status_key?: string | null;
	assignees?: { name?: string | null }[];
	assignee_name?: string | null;
	updated_at: number;
}
export interface AllProjectsData {
	projects: Project[];
	doing: Issue[];
	doingTotal: number;
	school: { flow: SchoolFlow; snap: ReviewSnapshot } | null;
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);
const md = (d: string | null) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");
const DOING_SHOWN = 12;
const HEADING = "m-0 mb-3 text-base font-semibold text-text-base";

function SchoolSprint({ flow, snap }: { flow: SchoolFlow; snap: ReviewSnapshot }) {
	const rows = reviewRows(snap, flow.sprint.number);
	const t = reviewTotals(rows);
	const next = rows.flatMap((r) =>
		r.group === "doing" ? r.next.map((task) => ({ task, pbi: r.item })) : []
	);
	const rest = flow.now.remaining + flow.now.deferred;
	return (
		<section class="mb-6 p-5 bg-surface rounded-xl" aria-label={flow.sprint.title} data-school>
			<div class="flex items-baseline gap-3 mb-4">
				<h2 class="m-0 text-lg font-semibold text-text-base">{flow.sprint.title}</h2>
				<span class="text-sm text-text-muted">
					{md(firstSchoolDay(flow))}〜{md(flow.sprint.review)}
				</span>
				<a
					href="/review"
					class="ml-auto text-sm text-accent no-underline hover:underline"
					data-review-link
				>
					Review
				</a>
				<a href="/backlog" class="text-sm text-accent no-underline hover:underline">
					Backlog
				</a>
			</div>
			<div class="grid gap-6 lg:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)] items-start">
				<div class="flex flex-col items-center gap-2">
					<Ring done={t.done} doing={t.doing} planned={t.planned} size={180} />
				</div>
				<div class="min-w-0">
					<h3 class="m-0 mb-2 text-sm font-semibold text-text-base">
						Burndown
						<span class="ml-2 font-normal text-text-muted">残り {fmt(rest)}h</span>
					</h3>
					<Burndown days={flow.days} remaining width={560} height={220} />
				</div>
				<div class="min-w-0">
					<h3 class="m-0 mb-2 text-sm font-semibold text-text-base">
						Up Next
						<span class="ml-2 font-normal text-text-muted">{next.length}</span>
					</h3>
					{next.length === 0 ? (
						<p class="m-0 text-sm text-text-muted">なし</p>
					) : (
						<ul class="m-0 p-0 list-none flex flex-col gap-1.5" data-next>
							{next.slice(0, 8).map(({ task, pbi }) => (
								<li key={task.id} class="text-sm min-w-0">
									<span class="text-text-base">{task.title}</span>
									<span class="ml-2 text-xs text-text-muted">{pbi.title}</span>
								</li>
							))}
						</ul>
					)}
				</div>
			</div>
		</section>
	);
}

function DoingList({ issues, total }: { issues: Issue[]; total: number }) {
	return (
		<section class="min-w-0" aria-label="In Progress">
			<h2 class={HEADING}>
				In Progress
				<span class="ml-2 text-sm font-normal text-text-muted" data-doing-total>
					{total}
				</span>
			</h2>
			{issues.length === 0 ? (
				<p class="m-0 text-sm text-text-muted">なし</p>
			) : (
				<ul class="m-0 p-0 list-none">
					{issues.slice(0, DOING_SHOWN).map((i) => {
						const who = i.assignees?.map((a) => a.name).filter(Boolean) ?? [];
						return (
							<li
								key={i.id}
								class="flex items-baseline gap-2 py-2 border-b border-border last:border-b-0"
								data-issue={`${i.project_key}-${i.number}`}
							>
								<span class="font-mono text-xs text-text-muted shrink-0">
									{i.project_key ? `${i.project_key}-${i.number}` : `#${i.number}`}
								</span>
								<a
									href={`/issues/view?id=${i.id}`}
									class="min-w-0 flex-1 truncate text-sm text-text-base no-underline hover:underline"
								>
									{i.title}
								</a>
								<span class="text-xs text-text-muted shrink-0">
									{statusDisplayName(i.status_name ?? null, i.status_key ?? null)}
								</span>
								{(who.length > 0 || i.assignee_name) && (
									<span class="text-xs text-text-muted shrink-0 max-w-[8rem] truncate">
										{who.length ? who.join("・") : i.assignee_name}
									</span>
								)}
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}

function ProjectRows({ projects, doing }: { projects: Project[]; doing: Issue[] }) {
	const doingBy = new Map<string, number>();
	for (const i of doing)
		if (i.project_key) doingBy.set(i.project_key, (doingBy.get(i.project_key) ?? 0) + 1);
	return (
		<section class="min-w-0" aria-label="Projects">
			<h2 class={HEADING}>Projects</h2>
			<table class="w-full text-sm border-collapse">
				<thead>
					<tr class="text-xs text-text-muted text-right">
						<th class="text-left font-normal pb-2" />
						<th class="font-normal pb-2">In Progress</th>
						<th class="font-normal pb-2">Open</th>
						<th class="font-normal pb-2">Backlog</th>
					</tr>
				</thead>
				<tbody>
					{projects.map((p) => {
						const open = p.open_issue_count ?? 0;
						const backlog = p.backlog_issue_count ?? 0;
						return (
							<tr key={p.id} class="border-t border-border" data-project={p.key}>
								<td class="py-2">
									<a
										href={`/projects/view?projectId=${encodeURIComponent(p.id)}`}
										class="text-text-base no-underline hover:underline"
									>
										{p.name}
									</a>
									<span
										class="ml-2 font-mono text-xs px-1.5 rounded bg-surface border border-border text-text-muted"
										style={projectBadgeStyle(p.color)}
									>
										{p.key}
									</span>
								</td>
								<td class="py-2 text-right tabular-nums">{doingBy.get(p.key) ?? 0}</td>
								<td class="py-2 text-right tabular-nums">{open - backlog}</td>
								<td class="py-2 text-right tabular-nums text-text-muted">{backlog}</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</section>
	);
}

export function AllProjectsOverviewView({
	data,
	workspaceSlug,
}: {
	data: AllProjectsData;
	workspaceSlug?: string;
}) {
	return (
		<div data-all-projects>
			<h1 class="m-0 mb-5 text-2xl font-bold text-text-base">Overview</h1>
			{data.school && <SchoolSprint flow={data.school.flow} snap={data.school.snap} />}
			<div class="mb-8 grid gap-8 lg:grid-cols-[3fr_2fr]">
				<DoingList issues={data.doing} total={data.doingTotal} />
				<ProjectRows projects={data.projects} doing={data.doing} />
			</div>
			<ProjectFlowCharts workspaceSlug={workspaceSlug} projectId={null} />
		</div>
	);
}

/** Reads what the viewer can see; the school part only when SCRUM is one of their projects. */
export async function loadAllProjects(workspaceSlug?: string): Promise<AllProjectsData> {
	const opts = { workspaceSlug };
	const projects = await apiFetch<Project[]>("/api/projects", opts);
	const visible = Array.isArray(projects) ? projects : [];
	const school = visible.some((p) => p.key === SCHOOL_PROJECT_KEY)
		? apiFetch<SchoolFlow>("/api/school/scrum/flow", opts)
				.then(async (flow) => ({
					flow,
					snap: await apiFetch<ReviewSnapshot>(
						`/api/school/scrum?sprint=${flow.sprint.number}`,
						opts
					),
				}))
				.catch(() => null)
		: Promise.resolve(null);
	const doing = apiFetch<{ items: Issue[]; total?: number }>(
		"/api/issues?category=in_progress&limit=100",
		opts
	).catch(() => ({ items: [] as Issue[], total: 0 }));
	const [s, d] = await Promise.all([school, doing]);
	const items = (Array.isArray(d.items) ? d.items : [])
		.slice()
		.sort((a, b) => b.updated_at - a.updated_at);
	return { projects: visible, doing: items, doingTotal: d.total ?? items.length, school: s };
}

export default function AllProjectsOverview({ workspaceSlug }: { workspaceSlug?: string }) {
	// Shown at once when coming back to the tab; the fetch below replaces it.
	const [data, setData] = useRememberedState<AllProjectsData | null>(
		`all-projects-overview:${workspaceSlug ?? ""}`,
		null
	);
	useEffect(() => {
		let live = true;
		loadAllProjects(workspaceSlug)
			.then((d) => live && setData(d))
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [workspaceSlug]);
	return data ? (
		<AllProjectsOverviewView data={data} workspaceSlug={workspaceSlug} />
	) : (
		<div aria-busy="true" />
	);
}
