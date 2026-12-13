import { type Dispatch, type StateUpdater, useCallback, useRef, useState } from "preact/hooks";

/**
 * Laminar: island state that outlives the island.
 *
 * Moving between tabs is an Astro ClientRouter navigation: the window and this module
 * survive, but every island on the old page is unmounted and the new page's islands
 * mount empty, show "Loading…", and fetch. `useRememberedState` keeps the last value an
 * island held under `key` here, so when the island mounts again (the user comes back to
 * the tab) its first render already shows that value — and the island's usual fetch,
 * which still runs every mount, replaces it with what the server says now.
 *
 * Any successful write through `apiFetch` calls `forgetRememberedState()`, so a screen
 * never draws data from before a write. A full page load starts empty.
 */
const store = new Map<string, unknown>();
const LIMIT = 200;

function remember(key: string, value: unknown): void {
	store.delete(key);
	store.set(key, value);
	if (store.size > LIMIT) {
		const oldest = store.keys().next().value;
		if (oldest !== undefined) store.delete(oldest);
	}
}

/** Drop everything remembered (after a write, and between tests). */
export function forgetRememberedState(): void {
	store.clear();
}

export function hasRememberedState(key: string | null): boolean {
	return key !== null && store.has(key);
}

export function readRememberedState<T>(key: string | null): T | undefined {
	return key === null ? undefined : (store.get(key) as T | undefined);
}

/**
 * `useState` whose value is also kept under `key` for the next mount. The key is read
 * on every set (so a key that settles after mount — a resolved project id — is used
 * from then on) and at mount for the initial value. A null key remembers nothing.
 */
export function useRememberedState<T>(
	key: string | null,
	initial: T | (() => T)
): [T, Dispatch<StateUpdater<T>>] {
	const [value, setValue] = useState<T>(() =>
		key !== null && store.has(key)
			? (store.get(key) as T)
			: typeof initial === "function"
				? (initial as () => T)()
				: initial
	);
	const keyRef = useRef(key);
	keyRef.current = key;
	const set = useCallback<Dispatch<StateUpdater<T>>>((next) => {
		setValue((prev) => {
			const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : (next as T);
			if (keyRef.current !== null) remember(keyRef.current, resolved);
			return resolved;
		});
	}, []);
	return [value, set];
}
