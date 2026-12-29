import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

/**
 * How the film hero's buttons can look. ?buttons= picks one.
 * a: flat blocks, the main one blue. b: white and an outline. c: ruled links.
 */
export const LOOKS = ["a", "b", "c"] as const;
export type Look = (typeof LOOKS)[number];

/** A link on the film. Its styles are in rebrand.css. */
export function FilmButton({
	look,
	rank,
	className,
	...props
}: ComponentProps<"a"> & { look: Look; rank: "main" | "side" | "menu" }) {
	return (
		<a
			{...props}
			draggable={false}
			data-look={look}
			data-rank={rank}
			className={cn("film-button link-static", className)}
		/>
	);
}
