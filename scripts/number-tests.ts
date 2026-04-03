/**
 * Test Numbering Script
 *
 * Adds sequential [01], [02], ... prefixes to test titles within each spec file
 * for better visibility in test runner output. Counter resets per file.
 *
 * - Targets `test('...'` and `test('...'` calls (not test.describe, test.beforeEach, etc.)
 * - Skips tests that already have `Step N:` prefixes (serial lifecycle tests)
 * - Idempotent: re-running updates existing [NN] prefixes in place
 *
 * Usage:
 *   npx ts-node scripts/number-tests.ts          # number all spec files
 *   npx ts-node scripts/number-tests.ts --dry-run # preview changes without writing
 */
import fs from 'fs';
import path from 'path';

const TESTS_DIR = path.resolve(__dirname, '..', 'tests');
const DRY_RUN = process.argv.includes('--dry-run');

// Matches: test('title'  or  test("title"  or  test(`title`
// Captures: (1) prefix up to and including the opening quote, (2) the title, (3) closing quote + rest
const TEST_LINE_RE = /^(\s*test\s*\(\s*(['"`]))(.+?)(\2)/;

// Matches existing [NN] prefix at start of title
const EXISTING_NUMBER_RE = /^\[\d+\]\s*/;

// Matches Step N: prefix (skip these)
const STEP_PREFIX_RE = /^Step\s+\d+/i;

function findSpecFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findSpecFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.spec.ts')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function numberFile(filePath: string): { changed: boolean; numbered: number } {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  let counter = 0;
  let changed = false;

  const newLines = lines.map((line) => {
    const match = line.match(TEST_LINE_RE);
    if (!match) return line;

    const [, prefix, , title, suffix] = match;
    const rest = line.slice(match[0].length);

    // Strip existing [NN] prefix for re-numbering
    const cleanTitle = title.replace(EXISTING_NUMBER_RE, '');

    // Skip Step N: tests
    if (STEP_PREFIX_RE.test(cleanTitle)) {
      return line;
    }

    counter++;
    const num = String(counter).padStart(2, '0');
    const newTitle = `[${num}] ${cleanTitle}`;
    const newLine = `${prefix}${newTitle}${suffix}${rest}`;

    if (newLine !== line) changed = true;
    return newLine;
  });

  if (changed && !DRY_RUN) {
    fs.writeFileSync(filePath, newLines.join('\n'), 'utf-8');
  }

  return { changed, numbered: counter };
}

function main() {
  const specFiles = findSpecFiles(TESTS_DIR);
  console.log(`Found ${specFiles.length} spec files in ${TESTS_DIR}\n`);

  let totalNumbered = 0;
  let filesChanged = 0;

  for (const file of specFiles) {
    const rel = path.relative(path.resolve(__dirname, '..'), file);
    const { changed, numbered } = numberFile(file);
    totalNumbered += numbered;

    if (changed) {
      filesChanged++;
      console.log(`  ${DRY_RUN ? '[DRY RUN] ' : ''}${rel} — ${numbered} tests numbered`);
    }
  }

  console.log(`\n${DRY_RUN ? '[DRY RUN] ' : ''}Done: ${totalNumbered} tests across ${specFiles.length} files. ${filesChanged} files ${DRY_RUN ? 'would be ' : ''}updated.`);
}

main();
