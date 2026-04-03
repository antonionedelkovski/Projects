/**
 * Test Coverage Dashboard Script
 *
 * Parses test describe/test titles and generates a feature-level coverage matrix.
 *
 * Usage:
 *   npx ts-node scripts/coverage-report.ts
 */
import fs from 'fs';
import path from 'path';

interface TestInfo {
  file: string;
  describes: string[];
  tests: string[];
}

function extractTests(filePath: string): TestInfo {
  const content = fs.readFileSync(filePath, 'utf-8');
  const describes: string[] = [];
  const tests: string[] = [];

  // Extract test.describe titles
  const describeMatches = content.matchAll(/test\.describe\(\s*['"`]([^'"`]+)['"`]/g);
  for (const match of describeMatches) {
    describes.push(match[1]);
  }

  // Extract test() titles
  const testMatches = content.matchAll(/\btest\(\s*['"`]([^'"`]+)['"`]/g);
  for (const match of testMatches) {
    tests.push(match[1]);
  }

  return { file: filePath, describes, tests };
}

function findSpecFiles(dir: string): string[] {
  const files: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory() && !['node_modules', 'debug'].includes(entry.name)) {
      files.push(...findSpecFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.spec.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

function categorize(filePath: string): string {
  const rel = filePath.replace(/\\/g, '/');
  if (rel.includes('/auth/')) return 'Authentication';
  if (rel.includes('/1-create/')) return 'Document Creation';
  if (rel.includes('/2-discover/')) return 'Document Discovery';
  if (rel.includes('/3-review/')) return 'Workflow Review';
  if (rel.includes('/4-revise/')) return 'Revision Cycle';
  if (rel.includes('/5-archive/')) return 'Archive';
  if (rel.includes('/e2e/')) return 'End-to-End Flows';
  if (rel.includes('/detail/')) return 'Document Detail';
  if (rel.includes('/notifications/')) return 'Notifications';
  if (rel.includes('/navigation/')) return 'Navigation';
  if (rel.includes('/quality/')) return 'Quality Gates';
  if (rel.includes('/resilience/')) return 'Resilience';
  if (rel.includes('/regression/')) return 'Regression';
  if (rel.includes('/integrity/')) return 'Data Integrity';
  return 'Other';
}

function main() {
  const testsDir = path.resolve('tests');
  if (!fs.existsSync(testsDir)) {
    console.error('tests/ directory not found');
    process.exit(1);
  }

  const specFiles = findSpecFiles(testsDir);
  const allTests: TestInfo[] = specFiles.map(extractTests);

  // Group by category
  const categories = new Map<string, { files: number; tests: number; tags: Set<string> }>();

  for (const info of allTests) {
    const cat = categorize(info.file);
    const entry = categories.get(cat) || { files: 0, tests: 0, tags: new Set() };
    entry.files++;
    entry.tests += info.tests.length;

    // Extract tags from describe blocks
    for (const desc of info.describes) {
      const tagMatch = desc.match(/@(\w+)/g);
      if (tagMatch) tagMatch.forEach(t => entry.tags.add(t));
    }

    categories.set(cat, entry);
  }

  // Generate markdown table
  const lines: string[] = [
    '# Test Coverage Matrix',
    '',
    `Generated: ${new Date().toISOString().split('T')[0]}`,
    '',
    '| Category | Spec Files | Test Cases | Tags |',
    '|----------|-----------|------------|------|',
  ];

  let totalFiles = 0;
  let totalTests = 0;

  const sorted = [...categories.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [cat, data] of sorted) {
    const tags = [...data.tags].join(', ') || '-';
    lines.push(`| ${cat} | ${data.files} | ${data.tests} | ${tags} |`);
    totalFiles += data.files;
    totalTests += data.tests;
  }

  lines.push(`| **Total** | **${totalFiles}** | **${totalTests}** | |`);
  lines.push('');

  // List all spec files
  lines.push('## Spec Files');
  lines.push('');
  for (const info of allTests) {
    const rel = path.relative(process.cwd(), info.file).replace(/\\/g, '/');
    lines.push(`- \`${rel}\` (${info.tests.length} tests)`);
  }
  lines.push('');

  const output = lines.join('\n');
  console.log(output);

  // Write to docs/coverage-matrix.md
  const docsDir = path.resolve('docs');
  if (!fs.existsSync(docsDir)) {
    fs.mkdirSync(docsDir, { recursive: true });
  }
  fs.writeFileSync(path.join(docsDir, 'coverage-matrix.md'), output);
  console.log('\nWritten to docs/coverage-matrix.md');
}

main();
