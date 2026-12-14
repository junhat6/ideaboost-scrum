import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetRememberedState } from "../../lib/remembered-state";
import { FLOW, SNAP } from "../review/fixture";
import AllProjectsOverview from "./AllProjectsOverview";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	forgetRememberedState();
});

const SCRUM = {
	id: "p1",
	name: "見本の学校",
	key: "SCRUM",
	color: null,
	open_issue_count: 6,
	backlog_issue_count: 2,
};
const EVT = {
	id: "p2",
	name: "見本の行事",
	key: "EVT",
	color: null,
	open_issue_count: 3,
	backlog_issue_count: 1,
};
const issue = (key: string, n: number, title: string) => ({
	id: `${key}-${n}`,
	number: n,
	title,
	project_key: key,
	status_name: "In Progress",
	status_key: "in_progress",
	updated_at: n,
});

/** Answers like the API does for a viewer who can see `projects` only. */
function serve(projects: (typeof SCRUM)[]) {
	const urls: string[] = [];
	const keys = new Set(projects.map((p) => p.key));
	const doing = [issue("SCRUM", 3, "作り物の作業"), issue("EVT", 1, "作り物の下見")].filter((i) =>
		keys.has(i.project_key)
	);
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string) => {
			const u = String(url);
			urls.push(u);
			const body = u.includes("/api/projects")
				? projects
				: u.includes("/api/issues")
					? { items: doing, total: doing.length }
					: u.includes("/api/school/scrum/flow")
						? FLOW
						: u.includes("/api/school/scrum")
							? SNAP
							: u.includes("/api/flow-metrics")
								? { throughputOverTime: [], cfdOverTime: [] }
								: {};
			return new Response(JSON.stringify(body), {
				headers: { "Content-Type": "application/json" },
			});
		})
	);
	return urls;
}

describe("AllProjectsOverview", () => {
	it("adds up every project the viewer can see, with the school sprint's ring and what is next", async () => {
		const urls = serve([SCRUM, EVT]);
		const { container } = render(<AllProjectsOverview workspaceSlug="ws" />);
		await waitFor(() => expect(container.querySelector("[data-school]")).not.toBeNull());
		expect(container.querySelector("[data-pct]")?.textContent).toBe("53%");
		expect(container.querySelector("[data-next]")?.textContent).toContain("発表の練習をする");
		expect(container.querySelector('[data-project="SCRUM"]')?.textContent).toContain("見本の学校");
		expect(container.querySelector('[data-project="EVT"]')?.textContent).toContain("見本の行事");
		expect(container.querySelector('[data-issue="EVT-1"]')).not.toBeNull();
		expect(container.querySelector("[data-doing-total]")?.textContent).toBe("2");
		// The workspace's flow (every visible project), not one project's.
		await waitFor(() => expect(urls.some((u) => u.includes("/api/flow-metrics?"))).toBe(true));
		expect(urls.some((u) => u.includes("/api/projects/p1/flow-metrics"))).toBe(false);
		expect(screen.getByRole("link", { name: "Review" }).getAttribute("href")).toBe("/review");
	});

	it("never reads the school record for a viewer who cannot see SCRUM", async () => {
		const urls = serve([EVT]);
		const { container } = render(<AllProjectsOverview workspaceSlug="ws" />);
		await waitFor(() => expect(container.querySelector('[data-project="EVT"]')).not.toBeNull());
		expect(container.querySelector("[data-school]")).toBeNull();
		expect(container.querySelector('[data-project="SCRUM"]')).toBeNull();
		expect(urls.some((u) => u.includes("/api/school/"))).toBe(false);
	});
});
