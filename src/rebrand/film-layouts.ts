/** Where the film hero's words go, and how they are set. ?layout= picks one. */
export type Layout = {
	/** Which end of the footage stays in view when it is too tall. */
	keep: "top" | "bottom";
	/** Its own --at, in place of the footage's. */
	at?: string;
	/** Around the words and the partners. */
	box: string;
	/** Holds the two together, where they share a ground or a column. */
	group?: string;
	/** Around the headline and the intro. */
	words: string;
	h1: string;
	/** The headline's two halves. */
	ambition: string;
	company: string;
	intro: string;
	/** Around the two buttons, in the layouts that have them. */
	buttons?: string;
	/** Contact as plain words with an arrow. */
	plainContact?: true;
	/** Around the whole page: square corners reach the menu's button too. */
	page?: string;
	/** Darkens the footage at least this much, evenly, for small words low down. */
	shade?: number;
	logos: string;
	/** The partners stand still, in rows. */
	still?: true;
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

/* On the orbit clip the Statue starts at 52% of the film's width on desktop. On
   phones its torch and face are in the top half. Words keep out of both. */
export const LAYOUTS: Layout[] = [
	// 0. Large on the left, with the intro on the right.
	{
		keep: "top",
		box: "justify-between pt-[5.5rem] md:pt-[max(6.5rem,13svh)]",
		words:
			"px-4 md:px-10 pb-3 md:pb-[6svh] phone:mt-auto md:pr-[27vw] md:grid md:grid-cols-[1fr_21.5vw] md:gap-10",
		h1: "md:whitespace-nowrap font-medium text-[min(15vw,11svh)] md:text-[min(8vw,13.5svh)] tracking-[-.045em] leading-[.94] -ml-[.05em]",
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
		words: "phone:mt-auto px-4 md:pl-10 md:pr-0 md:w-[60vw] text-center",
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
			"flex flex-1 flex-col-reverse justify-between phone:flex-col phone:justify-end px-4 md:px-10 md:pb-[1.4vw]",
		h1: "font-medium text-[min(15.4vw,9.5svh)] md:text-[min(7.7vw,17.6svh)] md:[@media(max-height:500px)]:text-[10svh] tracking-[-.045em] leading-[.92] -ml-[.05em] whitespace-nowrap",
		ambition: "block",
		company: "block",
		intro:
			"max-w-[22em] phone:mt-3 text-[1.0625rem] md:text-[clamp(1.0625rem,1.25vw,1.5rem)] leading-[1.35] tracking-[-.01em]",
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
		words: "phone:mt-auto px-4 md:pl-10 md:pr-0 md:w-[62vw]",
		h1: "font-normal text-[12vw] md:text-[min(7vw,14.5svh)] tracking-[-.045em] leading-[.94]",
		ambition: "block -ml-[.05em]",
		company: "block text-right",
		// It starts where "loves company" does.
		intro:
			"mt-4 ml-auto w-[67.5vw] md:w-[min(39.5vw,82svh)] text-[1.0625rem] md:text-[clamp(1.0625rem,1.3vw,1.5rem)] leading-[1.35] tracking-[-.01em]",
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
		box: "pt-[5.25rem] md:pt-[max(7rem,18svh)] [@media(max-height:500px)]:pt-[4.75rem]",
		words: "flex flex-1 flex-col px-4 md:px-10 pb-2 md:pb-[2.2svh]",
		h1: "uppercase font-medium text-base md:text-[clamp(1rem,1.5vw,1.75rem)] tracking-[.05em] leading-none phone:leading-[1.2]",
		ambition: "phone:block",
		company: "",
		intro:
			"mt-auto max-w-[20.5em] md:max-w-[17em] text-balance! font-medium text-[min(6.9vw,4svh)] md:text-[min(max(3.1vw,2rem),6svh)] leading-[1.1] tracking-[-.035em]",
		buttons: "mt-5 md:mt-[3.4svh]",
		shade: 0.23,
		logos: LINE,
		pause: LINE_PAUSE,
	},
	// 7. Bottom bar: the words on a dark bar of their own, and nothing on the film.
	{
		keep: "top",
		box: "justify-end",
		group: "bg-[#14131b] -mb-(--edge) pb-(--edge)",
		words:
			"px-4 md:px-10 pt-5 md:pt-7 md:grid md:grid-cols-[1fr_auto] md:gap-x-16",
		h1: "uppercase font-medium text-[.8125rem] md:text-sm tracking-[.05em] leading-none",
		ambition: "",
		company: "",
		intro:
			"mt-3 md:col-start-1 max-w-[31em] font-medium text-[1.375rem] md:text-[clamp(1.375rem,2vw,2.25rem)] leading-[1.2] tracking-[-.025em]",
		buttons:
			"mt-5 md:mt-0 md:col-start-2 md:row-start-1 md:row-span-2 self-end",
		logos: LINE,
		pause: LINE_PAUSE,
	},
	// 8. The headline leads, a word to a line, down the open water.
	{
		keep: "bottom",
		box: "justify-end",
		words: "px-4 md:px-10 pb-2 md:pb-[2svh]",
		h1: "w-min font-medium text-[min(16vw,7.5svh)] md:text-[min(10vw,16.5svh)] md:[@media(max-height:500px)]:text-[10.5svh] tracking-[-.05em] leading-[.86] -ml-[.05em]",
		ambition: "",
		company: "",
		intro:
			"mt-4 md:mt-[3svh] max-w-[25em] text-[1.0625rem] md:text-[clamp(1.0625rem,1.35vw,1.625rem)] leading-[1.35] tracking-[-.01em]",
		buttons: "mt-4 md:mt-[2.8svh]",
		logos: LINE,
		pause: LINE_PAUSE,
	},
	// 9. Corners: something small in each, and the Statue between them.
	{
		keep: "bottom",
		// As far left as the film goes, to clear the lower right corner.
		at: "md:[--at:min(0px,max(100cqw-177.7cqh,100cqw-146cqh-20rem))] phone:[--at:50%]",
		box: "pt-[4.75rem] md:pt-[5.5rem]",
		group: "flex flex-1 flex-col",
		words: "relative flex flex-1 flex-col px-4 md:px-10 pb-2 md:pb-4",
		h1: "font-normal text-lg md:text-[clamp(1.125rem,1.5vw,1.75rem)] tracking-[-.02em] leading-[1.15]",
		ambition: "block",
		company: "block",
		intro:
			"mt-auto w-[17em] md:w-[min(19em,23vw)] text-base md:text-[clamp(1rem,1.15vw,1.375rem)] leading-[1.35] tracking-[-.01em]",
		buttons:
			"phone:mt-4 phone:items-center md:absolute md:right-10 md:bottom-4 md:flex-col md:items-end lg:flex-row lg:items-center",
		plainContact: true,
		logos: LINE,
		pause: LINE_PAUSE,
	},
	// 10. A tall column down the left side, with everything in it.
	{
		keep: "bottom",
		box: "",
		group:
			"flex h-[calc(100%+var(--edge))] flex-col pb-(--edge) md:w-[clamp(20rem,27vw,34rem)] md:border-r border-white/45",
		words:
			"flex flex-1 flex-col px-4 md:pl-10 md:pr-8 pt-[5.25rem] md:pt-[6.5rem] [@media(max-height:500px)]:pt-[4.25rem]",
		h1: "uppercase font-medium text-sm md:text-[clamp(.875rem,1.05vw,1.125rem)] tracking-[.05em] leading-[1.3]",
		ambition: "phone:block",
		company: "",
		intro:
			"mt-auto md:my-auto text-balance! text-[1.25rem] md:text-[min(clamp(1.375rem,1.95vw,2.375rem),3.6svh)] leading-[1.25] tracking-[-.02em]",
		buttons: "flex-col mt-5 md:mt-0",
		logos: `${LOW} md:py-6! md:[&_p]:mb-4 md:[&_img]:h-5 md:[&_a]:mx-5 ${FADE}`,
		pause: `phone:right-1 md:left-[calc(clamp(20rem,27vw,34rem)-3.25rem)] bottom-[calc(var(--edge)+5.55rem)] ${LOW_PAUSE}`,
	},
	// 11. A film poster: title, one line, then the partners as its credits.
	{
		keep: "bottom",
		box: "justify-end",
		group: "md:w-[54vw] text-center",
		words: "px-4 md:pl-10 md:pr-0",
		h1: "uppercase font-normal text-[6.3vw] md:text-[min(3.2vw,6.4svh)] tracking-[.3em] -mr-[.3em] leading-[1.35] whitespace-nowrap",
		ambition: "block",
		company: "block",
		intro:
			"mx-auto mt-3 md:mt-[2svh] max-w-[31em] text-balance! text-[.9375rem] md:text-[clamp(1rem,1.15vw,1.375rem)] leading-[1.45]",
		buttons: "justify-center mt-4 md:mt-[2.8svh]",
		logos:
			"py-4! md:pt-[3svh]! md:pb-6! [@media(max-height:500px)]:pb-2! md:pl-10 [&_p]:px-0 [&_p]:mb-2.5 [&_p]:text-[.6875rem] [&_img]:h-3.5 md:[&_img]:h-4 [@media(max-height:500px)]:[&_img]:h-3! [&_a]:mx-0",
		still: true,
		pause:
			"right-1 md:right-7 bottom-[calc(var(--edge)+.6rem)] phone:bottom-[calc(var(--edge)+5.5rem)]",
	},
	// 12. After the old black site: an italic serif, centered, and square buttons.
	{
		keep: "bottom",
		box: "",
		group: "flex flex-1 flex-col",
		words:
			"mt-auto md:my-auto px-4 pb-2 md:pb-0 md:pt-[4rem] md:pl-10 md:pr-0 md:w-[54vw] text-center",
		h1: "font-[Playfair_Display] italic font-normal text-[min(12vw,7svh)] md:text-[min(5.4vw,10svh)] tracking-[-.015em] leading-[1.12]",
		ambition: "block",
		company: "block",
		intro:
			"mx-auto mt-3 md:mt-[2.4svh] max-w-[29em] text-balance! text-base md:text-[clamp(1.0625rem,1.25vw,1.5rem)] leading-[1.5] tracking-[-.01em]",
		buttons:
			"justify-center uppercase phone:text-sm max-[340px]:gap-2 mt-5 md:mt-[3.4svh]",
		page: "[--corner:0px]",
		logos: LINE,
		pause: LINE_PAUSE,
	},
];
