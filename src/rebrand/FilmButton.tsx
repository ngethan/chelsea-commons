import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

/** A pane of frosted glass on the film. Its styles are in rebrand.css. */
export function FilmButton({
	rank,
	className,
	...props
}: ComponentProps<"a"> & { rank: "main" | "side" | "menu" }) {
	return (
		<a
			{...props}
			draggable={false}
			data-rank={rank}
			className={cn("film-button link-static", className)}
		/>
	);
}
