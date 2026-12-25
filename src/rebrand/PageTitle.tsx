import { cn } from "@/lib/utils";

/** The one heavier line on a page. Everything under it is regular weight. */
export function PageTitle({
	className,
	children,
}: {
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<h1
			className={cn(
				"font-medium text-[clamp(3.25rem,min(13vw,var(--room,100svh)*.29),9.5rem)] leading-[.94] tracking-[-.045em] text-balance text-foreground",
				className,
			)}
		>
			{children}
		</h1>
	);
}
