import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

const COOKIE = "sidebar_state";

export const readSidebarOpen = createIsomorphicFn()
	.client(() => {
		const match = document.cookie.match(
			new RegExp(`(?:^|; )${COOKIE}=([^;]*)`),
		);
		return match ? match[1] !== "false" : true;
	})
	.server(() => getCookie(COOKIE) !== "false");
