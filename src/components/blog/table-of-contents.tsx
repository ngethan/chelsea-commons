import type { Heading } from "./post-body";

interface TableOfContentsProps {
	headings: Heading[];
}

export function TableOfContents({ headings }: TableOfContentsProps) {
	const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
		e.preventDefault();
		const element = document.getElementById(id);
		if (element) {
			const offsetTop =
				element.getBoundingClientRect().top + window.scrollY - 100;
			window.scrollTo({
				top: offsetTop,
				behavior: "smooth",
			});
		}
	};

	if (headings.length === 0) return null;

	return (
		<nav className="hidden md:block sticky top-10 self-start max-h-[80vh] max-w-60 overflow-y-auto">
			<ul className="space-y-2">
				{headings.map((heading) => (
					<li key={heading.id}>
						<a
							href={`#${heading.id}`}
							onClick={(e) => handleClick(e, heading.id)}
							className="block text-muted-foreground hover:text-foreground transition-colors duration-200"
						>
							{heading.text}
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
}
