import { useRef } from "react";
import { readyStamp, stamp } from "../lib/stamp";
import { cn } from "../lib/utils";

// Long enough to see, however quick the tap.
const HOLD = 180;

/** A rough block of ink: it redraws itself on hover and stamps the page on press. */
export function RsvpButton({
	href = "/rsvp",
	className,
}: {
	href?: string;
	className?: string;
}) {
	const link = useRef<HTMLAnchorElement>(null);
	const lift = useRef<ReturnType<typeof setTimeout>>(undefined);
	function press() {
		readyStamp();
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
			target="_blank"
			rel="noopener noreferrer"
			className={cn("rsvp link-static", className)}
			onPointerDown={press}
			onPointerUp={release}
			onPointerCancel={release}
			onPointerLeave={release}
			// The keyboard sends no pointer events, only a click.
			onClick={(event) => {
				press();
				release();
				stamp(event);
			}}
		>
			<span aria-hidden="true" className="rsvp-drops" />
			<span aria-hidden="true" className="rsvp-ink">
				<span className="redraw" />
			</span>
			<span className="relative">RSVP</span>
		</a>
	);
}
