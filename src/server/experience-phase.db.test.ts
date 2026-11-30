import { db } from "@/db";
import {
	type ExperiencePhase,
	experiencePhase,
	thisMonth,
} from "@/lib/experience";
import { experiencePhaseSql } from "@/server/lists";
import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { describeDb } from "./test-db";

const HERE = "00000000-0000-4000-8000-000000000001";
const ELSEWHERE = "00000000-0000-4000-8000-000000000002";

function month(offset: number) {
	const [y, m] = thisMonth().split("-").map(Number);
	const at = new Date(Date.UTC(y, m - 1 + offset, 1));
	return at.toISOString().slice(0, 7);
}
const year = (offset: number) =>
	String(Number(thisMonth().slice(0, 4)) + offset);

type Case = {
	startOn: string | null;
	endOn: string | null;
	filed: string | null;
	phase: ExperiencePhase;
};

const CASES: Case[] = [
	{
		startOn: month(1),
		endOn: null,
		filed: HERE,
		phase: "incoming",
	},
	{
		startOn: year(1),
		endOn: year(1),
		filed: null,
		phase: "incoming",
	},
	{
		startOn: month(0),
		endOn: null,
		filed: null,
		phase: "current",
	},
	{ startOn: year(0), endOn: null, filed: null, phase: "current" },
	{
		startOn: month(-6),
		endOn: month(0),
		filed: null,
		phase: "current",
	},
	{
		startOn: year(-2),
		endOn: year(0),
		filed: null,
		phase: "current",
	},
	{
		startOn: month(-6),
		endOn: month(-1),
		filed: HERE,
		phase: "past",
	},
	{ startOn: null, endOn: year(-1), filed: HERE, phase: "past" },
	{
		startOn: null,
		endOn: month(2),
		filed: null,
		phase: "current",
	},
	{ startOn: null, endOn: null, filed: HERE, phase: "current" },
	{ startOn: null, endOn: null, filed: ELSEWHERE, phase: "past" },
	{ startOn: null, endOn: null, filed: null, phase: "past" },
];

describeDb("the phase of an experience entry", () => {
	it("is the same in SQL and in TypeScript", async () => {
		for (const c of CASES) {
			const { rows } = await db().execute(sql`
				select ${experiencePhaseSql} as phase
				from (values (${c.startOn}::text, ${c.endOn}::text, ${HERE}::uuid))
					as experience(start_on, end_on, organization_id),
				(values (${c.filed}::uuid, null::uuid))
					as contact(organization_id, university_id)`);
			const label = JSON.stringify(c);
			expect(rows[0]?.phase, label).toBe(c.phase);
			expect(experiencePhase(c, thisMonth()), label).toBe(
				c.startOn || c.endOn ? c.phase : null,
			);
		}
	});
});
