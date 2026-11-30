import {
	LINKEDIN_COLUMN,
	PHONE_COLUMN,
	SHEET_HEADERS,
	type SheetRow,
} from "@/lib/guest-sheet";

export type Google = { fetch: typeof fetch; token: string };

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3";
const SHEET_ID = 0;
const ROWS = 1000;
const COLUMN_PX = 100;
const LAST_COLUMN_PX = 891;

const rgb = (hex: string) => ({
	red: Number.parseInt(hex.slice(0, 2), 16) / 255,
	green: Number.parseInt(hex.slice(2, 4), 16) / 255,
	blue: Number.parseInt(hex.slice(4, 6), 16) / 255,
});

const HEAD = {
	backgroundColor: rgb("5b3f86"),
	verticalAlignment: "MIDDLE",
	textFormat: {
		fontFamily: "Roboto",
		bold: true,
		foregroundColor: rgb("ffffff"),
	},
};

const BODY = {
	verticalAlignment: "MIDDLE",
	textFormat: { fontFamily: "Roboto", foregroundColor: rgb("434343") },
};

const LAST = SHEET_HEADERS.length - 1;

function call(google: Google, url: string, body?: unknown) {
	return google.fetch(url, {
		method: body === undefined ? "GET" : "POST",
		headers: {
			authorization: `Bearer ${google.token}`,
			...(body === undefined ? {} : { "content-type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
}

async function refused(res: Response, what: string): Promise<never> {
	const json = (await res.json().catch(() => null)) as {
		error?: { message?: string };
	} | null;
	throw new Error(`${what}: ${json?.error?.message ?? res.status}`);
}

export async function driveEmail(google: Google): Promise<string> {
	const res = await call(google, `${DRIVE}/about?fields=user(emailAddress)`);
	if (!res.ok) return refused(res, "Google Drive");
	const json = (await res.json()) as { user: { emailAddress: string } };
	return json.user.emailAddress;
}

export async function createSheet(google: Google, title: string) {
	const res = await call(google, SHEETS, {
		properties: { title },
		sheets: [{ properties: { sheetId: SHEET_ID, title: "Sheet1" } }],
	});
	if (!res.ok) return refused(res, "Google Sheets");
	const json = (await res.json()) as {
		spreadsheetId: string;
		spreadsheetUrl: string;
	};
	return {
		spreadsheetId: json.spreadsheetId,
		spreadsheetUrl: json.spreadsheetUrl,
	};
}

export async function sheetAvailable(google: Google, spreadsheetId: string) {
	const res = await call(
		google,
		`${DRIVE}/files/${encodeURIComponent(spreadsheetId)}?fields=trashed`,
	);
	if (res.status === 404) return false;
	if (!res.ok) return refused(res, "Google Drive");
	return !((await res.json()) as { trashed?: boolean }).trashed;
}

function cell(value: string, column: number, head: boolean) {
	const format = {
		...(head ? HEAD : BODY),
		...(column === LAST ? { wrapStrategy: "WRAP" } : {}),
		...(column === PHONE_COLUMN && !head
			? { numberFormat: { type: "TEXT" } }
			: {}),
	};
	const link =
		column === LINKEDIN_COLUMN && !head && /^https?:\/\//.test(value)
			? {
					textFormatRuns: [{ startIndex: 0, format: { link: { uri: value } } }],
				}
			: {};
	return {
		userEnteredValue: { stringValue: value },
		userEnteredFormat: format,
		...link,
	};
}

export function sheetRequests(rows: SheetRow[]) {
	const width = (start: number, end: number, pixelSize: number) => ({
		updateDimensionProperties: {
			range: {
				sheetId: SHEET_ID,
				dimension: "COLUMNS",
				startIndex: start,
				endIndex: end,
			},
			properties: { pixelSize },
			fields: "pixelSize",
		},
	});
	return [
		{
			updateSheetProperties: {
				properties: {
					sheetId: SHEET_ID,
					gridProperties: {
						frozenRowCount: 1,
						rowCount: Math.max(ROWS, rows.length + 1),
					},
				},
				fields: "gridProperties.frozenRowCount,gridProperties.rowCount",
			},
		},
		width(0, LAST, COLUMN_PX),
		width(LAST, LAST + 1, LAST_COLUMN_PX),
		{
			updateCells: {
				range: { sheetId: SHEET_ID },
				fields: "userEnteredValue,userEnteredFormat,textFormatRuns",
				rows: [[...SHEET_HEADERS], ...rows].map((row, r) => ({
					values: row.map((value, c) => cell(value, c, r === 0)),
				})),
			},
		},
	];
}

export async function writeSheet(
	google: Google,
	spreadsheetId: string,
	rows: SheetRow[],
) {
	const res = await call(
		google,
		`${SHEETS}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
		{ requests: sheetRequests(rows) },
	);
	if (res.status === 404) return false;
	if (!res.ok) return refused(res, "Google Sheets");
	await tabulate(google, spreadsheetId, rows.length).catch((error) =>
		console.error("[sheets] could not make the table:", error),
	);
	return true;
}

const color = (hex: string) => ({ rgbColor: rgb(hex) });

async function tabulate(google: Google, spreadsheetId: string, count: number) {
	const at = `${SHEETS}/${encodeURIComponent(spreadsheetId)}`;
	const found = await call(google, `${at}?fields=sheets(tables(tableId))`);
	if (!found.ok) return refused(found, "Google Sheets");
	const json = (await found.json()) as {
		sheets?: Array<{ tables?: Array<{ tableId: string }> }>;
	};
	const tableId = json.sheets?.[0]?.tables?.[0]?.tableId;
	const table = {
		range: {
			sheetId: SHEET_ID,
			startRowIndex: 0,
			endRowIndex: Math.max(count, 1) + 1,
			startColumnIndex: 0,
			endColumnIndex: SHEET_HEADERS.length,
		},
		rowsProperties: {
			headerColorStyle: color("5b3f86"),
			firstBandColorStyle: color("ffffff"),
			secondBandColorStyle: color("f6f8f9"),
		},
	};
	const res = await call(google, `${at}:batchUpdate`, {
		requests: [
			tableId
				? {
						updateTable: {
							table: { tableId, ...table },
							fields: "range,rowsProperties",
						},
					}
				: { addTable: { table: { name: "Guests", ...table } } },
		],
	});
	if (!res.ok) return refused(res, "Google Sheets");
}
