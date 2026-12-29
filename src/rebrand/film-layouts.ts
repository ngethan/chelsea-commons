/** Where the film hero's words go, and how they are set. ?layout= picks one. */
export type Layout = {
	/** Which end of the footage stays in view when it is too tall. */
	keep: "top" | "bottom";
	/** Around the words and the partners. */
	box: string;
	/** Around the headline and the intro. */
	words: string;
	h1: string;
	/** The headline's two halves. */
	ambition: string;
	company: string;
	intro: string;
	/** Around the two buttons, in the layouts that have them. */
	buttons?: string;
	/** Darkens the footage at least this much, evenly, for small words low down. */
	shade?: number;
	logos: string;
	pause: string;
};

const PAUSE =
	"right-1 md:right-7 bottom-[calc(var(--edge)+4.4rem)] md:bottom-[calc(var(--edge)+5.1rem)]";
/** Phones: the partners take less room, to leave the water to the words. */
const LOW = "phone:py-4 phone:[&_p]:mb-3 phone:[&_img]:h-5";
/** Desktop: partners in part of the width, so their ends fade out. */
const FADE =
	"md:[&_p+div]:[mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]";
const LOW_PAUSE = "phone:bottom-[calc(var(--edge)+2.2rem)]";
/** Partners as one thin line, with their label at its start on desktop. */
const LINE = `${LOW} md:flex md:items-center md:py-4! md:pr-20 md:[&_p]:mb-0 md:[&_p]:shrink-0 md:[&_img]:h-6 ${FADE}`;
const LINE_PAUSE = `right-1 md:right-7 bottom-[calc(var(--edge)+4.4rem)] md:bottom-[calc(var(--edge)+.6rem)] ${LOW_PAUSE}`;

