import { emailAddress, optionalEmailAddress } from "@/lib/email";
import { linkedinValue } from "@/lib/linkedin";
import { optionalPhone } from "@/lib/phone";
import { SEGMENTS } from "@/lib/segment";
import { CONTACT_STATUSES } from "@/lib/status";
import { z } from "zod";

const optionalText = z
	.string()
	.trim()
	.nullish()
	.transform((v) => v || null);

const names = z.array(z.string().trim().min(1));

export const contactFields = z.object({
	name: optionalText,
	email: optionalEmailAddress,
	alternateEmails: z.array(emailAddress),
	phone: optionalPhone,
	status: z.enum(CONTACT_STATUSES),
	segment: z.enum(SEGMENTS),
	linkedinUrl: optionalText.transform(linkedinValue),
	tags: names,
	pocs: names,
	notes: optionalText,
});

export const contactPatch = contactFields.partial();
