import { type AnyRouter, useRouter } from "@tanstack/react-router";
import { useLayoutEffect, useSyncExternalStore } from "react";

/**
 * Has the router skip its first scroll, which would send someone who scrolled
 * before the script ran back to the top. It has no option for that. The property
 * is what its own `resetScroll: false` sets, so without it they'd just jump.
 */
export function keepEarlyScroll(router: AnyRouter) {
	router.resetNextScroll = false;
	// The first scroll comes in this same task. No later one may be skipped.
	queueMicrotask(() => {
		router.resetNextScroll = true;
	});
	// The router only saves a place for the back button when the page scrolls.
	document.dispatchEvent(new Event("scroll"));
}

const never = () => () => {};

/** For the layout. A page reached by a link still starts at the top. */
export function useKeepEarlyScroll() {
	const router = useRouter();
	const loaded = useSyncExternalStore(
		never,
		() => false,
		() => true,
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: only as it mounts
	useLayoutEffect(() => {
		if (loaded && scrollY > 0) keepEarlyScroll(router);
	}, []);
}
