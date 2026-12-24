import { InlineScript } from "./InlineScript";
import { RsvpButton } from "./RsvpButton";
import { formatLongDate } from "./format-date";
import { listForToday, upcoming, useListing } from "./listing";

/** Home's list of what is next. With nothing upcoming, it isn't there. */
export function UpcomingEvents() {
	const { until } = useListing();
	if (upcoming.length === 0) return null;
	return (
		<>
			<section
				{...until(upcoming.at(-1)?.date)}
				className="px-4 md:px-10 pt-10 md:pt-16 pb-20 md:pb-28"
			>
				<h2 className="mb-8 md:mb-12 text-4xl tracking-[-.045em] md:text-6xl">
					Upcoming events
				</h2>
				<ul>
					{upcoming.map((event) => (
						<li key={event.id} {...until(event.date)}>
							<div className="flex items-center justify-between gap-6 border-t border-border py-5 md:py-7">
								<div>
									<p className="text-xl md:text-3xl leading-tight tracking-[-.03em] text-pretty">
										{event.title}
									</p>
									<p className="mt-1.5 text-sm md:text-base leading-snug text-muted-foreground">
										{formatLongDate(event.date)}, {event.time}
										<br />
										{event.location}
									</p>
								</div>
								<Rsvp event={event} />
							</div>
						</li>
					))}
				</ul>
			</section>
			<InlineScript code={`(${listForToday})();`} />
		</>
	);
}

export function Rsvp({ event }: { event: (typeof upcoming)[number] }) {
	return event.rsvpUrl ? (
		<RsvpButton
			href={event.rsvpUrl}
			to={event.title}
			className="shrink-0 no-underline"
		/>
	) : (
		<p className="shrink-0 text-base text-muted-foreground">
			By invitation only
		</p>
	);
}
