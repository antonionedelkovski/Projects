#!/usr/bin/env node
/**
 * Merge multiple Playwright spec files into a single target file.
 *
 * Strategy:
 *   1. Read all source files.
 *   2. Extract import statements (top-of-file `import ... from '...';` lines,
 *      including multi-line imports that span until the closing `;`).
 *   3. Dedupe imports (one set per unique module path).
 *   4. Strip imports from each source body.
 *   5. Concatenate bodies under a single section header per source.
 *   6. Write the result to the target file.
 *
 * Usage: node scripts/merge-spec-files.mjs <target.spec.ts> <source1> <source2> ...
 *
 * After merging, the source files are NOT deleted — caller must delete them
 * explicitly (so a failed merge is recoverable).
 */
import fs from 'node:fs';
import path from 'node:path';

const [, , targetArg, ...sources] = process.argv;
if (!targetArg || sources.length === 0) {
  console.error('Usage: node merge-spec-files.mjs <target> <source1> [<source2> ...]');
  process.exit(1);
}

const target = path.resolve(targetArg);
const sourcePaths = sources.map((s) => path.resolve(s));

/**
 * Splits a TS/JS file into { imports, body }.
 *
 * Scans the WHOLE file for top-level (non-indented) `import ... from '...';`
 * statements — not just the prefix. This handles files where imports are
 * interspersed with comments / banners (e.g., a previous merge that left
 * `// === Merged from x ===` headers between import groups).
 *
 * Imports inside string literals or function bodies are not detected, but
 * those are not legal at top-level anyway in TS spec files.
 */
function splitImportsAndBody(content) {
  const lines = content.split(/\r?\n/);
  const imports = [];
  const bodyLines = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    // Top-level import — must start at column 0 (no leading whitespace).
    if (/^import[\s'"]/.test(line)) {
      let stmt = line;
      while (!stmt.trimEnd().endsWith(';') && i + 1 < lines.length) {
        i += 1;
        stmt += '\n' + lines[i];
      }
      imports.push(stmt.trim());
      i += 1;
      continue;
    }
    bodyLines.push(line);
    i += 1;
  }

  // Trim leading blank/comment-only lines from the body so output is tidy.
  while (bodyLines.length > 0 && bodyLines[0].trim() === '') bodyLines.shift();

  return { imports, body: bodyLines.join('\n').trimEnd() };
}

/**
 * Parses an import statement into { module, defaultImport, namedImports, typeOnly, raw }.
 * Returns null for imports we don't recognize (those are passed through verbatim).
 *
 * Recognizes:
 *   import 'side-effect-only';
 *   import Default from 'mod';
 *   import { A, B } from 'mod';
 *   import { A, type B } from 'mod';
 *   import type { A } from 'mod';
 *   import Default, { A } from 'mod';
 *   import * as ns from 'mod';
 */
function parseImport(stmt) {
  const flat = stmt.replace(/\s+/g, ' ').trim().replace(/;$/, '');
  // Side-effect-only: `import 'x'`
  let m = flat.match(/^import\s+['"]([^'"]+)['"]$/);
  if (m) return { module: m[1], sideEffect: true, raw: stmt };
  // `import * as ns from 'mod'`
  m = flat.match(/^import\s+\*\s+as\s+(\w+)\s+from\s+['"]([^'"]+)['"]$/);
  if (m) return { module: m[2], namespace: m[1], raw: stmt };
  // `import type { ... } from 'mod'`
  m = flat.match(/^import\s+type\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]$/);
  if (m) return { module: m[2], typeOnly: true, namedImports: splitNames(m[1]), raw: stmt };
  // `import Default, { ... } from 'mod'`
  m = flat.match(/^import\s+(\w+)\s*,\s*\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]$/);
  if (m) return { module: m[3], defaultImport: m[1], namedImports: splitNames(m[2]), raw: stmt };
  // `import { ... } from 'mod'`
  m = flat.match(/^import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]$/);
  if (m) return { module: m[2], namedImports: splitNames(m[1]), raw: stmt };
  // `import Default from 'mod'`
  m = flat.match(/^import\s+(\w+)\s+from\s+['"]([^'"]+)['"]$/);
  if (m) return { module: m[2], defaultImport: m[1], raw: stmt };
  return null;
}