export const LAYOUTS: Layout[] = [
	// 0. Large on the left, with the intro on the right.
	{
		keep: "top",
		box: "justify-between pt-[5.5rem] md:pt-[max(6.5rem,13svh)]",
		words:
			"px-4 md:px-10 pb-3 md:pb-[6svh] md:grid md:grid-cols-[1fr_minmax(17rem,27vw)] md:gap-10",
		h1: "font-medium text-[min(15vw,11svh)] md:text-[min(8vw,13.5svh)] tracking-[-.045em] leading-[.94] -ml-[.05em]",
		ambition: "block",
		company: "block",
		intro:
			"mt-5 md:mt-[.6vw] max-w-[24em] text-lg md:text-[clamp(1.125rem,1.65vw,2rem)] leading-[1.3] tracking-[-.015em]",
		logos: "",
		pause: PAUSE,
	},
	// 1. Movie title: one quiet line in the middle of the sky.
	{
		keep: "top",
		box: "justify-between pt-[24svh] md:pt-[25svh]",
		words: "px-4 md:px-10 text-center",
		h1: "whitespace-nowrap font-normal text-[min(8.7vw,5.6svh)] md:text-[clamp(2.75rem,min(4.8vw,8.6svh),6.75rem)] tracking-[-.04em] leading-none",
		ambition: "",
		company: "",
		intro:
			"mx-auto mt-4 md:mt-[2.4svh] max-w-[21em] md:max-w-[33em] text-[1.0625rem] md:text-[clamp(1.0625rem,1.25vw,1.5rem)] leading-[1.4] tracking-[-.01em] text-balance",
		logos: "[&_p]:text-center",
		pause: PAUSE,
	},
	// 2. Low and huge: right across the water, under the Statue.
	{
		keep: "bottom",
		box: "pt-[4.6rem] md:pt-[5.75rem]",
		words:
			"flex flex-1 flex-col-reverse justify-between px-4 md:px-10 md:pb-[1.4vw]",
		h1: "font-medium text-[min(15.4vw,9.5svh)] md:text-[min(calc((100vw-5rem)/9.72),17.6svh)] md:[@media(max-height:500px)]:text-[10svh] tracking-[-.045em] leading-[.92] md:leading-[.8] -ml-[.05em] md:whitespace-nowrap",
		ambition: "phone:block",
		company: "phone:block",
		intro:
			"max-w-[22em] text-[1.0625rem] md:text-[clamp(1.0625rem,1.25vw,1.5rem)] leading-[1.35] tracking-[-.01em]",
		logos: LINE,
		pause: LINE_PAUSE,
	},
	// 3. Quiet corner: one block at the lower left, with the partners beside it.
	{
		keep: "bottom",
		box: "justify-end md:grid md:grid-cols-[minmax(23rem,34vw)_1fr] md:items-end md:content-end",
		words: "px-4 phone:pb-2 md:pl-10 md:pr-0 md:pb-8",
		h1: "font-medium text-[min(10.6vw,6.6svh)] md:text-[clamp(2.75rem,min(4vw,7svh),5.5rem)] tracking-[-.04em] leading-[.98] -ml-[.04em]",
		ambition: "block",
		company: "block",
		intro:
			"mt-3 md:mt-4 max-w-[24em] text-[1.0625rem] md:text-[clamp(1.0625rem,1.2vw,1.5rem)] leading-[1.35] tracking-[-.01em]",
		logos: `${LOW} md:[&_img]:h-6 ${FADE}`,
		pause: `${PAUSE} ${LOW_PAUSE}`,
	},
	// 4. Split: a step down across the sky.
	{
		keep: "top",
		box: "justify-between pt-[17svh] md:pt-[max(6.25rem,12svh)]",
		words: "relative px-4 md:px-10",
		h1: "font-normal text-[12vw] md:text-[min(8.8vw,14.5svh)] tracking-[-.045em] leading-[.94]",
		ambition: "block -ml-[.05em]",
		company: "block text-right",
		// On phones it starts where "loves company" does, on desktop where "Ambition" does.
		intro:
			"mt-4 md:mt-0 phone:ml-auto phone:w-[67.5vw] md:absolute md:left-10 md:top-[calc(min(8.8vw,14.5svh)*.94+1.1vw)] md:w-[27vw] text-[1.0625rem] md:text-[clamp(1.0625rem,1.3vw,1.5rem)] leading-[1.35] tracking-[-.01em]",
		logos: "",
		pause: PAUSE,
	},
	// 5. The headline as a small line of capitals over a large intro, then two buttons.
	{
		keep: "bottom",
		box: "justify-end",
		words: "px-4 md:px-10 pb-2 md:pb-[2.2svh]",
		h1: "uppercase font-medium text-sm md:text-[clamp(.875rem,1.1vw,1.25rem)] tracking-[.05em] leading-none",
		ambition: "",
		company: "",
		intro:
			"mt-3.5 md:mt-[2svh] max-w-[20.5em] md:max-w-[17em] text-balance! font-medium text-[min(6.9vw,4svh)] md:text-[min(max(2.8vw,2rem),5svh)] leading-[1.13] tracking-[-.03em]",
		buttons: "mt-5 md:mt-[3.4svh]",
		shade: 0.23,
		logos: LINE,
		pause: LINE_PAUSE,
	},
	// 6. The same, with the capitals up under the site's name.
	{
		keep: "bottom",
		box: "pt-[5.25rem] md:pt-[7rem] [@media(max-height:500px)]:pt-[4.75rem]",
		words: "flex flex-1 flex-col px-4 md:px-10 pb-2 md:pb-[2.2svh]",
		h1: "uppercase font-medium text-base md:text-[clamp(1rem,1.5vw,1.75rem)] tracking-[.05em] leading-none",
		ambition: "",
		company: "",
		intro:
			"mt-auto max-w-[20.5em] text-balance! font-medium text-[min(6.9vw,4svh)] md:text-[min(max(3.7vw,2.1rem),6.4svh)] leading-[1.1] tracking-[-.035em]",
		buttons: "mt-5 md:mt-[3.4svh]",
		shade: 0.23,
		logos: LINE,
		pause: LINE_PAUSE,
	},
];
