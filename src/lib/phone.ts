import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { z } from "zod";

export function readPhone(text: string | null | undefined): string | null {
	const typed = text?.trim();
	if (!typed || !/\d/.test(typed)) return null;
	const parsed = parsePhoneNumberFromString(typed, "US");
	return parsed?.isValid() ? parsed.number : null;
}

export function formatPhone(e164: string | null | undefined): string {
	if (!e164) return "";
	const parsed = parsePhoneNumberFromString(e164);
	if (!parsed) return e164;
	return parsed.country === "US"
		? parsed.formatNational()
		: parsed.formatInternational();
}

export type PhonePair = {
	phone: string | null;
	phoneUnverified: string | null;
};
export type IncomingPhone = { e164: string | null; typed: string | null };

const NO_PHONE: PhonePair = { phone: null, phoneUnverified: null };

export const incomingPhone = (typed: string | null): IncomingPhone => ({
	e164: readPhone(typed),
	typed,
});

export function phonePatch(
	existing: PhonePair,
	incoming: IncomingPhone,
): Partial<PhonePair> {
	if (existing.phone) return {};
	if (incoming.e164) return { phone: incoming.e164, phoneUnverified: null };
	if (incoming.typed && !existing.phoneUnverified)
		return { phoneUnverified: incoming.typed };
	return {};
}

export const phonePair = (incoming: IncomingPhone): PhonePair => ({
	...NO_PHONE,
	...phonePatch(NO_PHONE, incoming),
});

export const formPhone = (e164: string | null): PhonePair => ({
	phone: e164,
	phoneUnverified: null,
});

export const PHONE_ERROR = "That is not a phone number.";

export const optionalPhone = z
	.string()
	.trim()
	.nullish()
	.transform((value, ctx) => {
		if (!value) return null;
		const e164 = readPhone(value);
		if (!e164) {
			ctx.addIssue({ code: "custom", message: PHONE_ERROR });
			return z.NEVER;
		}
		return e164;
	});
