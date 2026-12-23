import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";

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
				<Link
					className="inline-flex items-center gap-1 rounded-full bg-foreground text-background px-3 max-[375px]:px-2.5 py-2 md:px-5 md:py-2.5 hover:bg-foreground/75"
					to="/rsvp"
					target="_blank"
					rel="noopener noreferrer"
				>
					RSVP
					<ArrowUpRight className="hidden min-[430px]:block size-4 md:size-5" />
				</Link>
			</nav>
		</header>
	);
}
