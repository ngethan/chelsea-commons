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
			// Nothing links to /rebrand, so the crawl below has to be told of it.
			pages: [{ path: "/" }, { path: "/rebrand" }],
			prerender: {
				enabled: true,
				filter: ({ path }: { path: string }) =>
					!path.startsWith("/admin") && !path.startsWith("/sign-in"),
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
