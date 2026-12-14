// The school project's issue page: a PBI's user story under its title (three parts by weight
// alone, no labels or frames), and where an item sits (Epic › PBI) above the title.
import { useEffect, useState } from "preact/hooks";
import { apiFetch } from "../../utils/api-client";
import { issueUrl } from "../../utils/issue-url";
import { SCHOOL_KEY } from "../scrum/current-sprint";
import { parseStory } from "./story";

interface Item {
	id: string;
	number: number;
	title: string;
	body?: string | null;
	parent_id?: string | null;
	type_key?: string | null;
	project_key?: string | null;
}

export const isSchoolIssue = (issue: { project_key?: string | null }) =>
	issue.project_key === SCHOOL_KEY;

/** The story at the top of a school PBI's body, shown under the title. Null when there is none. */
export function StoryLead({ issue }: { issue: Item }) {
	if (!isSchoolIssue(issue) || issue.type_key !== "story") return null;
	const story = parseStory(issue.body);
	if (!story) return null;
	if (story.kind === "short")
		return (
			<p data-testid="story" class="mt-4 mb-0 text-xl leading-snug font-semibold text-text-base">
				{story.text}
			</p>
		);
	return (
		<p data-testid="story" class="mt-4 mb-0 leading-snug">
			<span class="block text-sm text-text-muted">{story.who}</span>
			<span class="block mt-1 text-xl font-semibold text-text-base">{story.what}</span>
			<span class="block mt-1.5 text-[0.95rem] text-text-muted">{story.why}</span>
		</p>
	);
}

/**
 * Where a school item sits: its Epic, and for a Task the PBI between. The parent is the one the
 * page already has; a Task's PBI's Epic is read here.
 */
export function SchoolTrail({
	issue,
	parent,
	workspaceSlug,
}: {
	issue: Item;
	parent: Item | null;
	workspaceSlug?: string;
}) {
	const [grand, setGrand] = useState<Item | null>(null);
	const parentIsEpic = parent?.type_key === "epic";
	useEffect(() => {
		setGrand(null);
		if (!parent?.parent_id || parentIsEpic) return;
		let live = true;
		apiFetch<Item>(`/api/issues/${parent.parent_id}`, { workspaceSlug })
			.then((g) => live && setGrand(g ?? null))
			.catch(() => {});
		return () => {
			live = false;
		};
	}, [parent?.parent_id, parentIsEpic, workspaceSlug]);
	if (!parent) return null;
	const chain = (grand ? [grand, parent] : [parent]).filter(Boolean);
	const link = (i: Item) => (
		<a
			href={issueUrl(i.project_key ?? issue.project_key, i.number, i.title, i.id)}
			class={`no-underline hover:underline ${
				i.type_key === "epic" ? "text-epic-text font-semibold" : "text-text-muted"
			}`}
		>
			{i.title}
		</a>
	);
	return (
		<p data-testid="school-trail" class="m-0 mb-2 text-sm">
			{chain.map((i, k) => (
				<span key={i.id}>
					{k > 0 && <span class="mx-1.5 text-text-muted">›</span>}
					{link(i)}
				</span>
			))}
		</p>
	);
}
