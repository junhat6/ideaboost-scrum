// The school project's Issues list as three levels: Epic (a genre) → PBI → Task. The rows keep
// the list's own sort inside each level; an Epic is a heading before its PBIs, each PBI is
// followed by its Tasks. Rows whose parent is not in the list (a Task whose PBI is filtered out,
// a PBI with no Epic) come last, as they are.

export interface TreeIssue {
	id: string;
	number: number;
	title: string;
	parent_id: string | null;
	type_key: string | null;
	project_key?: string | null;
}

export interface TreeRow<T extends TreeIssue> {
	issue: T;
	/** 0: PBI (or a row with no known parent), 1: Task under its PBI. */
	depth: 0 | 1;
	/** The Epic this row opens, shown as a heading before it. */
	epic?: TreeIssue;
	/** The first of the rows with no Epic, after all the Epics: a blank heading. */
	noEpic?: true;
}

export function issueTree<T extends TreeIssue>(
	issues: readonly T[],
	epics: readonly TreeIssue[]
): TreeRow<T>[] {
	const epicById = new Map<string, TreeIssue>(epics.map((e) => [e.id, e]));
	for (const i of issues) if (i.type_key === "epic") epicById.set(i.id, i);
	const listed = new Map(issues.map((i) => [i.id, i]));
	const children = new Map<string, T[]>();
	for (const i of issues)
		if (i.type_key !== "epic" && i.parent_id && listed.has(i.parent_id)) {
			const parent = listed.get(i.parent_id) as T;
			if (parent.type_key === "epic") continue;
			children.set(i.parent_id, [...(children.get(i.parent_id) ?? []), i]);
		}
	const isChild = (i: T) =>
		!!i.parent_id && listed.has(i.parent_id) && listed.get(i.parent_id)?.type_key !== "epic";

	const tops = issues.filter((i) => i.type_key !== "epic" && !isChild(i));
	const byEpic = new Map<string, T[]>();
	const loose: T[] = [];
	for (const i of tops) {
		const epic = i.parent_id ? epicById.get(i.parent_id) : undefined;
		if (epic) byEpic.set(epic.id, [...(byEpic.get(epic.id) ?? []), i]);
		else loose.push(i);
	}

	const rows: TreeRow<T>[] = [];
	const push = (i: T, head: Pick<TreeRow<T>, "epic" | "noEpic"> = {}) => {
		rows.push({ issue: i, depth: 0, ...head });
		for (const c of children.get(i.id) ?? []) rows.push({ issue: c, depth: 1 });
	};
	const order = [...byEpic.keys()]
		.map((id) => epicById.get(id) as TreeIssue)
		.sort((a, b) => a.number - b.number);
	for (const epic of order) {
		for (const [k, i] of (byEpic.get(epic.id) ?? []).entries()) push(i, k ? {} : { epic });
	}
	for (const [k, i] of loose.entries()) push(i, k || !order.length ? {} : { noEpic: true });
	return rows;
}
