import text from "./manifesto.txt?raw";

/** The words are in manifesto.txt, with an empty line between paragraphs. */
export function Manifesto() {
	return (
		<section className="px-4 md:px-10 pt-16 md:pt-28 pb-10 md:pb-16">
			<div className="flex flex-col gap-[1.1em] max-w-[29em] lg:ml-[41.5%] text-[clamp(1.25rem,1.75vw,2rem)] leading-[1.42] tracking-[-.012em] text-pretty">
				{text
					.trim()
					.split(/\n\s*\n/)
					.map((paragraph) => (
						<p key={paragraph}>{paragraph}</p>
					))}
			</div>
		</section>
	);
}
