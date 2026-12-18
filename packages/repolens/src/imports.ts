import { posix } from "node:path";
import ts from "typescript";

const extensions = [".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".mjs", ".cjs", ".json"];
export const javascript = /\.[cm]?[jt]sx?$/i;

/** Resolve against the scanned inventory only. Never evaluate modules or load target configuration. */
export function resolveFile(paths: Set<string>, from: string, specifier: string) {
  const base = posix.join(posix.dirname(from), specifier);
  if (paths.has(base)) return base;
  const equivalent = base.replace(/\.([mc]?)js(x?)$/, ".$1ts$2");
  if (equivalent !== base) {
    if (paths.has(equivalent)) return equivalent;
    if (paths.has(equivalent + "x")) return equivalent + "x";
  }
  for (const stem of [base, posix.join(base, "index")]) {
    for (const ext of extensions) if (paths.has(stem + ext)) return stem + ext;
  }
}

/** Extract syntax only. Strings and comments that resemble import statements are inert. */
export function parseSource(path: string, text: string, paths: Set<string>, local?: (from: string, name: string) => string | null | undefined) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest);
  const imports = new Set<string>();
  const external = new Set<string>();
  const unresolved = new Set<string>();
  const references: { target: string; names: string[]; typeOnly: boolean }[] = [];

  function recordImport(target: string, node: ts.Node) {
    const clause = ts.isImportDeclaration(node) ? node.importClause : undefined;
    const bindings = ts.isExportDeclaration(node) ? node.exportClause : clause?.namedBindings;
    const named = bindings && (ts.isNamedImports(bindings) || ts.isNamedExports(bindings)) ? bindings.elements : undefined;
    const names = named ? named.map(item => (item.propertyName ?? item.name).text) : ["*"];
    if (clause?.name) names.push("default");
    const typeOnly = !!clause?.isTypeOnly || (ts.isExportDeclaration(node) && node.isTypeOnly) ||
      (!clause?.name && !!named?.length && named.every(item => item.isTypeOnly));
    imports.add(target);
    references.push({ target, names, typeOnly });
  }

  const symbols: {name: string; line: number}[] = [];

  function inspect(node: ts.Node) {
    let specifier: ts.Node | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      specifier = node.arguments[0];
    }
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const name = specifier.text;
      if (/^\.\.?(\/|$)/.test(name)) {
        const target = resolveFile(paths, path, name);
        if (target) recordImport(target, node);
        else unresolved.add(name);
      } else if (/^(?:node:)?[@#~$\w][@#~$\w./-]*$/.test(name)) {
        const target = local?.(path, name);
        if (target) recordImport(target, node);
        else if (target === null) unresolved.add(name);
        else external.add(name);
      }
    }
    ts.forEachChild(node, inspect);
  }
  inspect(source);

  function record(name: ts.Node) {
    if (ts.isIdentifier(name)) {
      symbols.push({ name: name.text, line: source.getLineAndCharacterOfPosition(name.getStart(source)).line + 1 });
    }
  }
  for (const stmt of source.statements) {
    if (ts.isExportDeclaration(stmt) && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
      for (const element of stmt.exportClause.elements) record(element.name);
    }
    if (!ts.canHaveModifiers(stmt) || !ts.getModifiers(stmt)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isVariableStatement(stmt)) {
      for (const declaration of stmt.declarationList.declarations) record(declaration.name);
    } else if (ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt) || ts.isInterfaceDeclaration(stmt) ||
      ts.isTypeAliasDeclaration(stmt) || ts.isEnumDeclaration(stmt)) {
      if (stmt.name && !ts.getModifiers(stmt)?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword)) record(stmt.name);
    }
  }
  return { imports: [...imports].sort(), external: [...external].sort(), unresolved: [...unresolved].sort(), symbols, references };
}
