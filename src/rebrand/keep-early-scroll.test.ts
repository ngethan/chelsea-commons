import { expect, test, vi } from "vitest";

// Runs against the real router, so an upgrade that breaks this fails here.
test("the router skips its first scroll, saves the place, and skips no other", async () => {
	const saved = new Map<string, string>();
	const scrollTo = vi.fn();
	vi.stubGlobal("window", {
		origin: "http://localhost",
		scrollTo,
		scrollX: 0,
		scrollY: 700,
		history: {},
		sessionStorage: {
			getItem: (key: string) => saved.get(key) ?? null,
			setItem: (key: string, value: string) => saved.set(key, value),
		},
	});
	vi.stubGlobal("sessionStorage", window.sessionStorage);
	vi.stubGlobal("self", {});
	vi.stubGlobal("document", new EventTarget());
	const { createMemoryHistory, createRootRoute, createRouter } = await import(
		"@tanstack/react-router"
	);
	const { keepEarlyScroll } = await import("./keep-early-scroll");
	const router = createRouter({
		routeTree: createRootRoute(),
		history: createMemoryHistory(),
		scrollRestoration: true,
		isServer: false,
	});
	const render = (key: string) =>
		router.emit({
			type: "onRendered",
			toLocation: { ...router.state.location, state: { __TSR_key: key } },
			pathChanged: true,
			hrefChanged: true,
			hashChanged: false,
		} as Parameters<typeof router.emit>[0]);

	keepEarlyScroll(router);
	render("first");
	expect(scrollTo).not.toHaveBeenCalled();
	await vi.waitFor(() => expect([...saved.values()].join()).toContain("700"));

	render("second");
	expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));

	// Without a first scroll to skip, the next page's isn't skipped either.
	scrollTo.mockClear();
	keepEarlyScroll(router);
	await Promise.resolve();
	render("third");
	expect(scrollTo).toHaveBeenCalled();
});
