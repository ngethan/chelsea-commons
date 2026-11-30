import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";

export function useNeighbours<T>(
	rows: T[],
	isOpen: (row: T) => boolean,
	more?: () => void,
): { prev: T | undefined; next: T | undefined } {
	const at = rows.findIndex(isOpen);
	const lastAt = useRef(0);
	if (at >= 0) lastAt.current = at;
	const atEnd = at >= 0 && at === rows.length - 1;
	useEffect(() => {
		if (atEnd) more?.();
	}, [atEnd, more]);
	return at >= 0
		? { prev: rows[at - 1], next: rows[at + 1] }
		: { prev: rows[lastAt.current - 1], next: rows[lastAt.current] };
}

function ownsKeys(target: EventTarget | null) {
	return (
		target instanceof HTMLElement &&
		Boolean(
			target.closest(
				'input, textarea, select, [contenteditable="true"], [role="listbox"], [role="menu"]',
			),
		)
	);
}

export function useStepKeys<T>(
	prev: T | undefined,
	next: T | undefined,
	onGo: (row: T) => void,
) {
	useEffect(() => {
		function onKey(e: KeyboardEvent) {
			if (e.metaKey || e.ctrlKey || e.altKey || ownsKeys(e.target)) return;
			if (document.querySelectorAll('[role="dialog"]').length > 1) return;
			const to = e.key === "j" ? next : e.key === "k" ? prev : undefined;
			if (!to) return;
			e.preventDefault();
			onGo(to);
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [next, prev, onGo]);
}

export function StepButtons<T>({
	prev,
	next,
	onGo,
	primary,
}: {
	prev: T | undefined;
	next: T | undefined;
	onGo: (row: T) => void;
	primary?: boolean;
}) {
	return (
		<>
			<Button
				variant="outline"
				disabled={!prev}
				onClick={() => prev && onGo(prev)}
			>
				<ChevronLeft />
				Previous
			</Button>
			<Button
				variant={primary ? "default" : "outline"}
				disabled={!next}
				onClick={() => next && onGo(next)}
			>
				Next
				<ChevronRight />
			</Button>
		</>
	);
}
