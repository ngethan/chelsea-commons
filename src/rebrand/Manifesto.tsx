import { Fragment } from "react";
import text from "./manifesto.txt?raw";

/**
 * The words are in manifesto.txt, with an empty line between paragraphs. Lines
 * that start with "- " under a paragraph are its list.
 */
export function Manifesto() {
	return (
		<section className="px-4 md:px-10 text-[clamp(1.5rem,min(2.75vw,4.2svh),3.5rem)] leading-[1.22] tracking-[-.025em] text-pretty">
			{text
				.trim()
				.split(/\n\s*\n/)
				.map((block) => {
					const [paragraph, ...items] = block.split("\n- ");
					return (
						<Fragment key={paragraph}>
							<p className="max-w-[31em] not-first:mt-[.9em] first:[text-box-trim:trim-start] last:[text-box-trim:trim-end] only:[text-box-trim:trim-both] [text-box-edge:cap_alphabetic]">
								{paragraph}
							</p>
							{items.length > 0 && (
								<ul className="mt-[.3em] pl-[1em] list-disc">
									{items.map((item) => (
										<li key={item}>{item}</li>
									))}
								</ul>
							)}
						</Fragment>
					);
				})}
		</section>
	);
}
