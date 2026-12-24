import {
	getDisplayEvents,
	isUpcoming,
	shortDate,
	useToday,
} from "../lib/lumaEvents";
import { cn } from "../lib/utils";
import { RsvpButton } from "./RsvpButton";

/** One line of the list: the day, who it was with, and what it was. */
export function NightRow({
	day,
	name,
	children,
	action,
	className,
}: {
	day: string;
	name: string;
	children: React.ReactNode;
	action?: React.ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn(
				"grid grid-cols-[4.25rem_1fr_auto] items-baseline gap-x-2 border-t border-current/35 pt-3 pb-4 md:grid-cols-[8.5rem_1fr_auto] md:pt-4 md:pb-5",
				className,
			)}
		>
			<span className="text-base tracking-[-.02em] md:text-xl">{day}</span>
			<div>
				<p className="text-[1.75rem] leading-[1.05] tracking-[-.04em] text-pretty md:text-[clamp(2.25rem,3.5vw,4rem)]">
					{name}
				</p>
				<p className="mt-1.5 text-base leading-snug md:text-lg">{children}</p>
			</div>
			{action}
		</div>
	);
}

/**
 * The visitor's own line, last in the list. It carries a date once an event is
 * on the calendar. With nothing on it, it says "Next", so it is never empty.
 */
export function NextRow({ className }: { className?: string }) {
	const today = useToday();
	const days = getDisplayEvents()
		.filter((event) => isUpcoming(event, today))
		.map((event) => event.date)
		.sort();
	return (
		<NightRow
			day={days.length ? shortDate(days[0]) : "Next"}
			name="You"
			action={<RsvpButton className="self-center" />}
			className={className}
		>
			The next one is yours.
		</NightRow>
	);
}
