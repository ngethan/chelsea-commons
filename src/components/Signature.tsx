// Photo id, description, crop width and height, then landscape and portrait positions.
const photos = [
	[
		15,
		"Friends on the rooftop",
		342,
		212,
		"translate(220 174) rotate(-6)",
		"translate(121 99) rotate(-6) scale(.62)",
	],
	[1, "Poker night", 111, 144, "translate(103 393) rotate(6)", null],
	[
		33,
		"Friends at the rooftop social",
		236,
		92,
		"translate(247 565) rotate(5)",
		"translate(304 57) rotate(7) scale(.51)",
	],
	[
		7,
		"Laughing across the table",
		184,
		196,
		"translate(1166 157) rotate(7)",
		"translate(67 620) rotate(-5) scale(.5)",
	],
	[
		14,
		"Making pasta together",
		150,
		86,
		"translate(1320 327) rotate(-4)",
		null,
	],
	[
		10,
		"Boat party",
		367,
		215,
		"translate(1222 552) rotate(-5) scale(.93)",
		"translate(257 612) rotate(5) scale(.61)",
	],
] as const;

const loves =
	"M540 393 C622 359 661 269 630 275 C589 283 531 473 631 406 C651 388 660 354 651 362 C620 392 619 434 653 423 C688 412 702 337 664 353 C634 366 674 398 711 352 C700 412 698 457 746 378 C770 339 746 329 742 359 C734 415 833 352 801 344 C775 337 749 434 793 408 Q818 394 852 340 C850 368 887 400 844 411 C803 421 832 372 853 390 Q882 410 909 385";

function Drawing({ phone }: { phone: boolean }) {
	return (
		<svg
			aria-hidden="true"
			className={phone ? "portrait" : "landscape"}
			viewBox={phone ? "0 0 390 708" : "0 0 1440 740"}
			fill="none"
			stroke="#0652de"
			strokeWidth={phone ? 4.8 : 9}
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path
				className="thread"
				d={
					phone
						? "M111 365.5 C61 390 26 374 -55 374 H-400 M295.5 361.5 Q340 327 460 347 H800 M184 119 C240 171 283 108 261 87 C234 64 218 151 320 99 Q370 74 450 124 H800 M184 119 Q89 24 -42 132 H-400 M193 621 C66 527 158 493 141 579 Q130 641 -40 632 H-400 M193 621 Q282 684 434 557 H800"
						: "M540 393 C465 423 342 468 260 406 C118 301 462 308 232 516 C151 592 36 559 122 362 C189 207 374 249 285 185 Q212 132 -22 298 H-1800 M909 385 C973 336 1158 284 1191 214 C1247 96 968 218 1138 302 C1310 388 1466 183 1319 407 Q1204 583 1565 469 H3200"
				}
			/>
			<path
				className="verb"
				pathLength={1}
				strokeWidth={12}
				transform={phone ? "translate(-159 169) scale(.5)" : undefined}
				d={loves}
			/>
			{photos.map(([photo, , width, height, wide, tall], i) => {
				const position = phone ? tall : wide;
				return (
					position && (
						<g key={photo} transform={position}>
							<image
								className="gather"
								style={{ animationDelay: `${1630 + i * 52}ms` }}
								href={`/orbit/${photo}.webp`}
								x={-width / 2}
								y={-height / 2}
								width={width}
								height={height}
								preserveAspectRatio="xMidYMid slice"
							/>
						</g>
					)
				);
			})}
		</svg>
	);
}

export function Signature() {
	return (
		<div className="signature">
			<h1 className="absolute inset-0 font-medium text-center tracking-[-.055em] leading-none">
				<span>Ambition</span> <span className="sr-only">loves</span>{" "}
				<span>company</span>
			</h1>
			<Drawing phone={false} />
			<Drawing phone />
			<p className="sr-only">
				{photos.map(([id, description, , , , tall]) => (
					<span key={id} className={tall ? undefined : "landscape"}>
						{description}.{" "}
					</span>
				))}
			</p>
		</div>
	);
}
