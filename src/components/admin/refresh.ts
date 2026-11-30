import type { trpc } from "@/trpc/client";

export const refreshPeople = (utils: ReturnType<typeof trpc.useUtils>) =>
	Promise.all([
		utils.contacts.invalidate(),
		utils.organizations.invalidate(),
		utils.applications.invalidate(),
		utils.experiences.invalidate(),
	]);
