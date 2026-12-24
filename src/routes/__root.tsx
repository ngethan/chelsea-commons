import { TanStackDevtools } from "@tanstack/react-devtools";
import type { QueryClient } from "@tanstack/react-query";
import {
	HeadContent,
	Outlet,
	Scripts,
	createRootRouteWithContext,
	useRouterState,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { MotionConfig } from "motion/react";
import type React from "react";
import type { makeVanillaClient } from "../trpc/client";

import { ADMIN_GROUND, isAdminPath } from "../lib/admin-theme";
import { homeDescription, siteConfig } from "../site-config";
import appCss from "../styles.css?url";

// Run before first paint so even a tap before hydration skips the opening.
const opening = `(() => {
 const root = document.documentElement;
 if (location.pathname.startsWith("/admin")) return;
 try {
  if (sessionStorage.getItem("home-signature")) return;
  sessionStorage.setItem("home-signature","1");
 } catch {}
 if (matchMedia("(prefers-reduced-motion: reduce)").matches || scrollY) return;
 root.setAttribute("data-signing","");
 const controller = new AbortController();
 function finish(){
  controller.abort();
  root.removeAttribute("data-signing");
 }
 for (const event of ["pointerdown","keydown","wheel","scroll","pagehide"]) {
  window.addEventListener(event,finish,{passive:true,signal:controller.signal});
 }
 setTimeout(finish, 2500);
})();`;

export type RouterContext = {
	queryClient: QueryClient;
	api: ReturnType<typeof makeVanillaClient>;
};

export const Route = createRootRouteWithContext<RouterContext>()({
	head: () => {
		return {
			meta: [
				{
					charSet: "utf-8",
				},
				{
					name: "viewport",
					content: "width=device-width, initial-scale=1, viewport-fit=cover",
				},
				{ title: siteConfig.name },
				{
					name: "application-name",
					content: siteConfig.shortName,
				},
				{
					name: "theme-color",
					content: siteConfig.themeColor,
				},
				{
					name: "apple-mobile-web-app-status-bar-style",
					content: "default",
				},
			],
			links: [
				{
					rel: "stylesheet",
					href: appCss,
				},
				{
					rel: "icon",
					type: "image/png",
					sizes: "16x16",
					href: "/favicon-16x16.png",
				},
				{
					rel: "icon",
					type: "image/png",
					sizes: "32x32",
					href: "/favicon-32x32.png",
				},
				{
					rel: "icon",
					href: "/favicon.ico",
				},
				{
					rel: "apple-touch-icon",
					sizes: "180x180",
					href: "/apple-touch-icon.png",
				},
				{
					rel: "manifest",
					href: "/site.webmanifest",
				},
			],
		};
	},

	shellComponent: RootDocument,
	component: RootComponent,
});

function RootComponent() {
	return (
		<MotionConfig reducedMotion="user">
			<Outlet />
		</MotionConfig>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const isBoardCapture = pathname.startsWith("/brand/board");
	const dark = isAdminPath(pathname);
	const ground = dark ? ADMIN_GROUND : siteConfig.themeColor;
	const structuredData = {
		"@context": "https://schema.org",
		"@type": "Organization",
		name: "Chelsea Commons",
		url: "https://chelseacommons.co",
		logo: "https://chelseacommons.co/og.png",
		description: homeDescription,
		address: {
			"@type": "PostalAddress",
			addressLocality: "New York",
			addressRegion: "NY",
			addressCountry: "US",
		},
		contactPoint: {
			"@type": "ContactPoint",
			email: "hey@chelseacommons.co",
			contactType: "General Inquiries",
		},
		sameAs: ["https://www.linkedin.com/company/the-chelsea-commons/"],
	};

	return (
		<html
			lang="en"
			className={dark ? "dark" : undefined}
			style={{ backgroundColor: ground }}
			// The script below sets --stable-vh here before React hydrates.
			suppressHydrationWarning
		>
			<head>
				<HeadContent />
				<SpeedInsights />
				<Analytics />
				<script
					type="application/ld+json"
					// biome-ignore lint/security/noDangerouslySetInnerHtml: Structured data for SEO
					dangerouslySetInnerHTML={{
						__html: JSON.stringify(structuredData),
					}}
				/>
			</head>
			<body style={{ backgroundColor: ground }}>
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: static viewport-height shim, no dynamic input
					dangerouslySetInnerHTML={{
						__html: `
							(function() {
								var width = window.innerWidth;
								function set() {
									var probe = document.createElement('div');
									probe.style.cssText = 'position:fixed;top:0;height:100svh;visibility:hidden;pointer-events:none;';
									document.body.appendChild(probe);
									var svh = probe.offsetHeight || Infinity;
									probe.remove();
									var h = Math.min(window.innerHeight, svh);
									document.documentElement.style.setProperty('--stable-vh', h + 'px');
								}
								set();
								window.addEventListener('resize', function() {
									if (window.innerWidth !== width) {
										width = window.innerWidth;
										set();
									}
								});
							})();
						`,
					}}
				/>
				{dark ? (
					<script
						// biome-ignore lint/security/noDangerouslySetInnerHtml: static admin loading screen
						dangerouslySetInnerHTML={{
							__html: `
							(function() {
								var loadingScreen = document.createElement('div');
								loadingScreen.id = 'loading-screen';
								loadingScreen.style.cssText = 'position:fixed;inset:0;background-color:${ground};z-index:var(--z-splash,80);transition:opacity 0.3s ease-out;pointer-events:none;';
								document.body.appendChild(loadingScreen);

								var dismissed = false;
								function dismiss() {
									if (dismissed) return;
									dismissed = true;
									loadingScreen.style.opacity = '0';
									setTimeout(function() {
										loadingScreen.remove();
									}, 300);
								}

								window.addEventListener('load', function() {
									setTimeout(dismiss, 100);
								});
								setTimeout(dismiss, 4000);
							})();
						`,
						}}
					/>
				) : (
					<>
						{/* biome-ignore lint/security/noDangerouslySetInnerHtml: static first-visit check */}
						<script dangerouslySetInnerHTML={{ __html: opening }} />
						<div className="welcome" aria-hidden="true">
							<div>
								<span>Chelsea</span> <span>Commons</span>
								<svg
									aria-hidden="true"
									viewBox="0 0 600 96"
									fill="none"
									stroke="#0652de"
									strokeWidth="8"
									strokeLinecap="round"
								>
									<path
										pathLength="1"
										d="M-15 39 C88 9 187 18 286 71 C339 103 368 -31 313 19 Q301 30 299 43 C257 -22 202 29 288 74 Q415 5 615 35"
									/>
								</svg>
							</div>
						</div>
					</>
				)}
				{children}
				{process.env.NODE_ENV === "development" && !isBoardCapture && (
					<TanStackDevtools
						config={{
							position: "bottom-left",
						}}
						plugins={[
							{
								name: "Tanstack Router",
								render: <TanStackRouterDevtoolsPanel />,
							},
						]}
					/>
				)}
				<Scripts />
			</body>
		</html>
	);
}
