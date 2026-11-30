import { z } from "zod";

export const emailAddress = z
	.string()
	.trim()
	.toLowerCase()
	.pipe(z.email("That is not an email address."));

export const optionalEmailAddress = z
	.string()
	.trim()
	.toLowerCase()
	.nullish()
	.transform((v) => v || null)
	.pipe(z.email("That is not an email address.").nullable());
