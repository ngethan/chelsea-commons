import { cn } from "@/lib/utils";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Dialog } from "radix-ui";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { RsvpButton } from "./RsvpButton";
import { SoundToggle } from "./SoundToggle";
import { Opening } from "./opening/Opening";

declare module "@tanstack/react-router" {
	interface HistoryState {
		menu?: boolean;
	}
}

const LINKS = [
	{ to: "/about", label: "Who we are" },
	{ to: "/events", label: "Events" },
] as const;

const barClass =
	"flex items-center justify-between px-4 md:px-10 py-5 md:py-7 text-foreground";
const navClass =
	"flex flex-wrap justify-end gap-2.5 max-[375px]:gap-2 max-[375px]:text-[13px] md:gap-8 items-center text-sm md:text-base tracking-tight whitespace-nowrap";
// 44px to tap, without making the bar taller. The lines end on the page's edge.
const controlClass = "grid size-11 place-items-center -my-px -ml-1.5 -mr-3";

function Name(props: {
	replace?: boolean;
	onClick?: (e: MouseEvent) => void;
}) {
	return (
		<Link
			to="/"
			{...props}
			className="py-4 -my-4 whitespace-nowrap text-[clamp(15px,4.65vw,20px)] md:text-[26px] leading-none tracking-[-.04em]"
		>
			Chelsea Commons
		</Link>
	);
}

/** The buttons that stay in the bar on every screen, menu open or closed. */
function Actions() {
	return <RsvpButton />;
}

function Lines({ d }: { d: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 20 20"
			className="size-5"
			stroke="currentColor"
			strokeWidth="1.5"
		>
			<path d={d} />
		</svg>
	);
}

/** Phones only. Its open state is a history entry, so going back closes it. */
function Menu() {
	const router = useRouter();
	const inHistory = useRouterState({ select: (s) => !!s.location.state.menu });
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	const close = useRef<HTMLButtonElement>(null);
	// A new page takes the menu's place in history. This page just closes it.
	const choose = (to: string) => ({
		replace: true,
		onClick: (e: MouseEvent) => {
			if (router.state.location.pathname !== to) return;
			e.preventDefault();
			router.history.back();
		},
	});
	return (
		<Dialog.Root
			open={mounted && inHistory}
			onOpenChange={(open) => {
				if (!open) return router.history.back();
				router.navigate({
					to: ".",
					search: true,
					state: (prev) => ({ ...prev, menu: true }),
					resetScroll: false,
				});
			}}
		>
			<Dialog.Trigger
				aria-label="Menu"
				className={cn(controlClass, "sm:hidden noscript:hidden")}
			>
				<Lines d="M0 7h20M0 13h20" />
			</Dialog.Trigger>
			<Dialog.Portal>
				{/* Locks the page behind. */}
				<Dialog.Overlay className="fixed inset-0 z-(--z-modal)" />
				<Dialog.Content
					aria-describedby={undefined}
					onOpenAutoFocus={(e) => {
						e.preventDefault();
						close.current?.focus();
					}}
					className="fixed inset-0 z-(--z-modal) overflow-y-auto bg-white text-foreground outline-none duration-200 ease-out motion-safe:data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-safe:data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-150"
				>
					<Dialog.Title className="sr-only">Menu</Dialog.Title>
					<div className={barClass}>
						<Name {...choose("/")} />
						<div className={navClass}>
							<Actions />
							<Dialog.Close
								ref={close}
								aria-label="Close menu"
								className={controlClass}
							>
								<Lines d="M4 4 16 16M4 16 16 4" />
							</Dialog.Close>
						</div>
					</div>
					<nav
						aria-label="Main"
						className="flex flex-col items-start gap-2 px-4 md:px-10 pt-8 pb-10 text-5xl tracking-[-.045em] duration-300 ease-out motion-safe:animate-in slide-in-from-top-2"
					>
						{LINKS.map(({ to, label }) => (
							<Link
								key={to}
								to={to}
								{...choose(to)}
								className="py-2 underline-offset-8 decoration-2 aria-[current=page]:underline"
							>
								{label}
							</Link>
						))}
						<SoundToggle words className="mt-6 text-lg tracking-tight" />
					</nav>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

export function Navbar({ className }: { className?: string }) {
	return (
		<>
			<header className={cn(barClass, className)}>
				<Name />
				<nav aria-label="Main" className={navClass}>
					{LINKS.map(({ to, label }) => (
						<Link
							key={to}
							// Without scripts the menu can't open, so the links stay in the bar.
							className="max-sm:hidden noscript:inline hover:underline aria-[current=page]:underline underline-offset-4"
							to={to}
						>
							{label}
						</Link>
					))}
					<SoundToggle className="max-sm:hidden -mx-2 md:-mx-5" />
					<Actions />
					<Menu />
				</nav>
			</header>
			{/* Here rather than in the root, so it starts once the page is live. */}
			<Opening />
		</>
	);
}
