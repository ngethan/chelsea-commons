import { ScrollVelocityRow } from "./scroll-based-velocity";

type Logo = {
	name: string;
	logo: string;
	url: string;
	/** Has light parts inside dark ones, which a plain white copy would fill in. */
	inset?: boolean;
};

export const PARTNERS: Logo[] = [
	{
		name: "a16z",
		logo: "/assets/partners/a16z-logo.webp",
		url: "https://a16z.com",
	},
	{
		name: "Accel",
		logo: "/assets/partners/accel-logo.svg",
		url: "https://accel.com",
	},
	{
		name: "Amazon",
		logo: "/assets/partners/amazon-logo.png",
		url: "https://amazon.com",
	},
	{
		name: "BoxGroup",
		logo: "/assets/partners/boxgroup-logo.png",
		url: "https://boxgroup.com",
		inset: true,
	},
	{
		name: "Cursor",
		logo: "/assets/partners/cursor-logo.webp",
		url: "https://cursor.com",
		inset: true,
	},
	{
		name: "Deel",
		logo: "/assets/partners/deel-logo.svg",
		url: "https://deel.com",
	},
	{
		name: "Factory",
		logo: "/assets/partners/factory-logo.svg",
		url: "https://factory.ai",
	},
	{
		name: "Harvey AI",
		logo: "/assets/partners/harvey-logo.png",
		url: "https://harvey.ai",
	},
	{
		name: "First Round Capital",
		logo: "/assets/partners/firstround-logo.webp",
		url: "https://firstround.com",
		inset: true,
	},
	{
		name: "General Catalyst",
		logo: "/assets/partners/generalcatalyst-logo.png",
		url: "https://generalcatalyst.com",
	},
	{
		name: "Google",
		logo: "/assets/partners/google-logo.svg",
		url: "https://google.com",
	},
	{
		name: "M13",
		logo: "/assets/partners/m13-logo.png",
		url: "https://m13.co",
	},
	{
		name: "Menlo Ventures",
		logo: "/assets/partners/menloventures-logo.png",
		url: "https://menlovc.com",
	},
	{
		name: "Mercury",
		logo: "/assets/partners/mercury-logo.webp",
		url: "https://mercury.com",
	},
	{
		name: "OpenAI",
		logo: "/assets/partners/openai-logo.webp",
		url: "https://openai.com",
	},
	{
		name: "Ramp",
		logo: "/assets/partners/ramp-logo.png",
		url: "https://ramp.com",
	},
	{
		name: "Rho",
		logo: "/assets/partners/rho-logo.webp",
		url: "https://rho.co",
	},
	{
		name: "Stripe",
		logo: "/assets/partners/stripe-logo.svg",
		url: "https://stripe.com",
	},
];

export function LogoMarquee({
	label,
	logos,
	overlay = false,
	fade = false,
	white = false,
	still = false,
	className = "",
}: {
	label: string;
	logos: Logo[];
	overlay?: boolean;
	fade?: boolean;
	/** For dark film behind them. */
	white?: boolean;
	/** In rows, not running. */
	still?: boolean;
	className?: string;
}) {
	const row = logos.map(({ inset, ...logo }) => (
		<a
			key={logo.name}
			href={logo.url}
			draggable={false}
			target="_blank"
			rel="noopener noreferrer"
			className="group mx-6 md:mx-8 inline-flex items-center"
		>
			<img
				src={logo.logo}
				alt={logo.name}
				loading="lazy"
				decoding="async"
				className={`h-6 md:h-7 w-auto object-contain ${
					white
						? inset
							? "grayscale contrast-300 invert"
							: "brightness-0 invert"
						: "grayscale opacity-70 group-hover:grayscale-0 group-hover:opacity-100 transition duration-200"
				}`}
			/>
		</a>
	));
	return (
		<section
			className={`${
				overlay ? "py-6 md:py-8" : "border-t border-border py-12 md:py-16"
			} ${className}`}
		>
			<p
				className={`text-xs uppercase px-4 md:px-10 ${
					white ? "" : "text-muted-foreground"
				} ${overlay ? "mb-5" : "mb-8"}`}
			>
				{label}
			</p>
			{still ? (
				<div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
					{row}
				</div>
			) : (
				<ScrollVelocityRow
					baseVelocity={3}
					direction={-1}
					lockDirection
					className={
						fade
							? "[mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]"
							: undefined
					}
				>
					{row}
				</ScrollVelocityRow>
			)}
		</section>
	);
}
