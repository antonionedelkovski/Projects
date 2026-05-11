#!/usr/bin/env node
/**
 * Phase 1 audit — enumerate every test.skip / test.fixme across `tests/`,
 * categorize by the skip reason, and emit a CSV.
 *
 * Usage:
 *   node scripts/audit-skips.mjs > audit-skips.csv
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const TESTS_DIR = 'tests';

/** Recursively find all .spec.ts and .setup.ts files under a directory. */
function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    const s = statSync(p);
    if (s.isDirectory()) walk(p, out);
    else if (/\.(spec|setup)\.ts$/.test(f)) out.push(p);
  }
  return out;
}

/** Categorize a skip by message keywords. */
function categorize(msg, condition, isFixme) {
  if (isFixme) return ['LEGITIMATE-PRODUCT-BUG', 'M', 'Tracked product issue (test.fixme)'];
  const m = (msg || '').toLowerCase();
  const c = (condition || '').toLowerCase();
  // Hardcoded skip(true, ...) — usually a runtime escape hatch
  if (c === 'true') {
    if (/server error|503|500/.test(m)) return ['ENV-INFRA', 'M', 'QA env infrastructure error'];
    if (/(new |create|add) .* not (visible|opened|found)/.test(m) || /button .* not (visible|found)/.test(m)) {
      return ['DATA-OR-BUTTON-MISSING', 'M', 'Create button missing — may be permissions/feature flag'];
    }
    if (/form did not close|additional required fields|wizard did not/.test(m)) {
      return ['DATA-MISSING', 'M', 'Form has more required fields than test fills — needs probe + auto-fill'];
    }
    return ['ENV-FEATURE-MISSING', 'M', 'Hard skip — feature not present'];
  }
  // Conditional skip — interpret message
  if (/factory guarantees|factory should|seed should/.test(m)) {
    return ['DATA-MISSING', 'S', 'Factory/seed should provide data — convert to expect or seed harder'];
  }
  if (/\bfor (test|negative|validation)/.test(m) || /skipping/.test(m) && /negative|validation/.test(m)) {
    return ['INTENTIONAL-NEGATIVE-TEST', 'S', 'Intentional skip in negative-flow test'];
  }
  if (/no records|no data|table has no data|no draft|no issued|no archived|no documents|no findings|no audits|no rows/.test(m)) {
    return ['DATA-MISSING', 'S', 'Table empty — seed should populate'];
  }
  if (/not (found|created|visible|configured) — (creation|upload|save|previous|prior).*failed|prior .* failed|earlier .* failed/.test(m)) {
    return ['SERIAL-CASCADE', 'S', 'Serial-suite predecessor failed — root-cause earlier test'];
  }
  if (/!.*created|!.*found/.test(c) && !/factory|seed/.test(m)) {
    return ['SERIAL-CASCADE', 'S', 'Conditional on prior-test flag — refactor to isolated test'];
  }
  if (/approval workflow not (configured|available)|approval-setup|no approver/.test(m)) {
    return ['ENV-FEATURE-MISSING', 'L', 'Approval workflow not configured on Doc Profile in QA'];
  }
  if (/may not be available|module may not be available|qa env limitation|read-only|no add button|environment limitation/.test(m)) {
    return ['ENV-FEATURE-MISSING', 'L', 'Feature not enabled in QA env — needs product/admin configuration'];
  }
  if (/known-bug/i.test(msg) || /known bug/.test(m)) {
    return ['LEGITIMATE-PRODUCT-BUG', 'L', 'Tracked product bug'];
  }
  if (/sidebar|link not (found|visible)|link .* not found in/.test(m)) {
    return ['SELECTOR-DRIFT', 'S', 'Sidebar/nav link selector outdated for this env'];
  }
  if (/profile.*test|test profile|select.*profile/.test(m)) {
    return ['ENV-FEATURE-MISSING', 'M', '"Test" Doc Profile missing on qa-auto'];
  }
  if (/tab .* not (found|visible|present)|status tab/.test(m)) {
    return ['SELECTOR-DRIFT', 'S', 'Tab selector outdated'];
  }
  if (/not (found|visible|matched)/.test(m)) {
    return ['SELECTOR-DRIFT', 'S', 'Element not found — likely UI change'];
  }
  if (/cannot|cant|could not/.test(m)) {
    return ['DATA-MISSING', 'M', 'Data/state precondition failed'];
  }
  return ['UNKNOWN', 'M', 'Needs manual review'];
}

const SKIP_RE = /test\.(skip|fixme)\(\s*([^,)]*?)(?:,\s*([`'"])([\s\S]*?)\3)?\s*\)/g;

const rows = [];
for (const file of walk(TESTS_DIR).sort()) {
  const src = readFileSync(file, 'utf8');
  const lines = src.split(/\r?\n/);
  const rel = relative('.', file).split(sep).join('/');
  let m;
  SKIP_RE.lastIndex = 0;
  while ((m = SKIP_RE.exec(src)) !== null) {
    const [, kind, condition, , msg] = m;
    // Compute line number by counting newlines up to match index
    const before = src.slice(0, m.index);
    const lineNo = before.split('\n').length;
    // Trim
    const cond = (condition || '').trim();
    const reason = (msg || '').trim().replace(/\s+/g, ' ');
    const [category, effort, action] = categorize(reason, cond, kind === 'fixme');
    rows.push({ file: rel, line: lineNo, kind, condition: cond, reason, category, effort, action });
  }
}

// Emit CSV
console.log(['file', 'line', 'kind', 'condition', 'reason', 'category', 'effort', 'recommended_action']
  .join(','));
for (const r of rows) {
  const csvCell = (s) => {
    const v = String(s ?? '');
    if (v.includes(',') || v.includes('"') || v.includes('\n')) return '"' + v.replaceAll('"', '""') + '"';
    return v;
  };
  console.log([r.file, r.line, r.kind, csvCell(r.condition), csvCell(r.reason), r.category, r.effort, csvCell(r.action)].join(','));
}

// Stderr summary
const byCategory = {};
const byProject = {};
for (const r of rows) {
  byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;
  const proj = r.file.split('/')[1] || '?';
  byProject[proj] = byProject[proj] ?? {};
  byProject[proj][r.category] = (byProject[proj][r.category] ?? 0) + 1;
}
process.stderr.write(`\nTotal skips/fixmes: ${rows.length}\n\nBy category:\n`);
for (const [k, v] of Object.entries(byCategory).sort((a, b) => b[1] - a[1])) {
  process.stderr.write(`  ${k.padEnd(28)} ${v}\n`);
}
process.stderr.write('\nBy project (top categories):\n');
for (const [proj, cats] of Object.entries(byProject).sort()) {
  const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([c, n]) => `${c}=${n}`).join(', ');
  process.stderr.write(`  ${proj.padEnd(20)} ${top}\n`);
}
