import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..");
const SELECTIONS = new Set([
	"select",
	"selectDistinct",
	"selectDistinctOn",
	"returning",
]);

const NOT_YET = new Set(["server/trpc/routers/applications.ts:106"]);

function sources(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return sources(path);
		return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")
			? [path]
			: [];
	});
}

function templateText(node: ts.TemplateLiteral) {
	return ts.isNoSubstitutionTemplateLiteral(node)
		? node.text
		: [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(
				" ",
			);
}

function parsed(path: string, source: string) {
	const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
	const host = ts.createCompilerHost({});
	host.getSourceFile = (name) => (name === path ? file : undefined);
	const program = ts.createProgram({
		rootNames: [path],
		options: { noResolve: true, noLib: true, types: [] },
		host,
	});
	return { file, checker: program.getTypeChecker() };
}

function subqueriesInSelections(path: string, source: string) {
	const { file, checker } = parsed(path, source);
	const found: string[] = [];
	const isSubquery = (node: ts.Node) =>
		ts.isTaggedTemplateExpression(node) &&
		node.tag.getText(file) === "sql" &&
		/\bselect\b/i.test(templateText(node.template));
	const symbolOf = (node: ts.Node) =>
		!ts.isIdentifier(node)
			? undefined
			: ts.isShorthandPropertyAssignment(node.parent)
				? checker.getShorthandAssignmentValueSymbol(node.parent)
				: checker.getSymbolAtLocation(node);
	const holding = new Set<ts.Symbol>();
	const refersToHolding = (node: ts.Node) => {
		const symbol = symbolOf(node);
		return symbol !== undefined && holding.has(symbol);
	};
	const holds = (node: ts.Node): boolean =>
		isSubquery(node) ||
		refersToHolding(node) ||
		(ts.forEachChild(node, holds) ?? false);
	const declarations: ts.VariableDeclaration[] = [];
	const collect = (node: ts.Node) => {
		if (ts.isVariableDeclaration(node) && node.initializer)
			declarations.push(node);
		ts.forEachChild(node, collect);
	};
	collect(file);
	for (let grew = true; grew; ) {
		grew = false;
		for (const d of declarations) {
			const symbol = checker.getSymbolAtLocation(d.name);
			if (
				symbol &&
				!holding.has(symbol) &&
				d.initializer &&
				holds(d.initializer)
			) {
				holding.add(symbol);
				grew = true;
			}
		}
	}
	const inSelection = (node: ts.Node) => {
		if (isSubquery(node) || refersToHolding(node)) {
			const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
			found.push(`${relative(SRC, path)}:${line + 1}`);
		}
		ts.forEachChild(node, inSelection);
	};
	const visit = (node: ts.Node) => {
		if (
			ts.isCallExpression(node) &&
			ts.isPropertyAccessExpression(node.expression) &&
			SELECTIONS.has(node.expression.name.text) &&
			node.arguments[0] &&
			ts.isObjectLiteralExpression(node.arguments[0])
		) {
			inSelection(node.arguments[0]);
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return found;
}

describe("subqueries in selected fields", () => {
	it("catches the shape that breaks", () => {
		const bad =
			"db.select({ last: sql`(select max(${a.at}) from ${a} where ${a.c} = ${b.id})` }).from(b)";
		const fine =
			"db.select({ last: sql`max(${a.at})` }).from(b).where(sql`exists (select 1 from x)`)";
		expect(subqueriesInSelections(join(SRC, "bad.ts"), bad)).toEqual([
			"bad.ts:1",
		]);
		expect(subqueriesInSelections(join(SRC, "fine.ts"), fine)).toEqual([]);
	});

	it("catches a template declared outside the selection", () => {
		const bad = [
			"const last = sql`(select max(${a.at}) from ${a})`;",
			"const reason = (x: SQL) => sql`case when ${last} > ${x} then 1 end`;",
			"db.select({ last, n: last }).from(b);",
			"db.select({ r: reason(sql`1`) }).from(b);",
			"db.select({ id: b.id }).from(b).where(sql`${last} > 1`);",
		].join("\n");
		expect(subqueriesInSelections(join(SRC, "bad.ts"), bad)).toEqual([
			"bad.ts:3",
			"bad.ts:3",
			"bad.ts:4",
		]);
	});

	it("finds none in src", () => {
		const found = sources(SRC).flatMap((path) =>
			subqueriesInSelections(path, readFileSync(path, "utf8")),
		);
		expect(found.filter((at) => !NOT_YET.has(at))).toEqual([]);
	});
});
