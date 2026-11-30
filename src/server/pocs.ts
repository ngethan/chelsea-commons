import type { Db } from "@/db";
import { user } from "@/db/schema";

export async function resolvePocs(db: Db, values: string[]): Promise<string[]> {
	const wanted = [...new Set(values.map((v) => v.trim()).filter(Boolean))];
	if (wanted.length === 0) return [];
	const people = await db
		.select({ id: user.id, name: user.name, email: user.email })
		.from(user);
	const ids = new Set(people.map((p) => p.id));
	return [
		...new Set(
			wanted.map((v) => {
				if (ids.has(v)) return v;
				const needle = v.toLowerCase();
				const fits = people.filter((p) => {
					const name = p.name.toLowerCase();
					return (
						name === needle ||
						name.split(/\s+/)[0] === needle ||
						p.email.toLowerCase() === needle ||
						p.email.toLowerCase().split("@")[0] === needle
					);
				});
				return fits.length === 1 ? fits[0].id : v;
			}),
		),
	];
}
