import { createCallerFactory, createTRPCRouter } from "./init";
import { accessRouter } from "./routers/access";
import { aiRouter } from "./routers/ai";
import { applicationsRouter } from "./routers/applications";
import { authRouter } from "./routers/auth";
import { campaignsRouter } from "./routers/campaigns";
import { contactsRouter } from "./routers/contacts";
import { eventsRouter } from "./routers/events";
import { experiencesRouter } from "./routers/experiences";
import { integrationsRouter } from "./routers/integrations";
import { interactionsRouter } from "./routers/interactions";
import { linksRouter } from "./routers/links";
import { organizationsRouter } from "./routers/organizations";
import { postsRouter } from "./routers/posts";
import { searchRouter } from "./routers/search";
import { tagsRouter } from "./routers/tags";

const core = {
	auth: authRouter,
	access: accessRouter,
	contacts: contactsRouter,
	experiences: experiencesRouter,
	applications: applicationsRouter,
	organizations: organizationsRouter,
	posts: postsRouter,
	links: linksRouter,
	interactions: interactionsRouter,
	tags: tagsRouter,
	integrations: integrationsRouter,
	search: searchRouter,
};

export const appRouter = createTRPCRouter({
	...core,
	ai: aiRouter,
	campaigns: campaignsRouter,
	events: eventsRouter,
});

export type AppRouter = typeof appRouter;

export const createCoreCaller = createCallerFactory(createTRPCRouter(core));
