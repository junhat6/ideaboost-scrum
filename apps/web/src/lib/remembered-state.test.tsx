import { act, render, screen } from "@testing-library/preact";
import { useEffect } from "preact/hooks";
import { describe, expect, it } from "vitest";
import {
	forgetRememberedState,
	hasRememberedState,
	readRememberedState,
	useRememberedState,
} from "./remembered-state";

function Probe({ k, load }: { k: string | null; load?: string }) {
	const [value, setValue] = useRememberedState<string | null>(k, null);
	useEffect(() => {
		if (load !== undefined) setValue(load);
	}, [load, setValue]);
	return <p>{value ?? "empty"}</p>;
}

describe("useRememberedState", () => {
	it("keeps the last value for the next mount under the same key", async () => {
		const first = render(<Probe k="a" load="fetched" />);
		await act(async () => {});
		expect(screen.getByText("fetched")).toBeTruthy();
		first.unmount();

		expect(readRememberedState("a")).toBe("fetched");
		render(<Probe k="a" />);
		// The first render of the new mount already has it — no "empty" in between.
		expect(screen.getByText("fetched")).toBeTruthy();
	});

	it("does not remember under a null key, nor share between keys", async () => {
		const r = render(<Probe k={null} load="x" />);
		await act(async () => {});
		r.unmount();
		expect(hasRememberedState(null)).toBe(false);
		render(<Probe k="b" />);
		expect(screen.getByText("empty")).toBeTruthy();
	});

	it("forgets everything on forgetRememberedState", async () => {
		const r = render(<Probe k="c" load="v" />);
		await act(async () => {});
		r.unmount();
		forgetRememberedState();
		render(<Probe k="c" />);
		expect(screen.getByText("empty")).toBeTruthy();
	});
});
