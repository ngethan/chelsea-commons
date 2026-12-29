import { useRef } from "react";
import type { CCEvent } from "../lib/lumaEvents";
import { cn } from "../lib/utils";

// Long enough to see, however quick the tap.
const HOLD = 180;

/** A rough block of ink: it redraws itself on hover and stamps down on press. */
export function RsvpButton({
	href = "/rsvp",
	to,
	className,
}: {
	href?: string;
	/** The event it is for, read out after "RSVP". */
	to?: string;
	className?: string;
}) {
	const link = useRef<HTMLAnchorElement>(null);
	const lift = useRef<ReturnType<typeof setTimeout>>(undefined);
	function press() {
		clearTimeout(lift.current);
		link.current?.setAttribute("data-pressed", "");
	}
	function release() {
		clearTimeout(lift.current);
		lift.current = setTimeout(
			() => link.current?.removeAttribute("data-pressed"),
			HOLD,
		);
	}
	return (
		<a
			ref={link}
			href={href}
			draggable={false}
			target="_blank"
			rel="noopener noreferrer"
			className={cn("rsvp link-static", className)}
			onPointerDown={press}
			onPointerUp={release}
			onPointerCancel={release}
			onPointerLeave={release}
			// The keyboard sends no pointer events, only a click.
			onClick={() => {
				press();
				release();
			}}
		>
			<span aria-hidden="true" className="rsvp-drops" />
			<span aria-hidden="true" className="rsvp-ink">
				<span className="redraw" />
			</span>
			<span className="relative">
				RSVP{to && <span className="sr-only"> to {to}</span>}
			</span>
		</a>
	);
}

/** An event's own RSVP, or a note that it has none. */
export function Rsvp({
	event,
	className,
}: { event: CCEvent; className?: string }) {
	return event.rsvpUrl ? (
		<RsvpButton
			href={event.rsvpUrl}
			to={event.title}
			className={cn("shrink-0 no-underline", className)}
		/>
	) : (
		<p className={cn("shrink-0 text-base text-muted-foreground", className)}>
			By invitation only
		</p>
	);
}
