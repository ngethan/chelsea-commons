import { SHEET_HEADERS } from "@/lib/guest-sheet";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { refreshAccessToken } from "./google";
import { createSheet, driveEmail, sheetAvailable, writeSheet } from "./sheets";

type Sent = { url: string; method?: string; headers: unknown; body: unknown };

function stub(...answers: [number, unknown][]) {
	const sent: Sent[] = [];
	const fetch = (async (url: string, init: RequestInit = {}) => {
		const body =
			init.body instanceof URLSearchParams
				? Object.fromEntries(init.body)
				: typeof init.body === "string"
					? JSON.parse(init.body)
					: init.body;
		sent.push({ url, method: init.method, headers: init.headers, body });
		const [status, json] = answers[sent.length - 1];
		return new Response(JSON.stringify(json), { status });
	}) as typeof globalThis.fetch;
	return { fetch, sent };
}

const auth = {
	authorization: "Bearer tok",
	"content-type": "application/json",
};

describe("createSheet", () => {
	it("makes one spreadsheet titled with the event, with the first tab's id fixed", async () => {
		const { fetch, sent } = stub([
			200,
			{ spreadsheetId: "abc", spreadsheetUrl: "https://docs.google.com/x" },
		]);
		expect(await createSheet({ fetch, token: "tok" }, "Omakase")).toEqual({
			spreadsheetId: "abc",
			spreadsheetUrl: "https://docs.google.com/x",
		});
		expect(sent).toEqual([
			{
				url: "https://sheets.googleapis.com/v4/spreadsheets",
				method: "POST",
				headers: auth,
				body: {
					properties: { title: "Omakase" },
					sheets: [{ properties: { sheetId: 0, title: "Sheet1" } }],
				},
			},
		]);
	});

	it("says what Google said when it refuses", async () => {
		const { fetch } = stub([403, { error: { message: "Insufficient scope" } }]);
		await expect(createSheet({ fetch, token: "tok" }, "x")).rejects.toThrow(
			"Google Sheets: Insufficient scope",
		);
	});
});

describe("writeSheet", () => {
	it("rewrites the whole tab and formats it in one batch", async () => {
		const { fetch, sent } = stub([200, {}], [200, { sheets: [{}] }], [200, {}]);
		const row = [
			"Ada",
			"Lovelace",
			"(212) 555-0100",
			"ada@example.test",
			"Cambridge",
			"Analytical",
			"Engineer",
			"https://www.linkedin.com/in/ada",
			"- one\n- two",
		];
		expect(await writeSheet({ fetch, token: "tok" }, "abc", [row])).toBe(true);
		expect(sent).toHaveLength(3);
		expect(sent[0].url).toBe(
			"https://sheets.googleapis.com/v4/spreadsheets/abc:batchUpdate",
		);
		expect(sent[0].method).toBe("POST");
		expect(sent[0].headers).toEqual(auth);

		const [grid, widths, last, cells] = (
			sent[0].body as { requests: Record<string, never>[] }
		).requests;
		expect(grid).toEqual({
			updateSheetProperties: {
				properties: {
					sheetId: 0,
					gridProperties: { frozenRowCount: 1, rowCount: 1000 },
				},
				fields: "gridProperties.frozenRowCount,gridProperties.rowCount",
			},
		});
		expect([widths, last]).toEqual([
			{
				updateDimensionProperties: {
					range: {
						sheetId: 0,
						dimension: "COLUMNS",
						startIndex: 0,
						endIndex: 8,
					},
					properties: { pixelSize: 100 },
					fields: "pixelSize",
				},
			},
			{
				updateDimensionProperties: {
					range: {
						sheetId: 0,
						dimension: "COLUMNS",
						startIndex: 8,
						endIndex: 9,
					},
					properties: { pixelSize: 891 },
					fields: "pixelSize",
				},
			},
		]);

		const update = (
			cells as unknown as {
				updateCells: {
					range: unknown;
					fields: string;
					rows: { values: Record<string, Record<string, unknown>>[] }[];
				};
			}
		).updateCells;
		expect(update.range).toEqual({ sheetId: 0 });
		expect(update.fields).toBe(
			"userEnteredValue,userEnteredFormat,textFormatRuns",
		);
		const [head, body] = update.rows.map((r) => r.values);
		expect(head.map((c) => c.userEnteredValue.stringValue)).toEqual([
			...SHEET_HEADERS,
		]);
		expect(head[0].userEnteredFormat).toMatchObject({
			textFormat: { bold: true },
		});
		expect(body.map((c) => c.userEnteredValue)).toEqual(
			row.map((stringValue) => ({ stringValue })),
		);
		expect(body[2].userEnteredFormat.numberFormat).toEqual({ type: "TEXT" });
		expect(body[7].textFormatRuns).toEqual([
			{
				startIndex: 0,
				format: { link: { uri: "https://www.linkedin.com/in/ada" } },
			},
		]);
		expect(body[8].userEnteredFormat.wrapStrategy).toBe("WRAP");
		expect(body[0].userEnteredFormat.wrapStrategy).toBeUndefined();
		expect(body[0].textFormatRuns).toBeUndefined();
	});

	it("turns the rows into a table, purple header and banded rows", async () => {
		const { fetch, sent } = stub([200, {}], [200, { sheets: [{}] }], [200, {}]);
		await writeSheet({ fetch, token: "tok" }, "abc", [[], []]);
		expect(sent[1].url).toBe(
			"https://sheets.googleapis.com/v4/spreadsheets/abc?fields=sheets(tables(tableId))",
		);
		const [{ addTable }] = (
			sent[2].body as {
				requests: [{ addTable: { table: Record<string, unknown> } }];
			}
		).requests;
		expect(addTable.table.name).toBe("Guests");
		expect(addTable.table.range).toEqual({
			sheetId: 0,
			startRowIndex: 0,
			endRowIndex: 3,
			startColumnIndex: 0,
			endColumnIndex: SHEET_HEADERS.length,
		});
	});

	it("resizes the table already there instead of adding a second", async () => {
		const { fetch, sent } = stub(
			[200, {}],
			[200, { sheets: [{ tables: [{ tableId: "t1" }] }] }],
			[200, {}],
		);
		await writeSheet({ fetch, token: "tok" }, "abc", [[]]);
		const [request] = (
			sent[2].body as {
				requests: [
					{ updateTable: { table: { tableId: string }; fields: string } },
				];
			}
		).requests;
		expect(request.updateTable.table.tableId).toBe("t1");
		expect(request.updateTable.fields).toBe("range,rowsProperties");
	});

	it("still counts as written when Google refuses the table", async () => {
		const { fetch } = stub([200, {}], [400, { error: { message: "no" } }]);
		const quiet = console.error;
		console.error = () => {};
		expect(await writeSheet({ fetch, token: "tok" }, "abc", [[]])).toBe(true);
		console.error = quiet;
	});

	it("answers false when the spreadsheet is gone", async () => {
		const { fetch } = stub([404, { error: { message: "not found" } }]);
		expect(await writeSheet({ fetch, token: "tok" }, "abc", [])).toBe(false);
	});
});

