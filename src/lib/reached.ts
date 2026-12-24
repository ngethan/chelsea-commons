import { useEffect, useRef } from "react";

/** Adds `reached` to an element the first time it is properly on screen. */
export function useReached<T extends HTMLElement>() {
	const ref = useRef<T>(null);
	useEffect(() => {
		const node = ref.current;
		if (!node) return;
		const watching = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				node.classList.add("reached");
				watching.disconnect();
			},
			{ rootMargin: "0px 0px -22% 0px" },
		);
		watching.observe(node);
		return () => watching.disconnect();
	}, []);
	return ref;
}
