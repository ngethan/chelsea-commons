/** The line the home page is built around. */
export function Headline({ as: Tag = "h1" }: { as?: "h1" | "div" }) {
	return (
		<Tag className="relative pointer-events-none select-none font-medium text-center text-[min(17vw,8.5svh)] min-[700px]:text-[min(7.75vw,11.8svh)] tracking-[-.045em] leading-[.94]">
			<span data-word className="inline-block">
				Ambition
			</span>
			<br />
			<span data-word className="inline-block">
				loves
			</span>
			<span className="hidden min-[700px]:inline"> </span>
			<br className="min-[700px]:hidden" />
			<span data-word className="inline-block">
				company
			</span>
		</Tag>
	);
}
