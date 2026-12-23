import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { RsvpButton } from "./RsvpButton";

export function Navbar({ className }: { className?: string }) {
	return (
		<header
			className={cn(
				"flex items-center justify-between px-4 md:px-10 py-5 md:py-7 text-foreground",
				className,
			)}
		>
			<Link
				to="/"
				className="whitespace-nowrap text-[clamp(15px,4.65vw,20px)] md:text-[26px] leading-none tracking-[-.04em]"
			>
				Chelsea Commons
			</Link>
			<nav
				aria-label="Main"
				className="flex gap-2.5 max-[375px]:gap-2 max-[375px]:text-[13px] md:gap-8 items-center text-sm md:text-base tracking-tight whitespace-nowrap"
			>
				<Link
					className="hover:underline aria-[current=page]:underline underline-offset-4"
					to="/about"
				>
					Who we are
				</Link>
				<Link
					className="hover:underline aria-[current=page]:underline underline-offset-4"
					to="/events"
				>
					Events
				</Link>
				<RsvpButton />
			</nav>
		</header>
	);
}
