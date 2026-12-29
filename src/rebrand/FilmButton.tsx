import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

/** The button styles being compared on layout 6. ?buttons= picks one. */
export const LOOKS = [1, 2, 3, 4, 5] as const;
export type Look = (typeof LOOKS)[number];

/** A link on the film. Its styles are in rebrand.css. */
export function FilmButton({
	rank,
	look,
	className,
	...props
}: ComponentProps<"a"> & {
	rank: "main" | "side" | "menu" | "plain";
	look?: Look;
}) {
	return (
		<a
			{...props}
			draggable={false}
			data-rank={rank}
			data-look={look}
			className={cn(
				look ? "film-look" : "film-button",
				"link-static",
				className,
			)}
		/>
	);
}