describe("sheetAvailable", () => {
	it("asks Drive whether the file is still there and not in the bin", async () => {
		const { fetch, sent } = stub(
			[200, { trashed: false }],
			[200, { trashed: true }],
		);
		expect(await sheetAvailable({ fetch, token: "tok" }, "abc")).toBe(true);
		expect(await sheetAvailable({ fetch, token: "tok" }, "abc")).toBe(false);
		expect(sent[0]).toEqual({
			url: "https://www.googleapis.com/drive/v3/files/abc?fields=trashed",
			method: "GET",
			headers: { authorization: "Bearer tok" },
			body: undefined,
		});
	});

	it("is false when deleted or never this person's to open", async () => {
		const { fetch } = stub([404, { error: { message: "File not found" } }]);
		expect(await sheetAvailable({ fetch, token: "tok" }, "abc")).toBe(false);
	});

	it("throws on anything else", async () => {
		const { fetch } = stub([500, {}]);
		await expect(
			sheetAvailable({ fetch, token: "tok" }, "abc"),
		).rejects.toThrow("Google Drive: 500");
	});
});

describe("driveEmail", () => {
	it("reads the grantee from Drive, which the file scope allows", async () => {
		const { fetch, sent } = stub([200, { user: { emailAddress: "a@b.test" } }]);
		expect(await driveEmail({ fetch, token: "tok" })).toBe("a@b.test");
		expect(sent[0].url).toBe(
			"https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)",
		);
	});
});

describe("refreshAccessToken", () => {
	const env = { ...process.env };
	beforeEach(() => {
		process.env.GOOGLE_CLIENT_ID = "client-id";
		process.env.GOOGLE_CLIENT_SECRET = "client-secret";
	});
	afterEach(() => {
		process.env = { ...env };
	});

	it("trades the refresh token for a new access token", async () => {
		const { fetch, sent } = stub([
			200,
			{ access_token: "new", expires_in: 3600, token_type: "Bearer" },
		]);
		const before = Date.now();
		const tokens = await refreshAccessToken("refresh", fetch);
		expect(tokens.accessToken).toBe("new");
		expect(tokens.accessTokenExpiresAt.getTime()).toBeGreaterThanOrEqual(
			before + 3600_000,
		);
		expect(sent).toEqual([
			{
				url: "https://oauth2.googleapis.com/token",
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: {
					refresh_token: "refresh",
					client_id: "client-id",
					client_secret: "client-secret",
					grant_type: "refresh_token",
				},
			},
		]);
	});

	it("fails with Google's reason when the grant was revoked", async () => {
		const { fetch } = stub([400, { error: "invalid_grant" }]);
		await expect(refreshAccessToken("refresh", fetch)).rejects.toThrow(
			"invalid_grant",
		);
	});
});
