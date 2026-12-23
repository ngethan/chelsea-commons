import { ScrollVelocityRow } from "./ui/scroll-based-velocity";

type Logo = { name: string; logo: string; url: string };

export const MEMBER_COMPANIES: Logo[] = [
	{
		name: "Y Combinator",
		logo: "/assets/brands/yc-logo.svg",
		url: "https://ycombinator.com",
	},
	{
		name: "8VC",
		logo: "/assets/brands/8vc-logo.png",
		url: "https://8vc.com",
	},
	{
		name: "BlackRock",
		logo: "/assets/brands/blackrock-logo.png",
		url: "https://blackrock.com",
	},
	{
		name: "JPMorgan Chase",
		logo: "/assets/brands/jpmc-logo.png",
		url: "https://jpmorgan.com",
	},
	{
		name: "KPMG",
		logo: "/assets/brands/kpmg-logo.webp",
		url: "https://kpmg.com",
	},
	{
		name: "Ramp",
		logo: "/assets/brands/ramp-logo.png",
		url: "https://ramp.com",
	},
	{
		name: "Warp",
		logo: "/assets/brands/warp-logo.png",
		url: "https://www.joinwarp.com",
	},
	{
		name: "Scale AI",
		logo: "/assets/brands/scale-logo.webp",
		url: "https://scale.com",
	},
	{
		name: "Robinhood",
		logo: "/assets/brands/robinhood-logo.svg",
		url: "https://robinhood.com",
	},
	{
		name: "Figma",
		logo: "/assets/brands/figma-logo.png",
		url: "https://figma.com",
	},
	{
		name: "Nvidia",
		logo: "/assets/brands/nvidia-logo.png",
		url: "https://nvidia.com",
	},
	{
		name: "Teamworthy Ventures",
		logo: "/assets/brands/teamworthy-logo.png",
		url: "https://www.teamworthy.com",
	},
	{
		name: "Verition Fund Management",
		logo: "/assets/brands/verition-logo.webp",
		url: "https://www.verition.com",
	},
];

export const PARTNERS: Logo[] = [
	{
		name: "a16z",
		logo: "/assets/partners/a16z-logo.webp",
		url: "https://a16z.com",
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
	},
	{
		name: "Cursor",
		logo: "/assets/partners/cursor-logo.webp",
		url: "https://cursor.com",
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
	},
	{
		name: "General Catalyst",
		logo: "/assets/partners/generalcatalyst-logo.png",
		url: "https://generalcatalyst.com",
	},
	{
		name: "Lerer Hippeau",
		logo: "/assets/partners/lererhippeau-logo.png",
		url: "https://lererhippeau.com",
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
		name: "Pareto Holdings",
		logo: "/assets/partners/pareto-logo.png",
		url: "https://pareto20.com",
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
		name: "TQ Ventures",
		logo: "/assets/partners/tqventures-logo.png",
		url: "https://tqventures.com",
	},
	{
		name: "Z Fellows",
		logo: "/assets/partners/zfellows-logo.png",
		url: "https://zfellows.com",
	},
];

export function LogoMarquee({
	label,
	logos,
	landing = false,
	fade = false,
}: {
	label: string;
	logos: Logo[];
	landing?: boolean;
	fade?: boolean;
}) {
	return (
		<section
			className={
				landing
					? "border-t border-border py-10 md:py-14"
					: "border-t border-border py-12 md:py-16"
			}
		>
			<p
				className={
					landing
						? "mb-8 px-5 text-lg tracking-[-0.02em] md:px-12"
						: "mb-8 px-6 text-xs uppercase text-muted-foreground md:px-12"
				}
			>
				{label}
			</p>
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
				{logos.map((logo) => (
					<a
						key={logo.name}
						href={logo.url}
						target="_blank"
						rel="noopener noreferrer"
						className="group mx-6 md:mx-8 inline-flex items-center"
					>
						<img
							src={logo.logo}
							alt={logo.name}
							loading="lazy"
							decoding="async"
							className={`h-6 w-auto object-contain transition duration-200 md:h-7 ${
								landing
									? "grayscale contrast-150 group-hover:opacity-50"
									: "opacity-70 grayscale group-hover:opacity-100 group-hover:grayscale-0"
							}`}
						/>
					</a>
				))}
			</ScrollVelocityRow>
		</section>
	);
}
