import { Link } from "@tanstack/react-router";
import { ArrowDown, CalendarDays, MapPin, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { type ComponentProps, type RefObject, useRef, useState } from "react";
import { Sheet, SheetClose, SheetOverlay } from "../components/ui/sheet";
import { type CCEvent, isUpcoming } from "../lib/lumaEvents";
import { cn } from "../lib/utils";
import { InlineScript } from "./InlineScript";
import { LogoMarquee, PARTNERS } from "./LogoMarquee";
import { Navbar } from "./Navbar";
import { PageTitle } from "./PageTitle";
import { Painting } from "./Painting";
import { Rsvp, RsvpButton } from "./RsvpButton";
import { TwoCoastsFooter } from "./TwoCoastsFooter";
import { formatLongDate, formatShortDate } from "./format-date";
import {
	afterThree,
	listForToday,
	past,
	upcoming,
	useListing,
} from "./listing";

const later = afterThree(upcoming);

// The painting's tallest tower rises under the dates, so its edge sets their width.
const DATES =
	"grid gap-x-2 [--dates:max(4.25rem,19vw)] min-[700px]:gap-x-4 xl:[--dates:4.5rem]";

function EventTile({
	event,
	onClick,
}: {
	event: CCEvent;
	onClick: (tile: HTMLElement) => void;
}) {
	return (
		<button
			type="button"
			onClick={(e) => onClick(e.currentTarget)}
			className="group block w-full cursor-pointer text-left"
		>
			<div className="relative aspect-square overflow-hidden rounded-[5px] bg-muted">
				{event.image ? (
					<img
						src={event.image}
						alt=""
						loading="lazy"
						className="absolute inset-0 size-full object-cover"
					/>
				) : (
					<div className="absolute inset-0 flex items-center justify-center px-4 text-center text-xl md:text-3xl leading-tight tracking-[-.03em]">
						{event.title}
					</div>
				)}
			</div>
			<p className="mt-3 md:mt-4 text-base md:text-xl leading-tight tracking-[-.02em] text-pretty group-hover:underline underline-offset-4 decoration-1">
				{event.title}
			</p>
			<p className="mt-1.5 text-sm md:text-base leading-snug text-muted-foreground">
				{formatShortDate(event.date)}, {event.time}
				<br />
				{event.location}
			</p>
		</button>
	);
}

/** An upcoming event as a row of text, with its RSVP. */
function EventRow({
	event,
	onClick,
	...shown
}: {
	event: CCEvent;
	onClick: (title: HTMLElement) => void;
} & Omit<ComponentProps<"li">, "onClick">) {
	return (
		<li
			{...shown}
			className={cn(
				DATES,
				"grid-cols-[var(--dates)_1fr_auto] items-baseline border-t border-border pt-3 pb-4",
			)}
		>
			<span className="text-base tracking-[-.02em] lg:text-lg">
				{formatShortDate(event.date)}
			</span>
			<button
				type="button"
				onClick={(e) => onClick(e.currentTarget)}
				className="col-span-2 cursor-pointer text-left text-2xl leading-[1.08] tracking-[-.035em] text-pretty underline-offset-4 decoration-1 hover:underline min-[700px]:col-span-1"
			>
				{event.title}
			</button>
			<p className="col-start-2 mt-1.5 text-base leading-snug text-muted-foreground">
				{event.time}, {event.location}
			</p>
			<div className="col-start-3 row-start-2 mt-1 -mb-1 self-center min-[700px]:row-span-2 min-[700px]:row-start-1 min-[700px]:my-0">
				<Rsvp event={event} />
			</div>
		</li>
	);
}

function EventDrawer({
	event,
	open,
	today,
	opener,
	onClose,
}: {
	event: CCEvent | null;
	open: boolean;
	today: string;
	opener: RefObject<HTMLElement | null>;
	onClose: () => void;
}) {
	return (
		<Sheet open={open} onOpenChange={(next) => !next && onClose()}>
			<Dialog.Portal>
				<SheetOverlay className="bg-foreground/50 duration-200" />
				<Dialog.Content
					aria-describedby={undefined}
					onCloseAutoFocus={(e) => {
						e.preventDefault();
						opener.current?.focus();
					}}
					className="fixed right-0 top-0 h-full w-full sm:w-[500px] z-(--z-modal) flex flex-col overflow-hidden border-l border-border bg-popover outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=open]:duration-300 data-[state=open]:ease-out data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=closed]:duration-200"
				>
					{event && (
						<>
							<div className="shrink-0 flex items-center justify-between px-6 py-5 border-b border-border">
								<span className="text-muted-foreground text-base">
									Event details
								</span>
								<SheetClose
									aria-label="Close"
									className="p-2 rounded-full hover:bg-foreground/10 transition-colors text-muted-foreground hover:text-foreground"
								>
									<X className="w-5 h-5" />
								</SheetClose>
							</div>

							<div className="flex-1 overflow-y-auto">
								{event.gallery && event.gallery.length > 0 ? (
									<div className="grid grid-cols-2 gap-1">
										{event.gallery.map((src, i) => (
											<img
												key={src}
												src={src}
												alt={`${event.title} (${i + 1})`}
												loading={i === 0 ? undefined : "lazy"}
												className={`w-full h-full object-cover aspect-square ${
													i === 0 ? "col-span-2 aspect-video" : ""
												}`}
											/>
										))}
									</div>
								) : (
									event.image && (
										<div>
											<img
												src={event.image}
												alt={event.title}
												className="w-full h-auto"
											/>
										</div>
									)
								)}

								<div className="p-6 flex flex-col gap-6">
									<div>
										<Dialog.Title className="text-foreground text-3xl md:text-4xl leading-[1.05] tracking-[-.035em] text-pretty">
											{event.title}
										</Dialog.Title>
										{event.hosts && event.hosts.length > 0 && (
											<p className="text-muted-foreground text-base mt-3">
												Hosted by {event.hosts.map((h) => h.name).join(", ")}
											</p>
										)}
									</div>

									<div className="flex flex-col gap-4">
										<div className="flex items-start gap-3">
											<CalendarDays className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
											<div>
												<p className="text-foreground text-base">
													{formatLongDate(event.date)}
												</p>
												<p className="text-muted-foreground text-base">
													{event.time}
													{event.endTime ? ` – ${event.endTime}` : ""}
												</p>
											</div>
										</div>
										<div className="flex items-start gap-3">
											<MapPin className="w-5 h-5 text-muted-foreground mt-0.5 shrink-0" />
											<div>
												<p className="text-foreground text-base">
													{event.location}
												</p>
												{event.address && (
													<p className="text-muted-foreground text-sm mt-0.5">
														{event.address}
													</p>
												)}
											</div>
										</div>
									</div>

									{event.description && (
										<div>
											<p className="text-muted-foreground text-base mb-2">
												About
											</p>
											<p className="text-foreground/80 text-base leading-relaxed whitespace-pre-line">
												{event.description}
											</p>
										</div>
									)}

									{isUpcoming(event, today) && (
										<div className="pt-2">
											{event.rsvpUrl ? (
												<RsvpButton href={event.rsvpUrl} />
											) : (
												<p className="text-muted-foreground text-base text-center">
													By invitation only
												</p>
											)}
										</div>
									)}
								</div>
							</div>
						</>
					)}
				</Dialog.Content>
			</Dialog.Portal>
		</Sheet>
	);
}

export function Events() {
	const [selectedEvent, setSelectedEvent] = useState<CCEvent | null>(null);
	const [open, setOpen] = useState(false);
	const opener = useRef<HTMLElement | null>(null);
	const more = useRef<HTMLHeadingElement>(null);
	const { today, until, after } = useListing();

	const untilLast = until(upcoming.at(-1)?.date);
	const whileMore = until(later.at(-1)?.waits);

	const select = (event: CCEvent, tile: HTMLElement) => {
		opener.current = tile;
		setSelectedEvent(event);
		setOpen(true);
	};

	return (
		<div className="relative">
			<Navbar />
			<main>
				{/* --room is the same as on Who we are, so the titles match. */}
				<section className="relative z-1 px-4 md:px-10 pt-3 md:pt-1 [--screen:var(--stable-vh,100svh)] [--room:calc(var(--screen)-68vw-82px)] min-[700px]:[--room:calc(var(--screen)-27vw-108px)]">
					<PageTitle>
						{/* A little smaller on the narrowest phones, to stay on one line. */}
						<span {...untilLast} className="max-[389px]:text-[13vw]">
							Upcoming events
						</span>
						<span {...after(upcoming.at(-1)?.date ?? "")}>Past events</span>
					</PageTitle>
					{/* The list ends in the painting's sky: over the bridge on wide
					    screens, and beside the tallest tower on the rest. */}
					<div
						{...untilLast}
						className="pt-5 xl:pt-7 -mb-[13.5vw] min-[700px]:-mb-[9vw] min-[700px]:min-h-[9vw] xl:-mb-[16vw] xl:min-h-[16vw]"
					>
						<ol className="soon xl:ml-[calc(58.2vw-2.5rem)]">
							{upcoming.map((event) => (
								<EventRow
									key={event.id}
									{...until(event.date)}
									event={event}
									onClick={(title) => select(event, title)}
								/>
							))}
						</ol>
						<div {...whileMore}>
							<div
								className={cn(
									DATES,
									"xl:ml-[calc(58.2vw-2.5rem)] grid-cols-[var(--dates)_1fr] pb-2",
								)}
							>
								<Link
									to="/rebrand/events"
									hash="more-upcoming"
									// The router scrolls to it, but leaves the focus here.
									onClick={() => more.current?.focus({ preventScroll: true })}
									className="link-static col-start-2 -mt-1 inline-flex w-fit items-center gap-1 py-2.5 underline-offset-4 hover:underline"
								>
									See more <span className="sr-only">upcoming events</span>
									<ArrowDown size={18} aria-hidden="true" />
								</Link>
							</div>
						</div>
					</div>
				</section>
				<Painting name="harbor" />
				<section
					{...whileMore}
					className="px-4 md:px-10 pt-8 md:pt-16 pb-6 md:pb-10 xl:grid xl:grid-cols-[calc(58.2vw-2.5rem)_1fr]"
				>
					<h2
						ref={more}
						id="more-upcoming"
						tabIndex={-1}
						className="mb-6 md:mb-10 scroll-mt-8 text-5xl md:text-7xl tracking-[-.045em] text-balance outline-none"
					>
						More upcoming events
					</h2>
					<ol className="xl:mt-3">
						{later.map(({ event, waits }) => (
							<EventRow
								key={event.id}
								{...until(waits)}
								event={event}
								onClick={(title) => select(event, title)}
							/>
						))}
					</ol>
				</section>
				<section className="px-4 md:px-10 pt-8 md:pt-16 pb-20 md:pb-32">
					<h2
						{...untilLast}
						className="mb-8 md:mb-12 text-5xl md:text-7xl tracking-[-.045em]"
					>
						Past events
					</h2>
					<div className="grid grid-cols-2 items-start lg:grid-cols-3 gap-x-3 md:gap-x-5 gap-y-10 md:gap-y-16">
						{past.map((event) => (
							<div key={event.id} {...after(event.date)}>
								<EventTile
									event={event}
									onClick={(tile) => select(event, tile)}
								/>
							</div>
						))}
					</div>
				</section>
				<InlineScript code={`(${listForToday})();`} />
			</main>

			<LogoMarquee label="Thank you to our partners" logos={PARTNERS} fade />

			<TwoCoastsFooter />

			<EventDrawer
				event={selectedEvent}
				open={open}
				today={today}
				opener={opener}
				onClose={() => setOpen(false)}
			/>
		</div>
	);
}
