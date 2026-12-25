import text from "./manifesto.txt?raw";

/** The words are in manifesto.txt, with an empty line between paragraphs. */
export function Manifesto() {
	return (
		<section className="px-4 md:px-10 text-[clamp(1.5rem,min(2.75vw,4.2svh),3.5rem)] leading-[1.22] tracking-[-.025em] text-pretty">
			{text
				.trim()
				.split(/\n\s*\n/)
				.map((paragraph) => (
					<p
						key={paragraph}
						className="max-w-[31em] not-first:mt-[.9em] first:[text-box-trim:trim-start] last:[text-box-trim:trim-end] only:[text-box-trim:trim-both] [text-box-edge:cap_alphabetic]"
					>
						{paragraph}
					</p>
				))}
		</section>
	);
}
