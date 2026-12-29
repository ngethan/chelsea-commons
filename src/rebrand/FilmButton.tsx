import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

/** A link on the film. Its styles are in rebrand.css. */
export function FilmButton({
	rank,
	className,
	...props
}: ComponentProps<"a"> & { rank: "main" | "side" | "menu" | "plain" }) {
	return (
		<a
			{...props}
			draggable={false}
			data-rank={rank}
			className={cn("film-button link-static", className)}
		/>
	);
}
