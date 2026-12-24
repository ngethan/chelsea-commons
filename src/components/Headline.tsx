import { homeDescription } from "../site-config";

/** The headline and its one line. Everything about both is in this file. */
export function Headline() {
	return (
		<div
			data-headline
			className="relative pointer-events-none select-none text-center"
		>
			<h1 className="font-medium text-[min(46px,7svh)] leading-[.96] tracking-[-.045em] min-[700px]:text-[min(64px,7.6svh,7vw)]">
				Ambition
				<br />
				loves company
			</h1>
			<p className="mx-auto mt-4 max-w-[17em] text-[17px] leading-[1.25] tracking-[-.015em] text-balance min-[700px]:mt-5 min-[700px]:text-[21px]">
				{homeDescription}
			</p>
		</div>
	);
}
