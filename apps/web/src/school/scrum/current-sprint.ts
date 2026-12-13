// The school project's Issues open on the current sprint (the team only looks at this
// sprint's work): with no sprint in the URL, project SCRUM starts with the sprint filter
// set to CURRENT_SPRINT, which becomes the active sprint's id once the sprints are loaded
// (the list waits for it, so no unfiltered request goes out first). "All sprints" clears it
// like any other filter.

export const SCHOOL_KEY = "SCRUM";

/** Placeholder for "the current sprint" until the project's sprints are known. */
export const CURRENT_SPRINT = "current";

/** The sprint filter a list opens with: the URL's, else the current sprint for SCRUM. */
export function initialSprintFilter(project: string, sprintIdParam: string | null): string {
	if (sprintIdParam) return sprintIdParam;
	return project === SCHOOL_KEY ? CURRENT_SPRINT : "";
}

/** The active sprint (the latest one if several are), else "" (no filter). */
export function currentSprintId(sprints: readonly { id: string; status: string }[]): string {
	return sprints.filter((s) => s.status === "active").at(-1)?.id ?? "";
}
