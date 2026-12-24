import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import viteTsConfigPaths from "vite-tsconfig-paths";

const config = defineConfig({
	plugins: [
		viteTsConfigPaths({
			projects: ["./tsconfig.json"],
		}),
		tailwindcss(),
		tanstackStart({
			// Pages are found by following links from here. Home is where that starts by
			// default, but it is rendered on request, so it can't.
			pages: [{ path: "/about" }],
			prerender: {
				enabled: true,
				filter: ({ path }: { path: string }) =>
					!path.startsWith("/admin") &&
					!path.startsWith("/sign-in") &&
					// These two show today's upcoming events.
					path !== "/" &&
					path !== "/events",
				autoSubfolderIndex: true,
				concurrency: 14,
				crawlLinks: true,
				retryCount: 2,
				retryDelay: 1000,
				onSuccess: ({ page }) => {
					console.log(`Rendered ${page.path}!`);
				},
			},
		}),
		viteReact(),
		nitro({ config: { preset: "vercel" } }),
	],
	server: {
		allowedHosts: ["chelseacommons.co", "www.chelseacommons.co"],
	},
	ssr: {
		noExternal: ["katex", "streamdown"],
	},
});

export default config;