function splitNames(str) {
  return str.split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * Merges import descriptors keyed by module path. Combines named imports,
 * preserves defaultImport / namespace / sideEffect / typeOnly variants by giving
 * each a distinct map key.
 */
function mergeImports(imports) {
  const groups = new Map(); // key -> { module, defaultImport, namedImports: Set, ... }
  const passthrough = []; // imports we couldn't parse — emit as-is

  for (const stmt of imports) {
    const parsed = parseImport(stmt);
    if (!parsed) { passthrough.push(stmt); continue; }

    if (parsed.sideEffect) {
      const key = `side:${parsed.module}`;
      if (!groups.has(key)) groups.set(key, { kind: 'side', module: parsed.module });
      continue;
    }
    if (parsed.namespace) {
      const key = `ns:${parsed.module}:${parsed.namespace}`;
      if (!groups.has(key)) groups.set(key, { kind: 'ns', ...parsed });
      continue;
    }
    // Type-only and value imports get separate keys so we don't merge `import type {...}` into `import {...}`.
    const key = `${parsed.typeOnly ? 'type' : 'value'}:${parsed.module}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        kind: parsed.typeOnly ? 'type' : 'value',
        module: parsed.module,
        defaultImport: parsed.defaultImport,
        namedImports: new Set(),
      };
      groups.set(key, group);
    }
    if (parsed.defaultImport && !group.defaultImport) group.defaultImport = parsed.defaultImport;
    if (parsed.namedImports) parsed.namedImports.forEach((n) => group.namedImports.add(n));
  }

  const out = [];
  // Emit side-effect imports first, then namespace, then type, then value.
  const order = ['side', 'ns', 'type', 'value'];
  for (const kind of order) {
    for (const g of groups.values()) {
      if (g.kind !== kind) continue;
      if (g.kind === 'side') {
        out.push(`import '${g.module}';`);
      } else if (g.kind === 'ns') {
        out.push(`import * as ${g.namespace} from '${g.module}';`);
      } else if (g.kind === 'type') {
        const names = Array.from(g.namedImports).sort().join(', ');
        out.push(`import type { ${names} } from '${g.module}';`);
      } else {
        const names = Array.from(g.namedImports).sort().join(', ');
        let stmt = 'import ';
        if (g.defaultImport && names) stmt += `${g.defaultImport}, { ${names} }`;
        else if (g.defaultImport) stmt += g.defaultImport;
        else stmt += `{ ${names} }`;
        stmt += ` from '${g.module}';`;
        out.push(stmt);
      }
    }
  }
  return [...out, ...passthrough];
}

const allImports = [];
const sections = [];

for (const src of sourcePaths) {
  const content = fs.readFileSync(src, 'utf8');
  const { imports, body } = splitImportsAndBody(content);
  allImports.push(...imports);
  const baseName = path.basename(src);
  sections.push({ baseName, body });
}

const mergedImports = mergeImports(allImports);

// Build the merged file content
const importBlock = mergedImports.join('\n');
const bodyBlock = sections
  .map(({ baseName, body }) => {
    const banner = `// ╔══════════════════════════════════════════════════════════════════════════\n` +
      `// ║ Merged from ${baseName}\n` +
      `// ╚══════════════════════════════════════════════════════════════════════════`;
    return `${banner}\n\n${body}`;
  })
  .join('\n\n');

const merged = `${importBlock}\n\n${bodyBlock}\n`;

fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, merged, 'utf8');

console.log(`Wrote ${target}`);
console.log(`  imports: ${allImports.size} unique`);
console.log(`  sections: ${sections.length}`);
