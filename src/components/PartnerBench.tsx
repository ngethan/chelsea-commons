import { useRef } from "react";
import { useJostle } from "../hooks/use-jostle";
import { PARTNERS } from "./LogoMarquee";

// Three to a row on a phone, nine on a desktop, always from edge to edge.
const GROUPS = [0, 9].map((from) =>
	[0, 3, 6].map((n) => PARTNERS.slice(from + n, from + n + 3)),
);

/** Every partner at once, shoulder to shoulder. */
export function PartnerBench() {
	const bench = useRef<HTMLDivElement>(null);
	useJostle(bench, { items: "a", room: 36, arrive: true });
	return (
		<section className="px-4 pb-24 md:px-10 md:pb-36">
			<p className="mb-8 text-xs uppercase text-muted-foreground md:mb-10">
				In partnership with
			</p>
			<div ref={bench} className="relative flex flex-col gap-8 md:gap-11">
				{GROUPS.map((row) => (
					<div
						key={row[0][0].name}
						className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between"
					>
						{row.map((group) => (
							<div
								key={group[0].name}
								className="flex items-center justify-between md:contents"
							>
								{group.map((partner) => (
									<a
										key={partner.name}
										href={partner.url}
										target="_blank"
										rel="noopener noreferrer"
										className="group inline-flex items-center py-1"
									>
										<img
											src={partner.logo}
											alt={partner.name}
											loading="lazy"
											decoding="async"
											className="h-6 w-auto max-w-[28vw] object-contain opacity-70 grayscale transition duration-200 group-hover:opacity-100 group-hover:grayscale-0 md:h-[clamp(18px,1.9vw,30px)]"
										/>
									</a>
								))}
							</div>
						))}
					</div>
				))}
			</div>
		</section>
	);
}
