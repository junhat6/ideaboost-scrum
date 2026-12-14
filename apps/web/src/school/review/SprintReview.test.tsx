import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FLOW, SNAP } from "./fixture";
import SprintReview, { SprintReviewView } from "./SprintReview";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe("SprintReviewView", () => {
	it("shows the sprint's PBIs by state with SP, and asks the person for nothing", () => {
		const { container } = render(<SprintReviewView flow={FLOW} snap={SNAP} people={new Map()} />);
		expect(container.querySelector('[data-count="done"]')?.textContent).toBe("2");
		expect(container.querySelector("[data-totals]")?.textContent).toContain("8 / 15");
		expect(container.querySelector('[data-group="done"] [data-pbi="P-13"]')).toBeNull();
		expect(
			container.querySelector('[data-group="doing"] [data-pbi="P-13"]')?.textContent
		).toContain("タスク 1/2");
		expect(container.querySelector('[data-group="dropped"] [data-pbi="P-15"]')).not.toBeNull();
		expect(container.querySelector('path[data-series="rest"]')).not.toBeNull();
		expect(container.querySelectorAll("input, textarea, select")).toHaveLength(0);
	});

	it("rings 完了 SP ÷ 予定 SP (見送り is neither) and splits the rest into 進行中 and 未着手", () => {
		const { container } = render(<SprintReviewView flow={FLOW} snap={SNAP} people={new Map()} />);
		expect(container.querySelector("[data-pct]")?.textContent).toBe("53%");
		expect(container.querySelector('[data-sp="doing"]')?.textContent).toContain("7 SP");
		expect(container.querySelector('[data-sp="todo"]')?.textContent).toContain("0 SP");
		// 着手可能 with no Task started is not started yet.
		expect(container.querySelector('[data-group="todo"] [data-pbi="P-16"]')).not.toBeNull();
		expect(container.querySelector('[data-count="todo"]')?.textContent).toBe("1");
	});

	it("marks the Tasks being worked on (今) and the ones ready next (次) under their PBI", () => {
		const { container } = render(<SprintReviewView flow={FLOW} snap={SNAP} people={new Map()} />);
		expect(container.querySelector('[data-pbi="P-13"] [data-task="now"]')?.textContent).toBe(
			"今通知の文を決める"
		);
		expect(container.querySelector('[data-pbi="P-14"] [data-task="next"]')?.textContent).toBe(
			"次発表の練習をする"
		);
		expect(container.querySelector('[data-group="done"] [data-task]')).toBeNull();
	});

	it("draws what is left on the days reached only, never down to 0 on the days ahead", () => {
		const { container } = render(<SprintReviewView flow={FLOW} snap={SNAP} people={new Map()} />);
		// 6 days with a value out of 9: one line of 6 points, no point for the rest.
		const path = container.querySelector('path[data-series="rest"]')?.getAttribute("d") ?? "";
		expect(path.split("L")).toHaveLength(6);
		expect(container.querySelectorAll("svg circle[r='4']")).toHaveLength(6);
	});

	it("narrows to a genre and a person with one press each, and back", () => {
		const people = new Map([["test-haru", { name: "ハルト", avatar: null }]]);
		const { container } = render(<SprintReviewView flow={FLOW} snap={SNAP} people={people} />);
		fireEvent.click(screen.getByRole("button", { name: "発信" }));
		expect(container.querySelectorAll("[data-pbi]")).toHaveLength(1);
		fireEvent.click(screen.getByRole("button", { name: "発信" }));
		fireEvent.click(screen.getByRole("button", { name: /ハルト/ }));
		expect(
			[...container.querySelectorAll("[data-pbi]")].map((e) => e.getAttribute("data-pbi"))
		).toEqual(["P-11", "P-15"]);
		expect(screen.getByRole("region", { name: "Velocity" }).textContent).toContain("Sprint 全体");
	});
});

describe("SprintReview", () => {
	it("reads the sprint in the URL", async () => {
		window.history.replaceState(null, "", "/review?sprint=5");
		const urls: string[] = [];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string) => {
				urls.push(String(url));
				const body = String(url).includes("/flow")
					? FLOW
					: String(url).includes("/api/school/daily")
						? { members: [] }
						: SNAP;
				return new Response(JSON.stringify(body), {
					headers: { "Content-Type": "application/json" },
				});
			})
		);
		render(<SprintReview workspaceSlug="ws" />);
		await waitFor(() => expect(screen.getByText("Sprint 5")).toBeTruthy());
		expect(urls.some((u) => u.includes("/api/school/scrum/flow?sprint=5"))).toBe(true);
		expect(urls.some((u) => u.includes("/api/school/scrum?sprint=5&body=1"))).toBe(true);
		await waitFor(() =>
			expect(urls.some((u) => u.includes("/api/school/review/notes?sprint=5"))).toBe(true)
		);
	});
});

describe("SprintReviewView with the notes", () => {
	it("shows demo goals and the left Tasks' reasons, and no box for the reflection", () => {
		const notes = {
			canWrite: true,
			notes: { "reason:T-22": { text: "作り物の理由", revision: "r1" } },
		};
		const { container } = render(
			<SprintReviewView flow={FLOW} snap={SNAP} people={new Map()} notes={notes} />
		);
		expect(container.querySelector('[data-goal="P-11"]')?.textContent).toContain(
			"✓ ジャンルで絞れる"
		);
		expect(container.querySelector('[data-goal="P-15"]')).toBeNull();
		expect(screen.getByText(/作り物の理由/)).toBeTruthy();
		expect(container.querySelectorAll("textarea")).toHaveLength(0);
		expect(screen.getByRole("button", { name: "スライド用にコピー" })).toBeTruthy();
	});
});
