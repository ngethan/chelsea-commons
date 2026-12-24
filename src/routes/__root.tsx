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
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: <explanation>
					dangerouslySetInnerHTML={{
						__html: `
							(function() {
								// The home page never waits: its photos arrive around the headline.
								if (location.pathname === '/') {
									// Hides the headline before it paints, so the opening can print it. The
									// timer brings it back if the opening never runs.
									try {
										if (!sessionStorage.opened && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
											document.documentElement.dataset.opening = 'ink';
											['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function(type) {
												addEventListener(type, function() { document.documentElement.dataset.hurry = ''; }, { once: true, passive: true });
											});
											setTimeout(function() {
												if (document.documentElement.dataset.opening === 'ink') delete document.documentElement.dataset.opening;
											}, 6000);
										}
									} catch (e) {}
									return;
								}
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
