import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, MapPin, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { type RefObject, useRef, useState } from "react";
import { LogoMarquee, PARTNERS } from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { NextRow } from "../components/NextRow";
import { Painting } from "../components/Painting";
import { RsvpButton } from "../components/RsvpButton";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { Sheet, SheetClose, SheetOverlay } from "../components/ui/sheet";
import {
	type CCEvent,
	getDisplayEvents,
	isUpcoming,
	shortDate,
	todayInNewYork,
	useToday,
} from "../lib/lumaEvents";
import { knock } from "../lib/stamp";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/events")({
	// Rendered on request, not at build time, so "upcoming" is right in the page
	// itself and not only once scripts run. An hour is as stale as it gets.
	loader: () => ({ today: todayInNewYork() }),
	headers: () => ({
		"cache-control": "public, max-age=0, s-maxage=3600",
	}),
	head: () =>
		buildSeoTags({
			title: "Events - Chelsea Commons",
			description: "Dinners, mixers, and events hosted by Chelsea Commons.",
			path: "/events",
		}),
	component: Events,
});

// Sachin's blurb. Write it between the quotes and it appears at the top of the
// page. While it is empty, nothing shows.
const EVENTS_BLURB: string = "";

function formatLongDate(dateStr: string): string {
	const [y, m, day] = dateStr.split("-").map(Number);
	const d = new Date(y, m - 1, day);
	return d.toLocaleDateString("en-US", {
		weekday: "long",
		month: "long",
		day: "numeric",
	});
}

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
				{shortDate(event.date)}, {event.time}
				<br />
				{event.location}
			</p>
		</button>
	);
}

function Section({
	title,
	events,
	onSelect,
}: {
	title: string;
	events: CCEvent[];
	onSelect: (e: CCEvent, tile: HTMLElement) => void;
}) {
	if (events.length === 0) return null;

	return (
		<section className="border-border px-4 md:px-10 pt-6 md:pt-8 pb-20 md:pb-32 [section+&]:border-t [section+&]:pt-10 md:[section+&]:pt-16">
			<h2 className="mb-8 md:mb-12 text-5xl md:text-7xl tracking-[-.045em]">
				{title}
			</h2>
			<div className="grid grid-cols-2 items-start lg:grid-cols-3 gap-x-3 md:gap-x-5 gap-y-10 md:gap-y-16">
				{events.map((event) => (
					<EventTile
						key={event.id}
						event={event}
						onClick={(tile) => onSelect(event, tile)}
					/>
				))}
			</div>
		</section>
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
										<img
											src={event.image}
											alt={event.title}
											className="w-full h-auto"
										/>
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

function Events() {
	const [selectedEvent, setSelectedEvent] = useState<CCEvent | null>(null);
	const [open, setOpen] = useState(false);
	const opener = useRef<HTMLElement | null>(null);
	const today = useToday(Route.useLoaderData().today);
	const allEvents = getDisplayEvents();

	const upcoming = allEvents
		.filter((e) => isUpcoming(e, today))
		.sort((a, b) => a.date.localeCompare(b.date));
	const past = allEvents
		.filter((e) => !isUpcoming(e, today))
		.sort((a, b) => b.date.localeCompare(a.date));
	const select = (event: CCEvent, tile: HTMLElement) => {
		knock();
		opener.current = tile;
		setSelectedEvent(event);
		setOpen(true);
	};

	return (
		<div className="relative">
			<Navbar />
			<main>
				<h1 className="sr-only">Events</h1>
				<Painting name="harbor" />
				{EVENTS_BLURB && (
					<p className="px-4 md:px-10 pt-6 md:pt-8 pb-8 md:pb-14 max-w-[30em] text-xl md:text-3xl leading-[1.2] tracking-[-.02em] text-pretty">
						{EVENTS_BLURB}
					</p>
				)}
				<Section title="Upcoming events" events={upcoming} onSelect={select} />
				{upcoming.length === 0 && (
					<div className="px-4 md:px-10 pt-6 md:pt-8 pb-16 md:pb-28">
						<NextRow className="border-b" />
					</div>
				)}
				<Section title="Past events" events={past} onSelect={select} />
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
