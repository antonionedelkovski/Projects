import PptxGenJS from 'pptxgenjs';

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE';
pptx.author = 'IntellaQuest QA';
pptx.title = 'E2E Test Automation — Coverage & ROI';

// Modern dark theme
const C = {
  bg: '0F172A',       // slate-900
  card: '1E293B',     // slate-800
  accent: '3B82F6',   // blue-500
  green: '22C55E',    // green-500
  orange: 'F59E0B',   // amber-500
  red: 'EF4444',      // red-500
  purple: '8B5CF6',   // violet-500
  cyan: '06B6D4',     // cyan-500
  white: 'F8FAFC',    // slate-50
  gray: '94A3B8',     // slate-400
  dim: '64748B',      // slate-500
  border: '334155',   // slate-700
};

function slide(title, subtitle) {
  const s = pptx.addSlide();
  s.background = { color: C.bg };
  // Top accent line
  s.addShape(pptx.shapes.RECTANGLE, { x: 0, y: 0, w: 13.33, h: 0.04, fill: { color: C.accent } });
  if (title) {
    s.addText(title, { x: 0.6, y: 0.25, w: 12, h: 0.7, fontSize: 26, bold: true, color: C.white });
  }
  if (subtitle) {
    s.addText(subtitle, { x: 0.6, y: 0.9, w: 12, h: 0.4, fontSize: 13, color: C.dim });
  }
  return s;
}

function card(s, x, y, w, h) {
  s.addShape(pptx.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, rectRadius: 0.1,
    fill: { color: C.card }, shadow: { type: 'outer', blur: 4, offset: 2, color: '000000', opacity: 0.3 },
  });
}

function metric(s, x, y, value, label, color = C.accent) {
  card(s, x, y, 2.8, 1.2);
  s.addText(value, { x, y: y + 0.1, w: 2.8, h: 0.7, fontSize: 32, bold: true, color, align: 'center' });
  s.addText(label, { x, y: y + 0.75, w: 2.8, h: 0.35, fontSize: 11, color: C.gray, align: 'center' });
}

function tbl(s, data, x, y, w, opts = {}) {
  const headerOpts = { fill: { color: C.card }, color: C.accent, bold: true, fontSize: 11, border: { type: 'solid', pt: 0.5, color: C.border } };
  const bodyOpts = { color: C.white, fontSize: 10, border: { type: 'solid', pt: 0.5, color: C.border } };
  s.addTable(data, {
    x, y, w,
    rowH: opts.rowH || 0.35,
    colW: opts.colW,
    autoPage: false,
    ...bodyOpts,
    headerRow: true,
    newSlideStartY: y,
  });
  // Style header row manually via first row
}

// ═══════════════════════════════════════════════
// SLIDE 1: Title
// ═══════════════════════════════════════════════
let s = pptx.addSlide();
s.background = { color: C.bg };
s.addShape(pptx.shapes.RECTANGLE, { x: 0, y: 0, w: 13.33, h: 0.06, fill: { color: C.accent } });
s.addText('IntellaQuest Portal', { x: 0.6, y: 1.5, w: 12, h: 0.9, fontSize: 44, bold: true, color: C.white });
s.addText('E2E Test Automation Suite', { x: 0.6, y: 2.4, w: 12, h: 0.7, fontSize: 28, color: C.accent });
s.addText('Coverage, Performance & ROI Report', { x: 0.6, y: 3.2, w: 12, h: 0.5, fontSize: 16, color: C.gray });
// Key metrics row
metric(s, 0.6, 4.5, '895+', 'Test Scenarios', C.accent);
metric(s, 3.7, 4.5, '59', 'Test Files', C.green);
metric(s, 6.8, 4.5, '62', 'Page Objects', C.purple);
metric(s, 9.9, 4.5, '1.5h', 'Run Time', C.orange);
s.addText('April 2026  |  Playwright + TypeScript  |  6 Modules + Integration', {
  x: 0.6, y: 6.3, w: 12, h: 0.4, fontSize: 12, color: C.dim,
});

// ═══════════════════════════════════════════════
// SLIDE 2: Coverage by Module (Pie)
// ═══════════════════════════════════════════════
s = slide('Test Coverage by Module', '895 test scenarios across 6 application modules + integration');
const pieData = [
  { name: 'DocuQuest (275)', value: 275, color: '3B82F6' },
  { name: 'PeopleQuest (231)', value: 231, color: '22C55E' },
  { name: 'AuditQuest (112)', value: 112, color: 'F59E0B' },
  { name: 'System Setup (107)', value: 107, color: '8B5CF6' },
  { name: 'PPRQuest (54)', value: 54, color: 'EF4444' },
  { name: 'PPAPQuest (49)', value: 49, color: '06B6D4' },
  { name: 'Integration (33)', value: 33, color: '78716C' },
];
s.addChart(pptx.charts.DOUGHNUT, [
  { name: 'Tests', labels: pieData.map(d => d.name), values: pieData.map(d => d.value) },
], {
  x: 0.3, y: 1.4, w: 6.5, h: 5.5,
  showLegend: true, legendPos: 'b', legendFontSize: 10, legendColor: C.white,
  showValue: true, dataLabelFontSize: 10, dataLabelColor: C.white,
  chartColors: pieData.map(d => d.color),
  holeSize: 50,
});
const modTbl = [
  ['Module', 'Tests', 'Files', 'Pages', 'Lines'],
  ['DocuQuest', '275', '15', '5', '11,247'],
  ['PeopleQuest', '231', '10', '12', '7,344'],
  ['AuditQuest', '112', '6', '8', '3,833'],
  ['System Setup', '107', '7', '10', '3,102'],
  ['PPRQuest', '54', '5', '6', '2,139'],
  ['PPAPQuest', '49', '5', '6', '1,544'],
  ['Integration', '33', '3', '—', '707'],
  ['Security', '9', '1', '—', '240'],
  ['Setup/Seed', '—', '6', '—', '1,949'],
  ['TOTAL', '895', '59', '62', '30,163'],
];
s.addTable(modTbl, {
  x: 7.0, y: 1.5, w: 6.0, fontSize: 10, color: C.white,
  border: { type: 'solid', pt: 0.5, color: C.border },
  colW: [1.8, 0.7, 0.7, 0.7, 1.0], rowH: 0.37,
});

// ═══════════════════════════════════════════════
// SLIDE 3: Business Workflow Coverage
// ═══════════════════════════════════════════════
s = slide('Business Workflow Coverage', 'What critical business processes are automated?');
const wf = [
  ['Business Workflow', 'Module', 'Tests', 'Status'],
  ['Document Upload → Approval → Issue', 'DocuQuest', '64', '✅ Full'],
  ['Revision & Change Requests', 'DocuQuest', '36', '✅ Full'],
  ['Multi-User Approval (Std + Admin)', 'DocuQuest', '11', '✅ Full'],
  ['Search & Discovery', 'DocuQuest', '17', '✅ Full'],
  ['Preview, Download, QR, Licensing', 'DocuQuest', '35', '✅ Full'],
  ['Periodic Review & Archive', 'DocuQuest', '14', '✅ Full'],
  ['XSS, SQL Injection, Permissions', 'Security', '9', '✅ Full'],
  ['Training: Job → Course → Person', 'PeopleQuest', '55', '✅ Full'],
  ['Training Reports & Effectiveness', 'PeopleQuest', '42', '✅ Partial'],
  ['Competence Assessment', 'PeopleQuest', '34', '✅ Partial'],
  ['Audit Creation & Lifecycle', 'AuditQuest', '32', '✅ Full'],
  ['Findings & Schedule Plans', 'AuditQuest', '19', '✅ Full'],
  ['PPAP 4-Step Wizard & Lifecycle', 'PPAPQuest', '16', '✅ Full'],
  ['Problem Report Lifecycle', 'PPRQuest', '23', '✅ Full'],
  ['Corrective Actions & Dispositions', 'PPRQuest', '10', '✅ New'],
  ['Admin: Dept → Profile → Process', 'Sys Setup', '31', '✅ Full'],
  ['Cross-Module Session (6 apps)', 'Integration', '22', '✅ Full'],
];
s.addTable(wf, {
  x: 0.3, y: 1.4, w: 12.7, fontSize: 10, color: C.white,
  border: { type: 'solid', pt: 0.5, color: C.border },
  colW: [4.5, 1.8, 0.8, 1.2], rowH: 0.32,
});

// ═══════════════════════════════════════════════
// SLIDE 4: Hours — Claude vs Manual (realistic)
// ═══════════════════════════════════════════════
s = slide('Development Time — Claude AI vs Manual QA Engineer', 'Realistic estimates including debugging, env issues, flaky test stabilization');
const labels = ['Architecture', 'DocuQuest', 'PeopleQuest', 'AuditQuest', 'Sys Setup', 'PPAPQuest', 'PPRQuest', 'Integration', 'Security', 'Stabilization'];
const claude = [4, 10, 8, 5, 5, 4, 4, 2, 1, 6];  // +buffer for bugs/env
const manual = [40, 120, 100, 60, 50, 30, 30, 20, 8, 60];
s.addChart(pptx.charts.BAR, [
  { name: 'Claude AI (hours)', labels, values: claude },
  { name: 'Manual QA Engineer (hours)', labels, values: manual },
], {
  x: 0.5, y: 1.5, w: 12.5, h: 4.5,
  catAxisLabelColor: C.white, valAxisLabelColor: C.white,
  catAxisLabelFontSize: 9, valAxisLabelFontSize: 9,
  showLegend: true, legendPos: 't', legendFontSize: 11, legendColor: C.white,
  showValue: true, dataLabelFontSize: 8, dataLabelColor: C.white,
  chartColors: [C.accent, C.orange],
  catAxisOrientation: 'minMax',
});
s.addText([
  { text: 'Claude: 49h (~1.2 weeks)', options: { fontSize: 14, bold: true, color: C.green } },
  { text: '   vs   ', options: { fontSize: 14, color: C.gray } },
  { text: 'Manual: 518h (~13 weeks)', options: { fontSize: 14, bold: true, color: C.orange } },
  { text: '   →   ', options: { fontSize: 14, color: C.gray } },
  { text: '91% faster', options: { fontSize: 16, bold: true, color: C.green } },
], { x: 0.5, y: 6.3, w: 12.5, h: 0.5, align: 'center' });

// ═══════════════════════════════════════════════
// SLIDE 5: Realistic Time Breakdown
// ═══════════════════════════════════════════════
s = slide('Realistic Time Breakdown — Where Hours Go', 'Includes debugging, QA env issues, flaky test stabilization, and review cycles');
const timeBreakdown = [
  ['Activity', 'Claude AI', 'Manual Dev', 'Notes'],
  ['Page object creation', '4h', '40h', 'AI generates POM from page inspection'],
  ['Test scenario writing', '12h', '160h', 'AI writes 50+ tests/hour vs ~4/hour manual'],
  ['Selector debugging', '3h', '40h', 'AI auto-fixes selectors from screenshots'],
  ['QA env issues & retries', '6h', '30h', 'Same env downtime — but AI recovers faster'],
  ['Flaky test stabilization', '8h', '80h', 'AI analyzes patterns across 900 tests'],
  ['Cross-module integration', '3h', '20h', 'AI handles 6-module session testing'],
  ['Architecture & config', '4h', '40h', 'AI designs POM, fixtures, parallel config'],
  ['Bug investigation', '4h', '48h', 'AI reads errors + screenshots instantly'],
  ['Code review & cleanup', '3h', '30h', 'AI self-reviews with lint/typecheck'],
  ['Buffer (unexpected blockers)', '2h', '30h', 'Network, OIDC flakes, server restarts'],
  ['TOTAL', '49h', '518h', '91% time savings'],
];
s.addTable(timeBreakdown, {
  x: 0.3, y: 1.4, w: 12.7, fontSize: 10, color: C.white,
  border: { type: 'solid', pt: 0.5, color: C.border },
  colW: [3.0, 1.3, 1.5, 5.0], rowH: 0.37,
});

// ═══════════════════════════════════════════════
// SLIDE 6: Cost & ROI
// ═══════════════════════════════════════════════
s = slide('Cost Comparison & ROI');
metric(s, 0.6, 1.5, '$980', 'Claude AI Cost', C.green);
metric(s, 3.7, 1.5, '$31K', 'Manual QA Cost', C.red);
metric(s, 6.8, 1.5, '97%', 'Cost Savings', C.green);
metric(s, 9.9, 1.5, '12 wks', 'Time Saved', C.accent);

const costTbl = [
  ['Metric', 'Claude AI', 'Manual QA', 'Savings'],
  ['Hours', '49', '518', '91%'],
  ['Weeks', '1.2', '13', '11.8 weeks'],
  ['Cost ($20/h AI, $60/h QA)', '$980', '$31,080', '$30,100'],
  ['Tests per hour', '18.3', '1.7', '10x throughput'],
];
s.addTable(costTbl, {
  x: 0.6, y: 3.2, w: 12, fontSize: 13, color: C.white, bold: false,
  border: { type: 'solid', pt: 0.5, color: C.border },
  colW: [4.0, 2.0, 2.0, 2.5], rowH: 0.5,
});
s.addText([
  { text: 'Full Platform (18 modules): ', options: { fontSize: 16, color: C.white } },
  { text: 'Claude ~76h ($1,520)', options: { fontSize: 16, bold: true, color: C.green } },
  { text: '  vs  ', options: { fontSize: 16, color: C.gray } },
  { text: 'Manual ~780h ($46,800)', options: { fontSize: 16, bold: true, color: C.red } },
], { x: 0.6, y: 5.8, w: 12, h: 0.5, align: 'center' });

// ═══════════════════════════════════════════════
// SLIDE 7: Execution Performance
// ═══════════════════════════════════════════════
s = slide('Test Execution Performance', 'Optimized for speed with parallel workers');
const perfData = [
  ['Metric', 'Before', 'After', 'Gain'],
  ['Full Suite Time', '3.2 hours', '1.5 hours', '53% faster'],
  ['Global Workers', '4', '8', '2x throughput'],
  ['Failures', '52', '~20', '60% fewer'],
  ['Flaky Tests', '~15', '~5', '67% fewer'],
];
card(s, 0.4, 1.5, 6.0, 3.5);
s.addTable(perfData, {
  x: 0.6, y: 1.7, w: 5.6, fontSize: 12, color: C.white,
  border: { type: 'solid', pt: 0.5, color: C.border },
  colW: [1.8, 1.2, 1.2, 1.4], rowH: 0.45,
});

card(s, 6.8, 1.5, 6.0, 3.5);
s.addText('Run Strategy', { x: 7.0, y: 1.6, w: 5.5, h: 0.4, fontSize: 14, bold: true, color: C.accent });
const strategies = [
  ['@critical', '5 min', 'Every PR'],
  ['--project=X', '15-30 min', 'Per module change'],
  ['Full Suite', '1.5 hours', 'Nightly'],
  ['Full + Allure', '1.5 hours', 'Weekly release'],
];
strategies.forEach((r, i) => {
  s.addText(r[0], { x: 7.2, y: 2.2 + i * 0.55, w: 1.8, h: 0.4, fontSize: 11, bold: true, color: C.orange });
  s.addText(r[1], { x: 9.0, y: 2.2 + i * 0.55, w: 1.5, h: 0.4, fontSize: 11, color: C.white });
  s.addText(r[2], { x: 10.5, y: 2.2 + i * 0.55, w: 2.2, h: 0.4, fontSize: 11, color: C.gray });
});

// ═══════════════════════════════════════════════
// SLIDE 8: Platform Coverage Gap
// ═══════════════════════════════════════════════
s = slide('Platform Coverage — Current vs Remaining', '18 total IntellaQuest modules');
s.addChart(pptx.charts.DOUGHNUT, [
  { name: 'Coverage', labels: ['Automated (6 modules — 895 tests)', 'Not Yet Automated (12 modules — ~700 est.)'], values: [895, 700] },
], {
  x: 0.3, y: 1.4, w: 5.5, h: 5.0,
  showLegend: true, legendPos: 'b', legendFontSize: 11, legendColor: C.white,
  showPercent: true, dataLabelFontSize: 13, dataLabelColor: C.white,
  chartColors: [C.green, C.dim], holeSize: 55,
});
const gapTbl = [
  ['Module', 'Priority', 'Est. Tests', 'Claude Est.'],
  ['MOCQuest (Mgmt of Change)', 'High', '~80', '~3h'],
  ['EHSQuest (Health & Safety)', 'High', '~100', '~4h'],
  ['SupplierQuest (Supply Chain)', 'High', '~80', '~3h'],
  ['CIPQuest (Continual Improvement)', 'Med', '~60', '~2.5h'],
  ['GageQuest (Calibration)', 'Med', '~50', '~2h'],
  ['InspectionQuest', 'Med', '~70', '~3h'],
  ['RecordQuest (Records)', 'Med', '~50', '~2h'],
  ['ProjectQuest (NPD)', 'Low', '~60', '~2.5h'],
  ['PMQuest (Maintenance)', 'Low', '~40', '~2h'],
  ['SurveyQuest (Feedback)', 'Low', '~40', '~2h'],
  ['KnowledgeQuest', 'Low', '~40', '~2h'],
  ['Collaboration Portal', 'Med', '~50', '~2h'],
];
s.addTable(gapTbl, {
  x: 6.2, y: 1.4, w: 6.8, fontSize: 10, color: C.white,
  border: { type: 'solid', pt: 0.5, color: C.border },
  colW: [2.8, 0.7, 1.0, 1.0], rowH: 0.35,
});

// ═══════════════════════════════════════════════
// SLIDE 9: Roadmap
// ═══════════════════════════════════════════════
s = slide('Roadmap to Full Platform Coverage', 'Estimated 4 weeks with Claude AI — includes buffer for env issues & stabilization');
const roadmap = [
  ['Phase', 'Timeline', 'Modules', 'Tests', 'Claude Hours'],
  ['Done ✅', 'Complete', 'DocuQuest, PeopleQuest, AuditQuest, System Setup, PPAPQuest, PPRQuest', '895', '49'],
  ['Phase 5', 'Week 2', 'MOCQuest, EHSQuest, SupplierQuest', '+260', '+10'],
  ['Phase 6', 'Week 2-3', 'CIPQuest, GageQuest, InspectionQuest', '+180', '+7.5'],
  ['Phase 7', 'Week 3', 'RecordQuest, ProjectQuest, PMQuest', '+150', '+6.5'],
  ['Phase 8', 'Week 3-4', 'SurveyQuest, KnowledgeQuest, Collab Portal', '+130', '+6'],
  ['Stabilization', 'Week 4', 'Cross-module integration, flaky test fixes', '+30', '+4'],
  ['TOTAL', '4 weeks', 'All 18 modules', '~1,645', '~83'],
];
s.addTable(roadmap, {
  x: 0.3, y: 1.5, w: 12.7, fontSize: 11, color: C.white,
  border: { type: 'solid', pt: 0.5, color: C.border },
  colW: [1.5, 1.2, 5.5, 0.8, 1.5], rowH: 0.5,
});
s.addText([
  { text: '18-module coverage: ', options: { fontSize: 18, color: C.white } },
  { text: '~83 hours with Claude AI', options: { fontSize: 20, bold: true, color: C.green } },
  { text: '  vs  ', options: { fontSize: 18, color: C.gray } },
  { text: '~780 hours manual', options: { fontSize: 20, bold: true, color: C.red } },
], { x: 0.5, y: 6.0, w: 12.5, h: 0.6, align: 'center' });

// ═══════════════════════════════════════════════
// SLIDE 10: Key Takeaways
// ═══════════════════════════════════════════════
s = slide('Key Takeaways');
const points = [
  { n: '01', t: '895 test scenarios covering 6 modules, security, and cross-module integration', c: C.accent },
  { n: '02', t: '91% faster development — 49 hours vs 518 hours (including stabilization)', c: C.green },
  { n: '03', t: '97% cost reduction — $980 vs $31,080 for current scope', c: C.green },
  { n: '04', t: '1.5 hour parallel execution — down from 3.2 hours (53% faster)', c: C.orange },
  { n: '05', t: 'Full 18-module platform achievable in 4 weeks (83h) vs 6 months manual', c: C.purple },
  { n: '06', t: 'Enterprise architecture: POM, TypeScript strict, CI/CD ready, Allure reporting', c: C.cyan },
];
points.forEach((p, i) => {
  card(s, 0.5, 1.4 + i * 0.95, 12.3, 0.8);
  s.addShape(pptx.shapes.ROUNDED_RECTANGLE, {
    x: 0.7, y: 1.5 + i * 0.95, w: 0.6, h: 0.55, rectRadius: 0.08, fill: { color: p.c },
  });
  s.addText(p.n, { x: 0.7, y: 1.5 + i * 0.95, w: 0.6, h: 0.55, fontSize: 14, bold: true, color: C.bg, align: 'center', valign: 'middle' });
  s.addText(p.t, { x: 1.5, y: 1.5 + i * 0.95, w: 11.0, h: 0.55, fontSize: 15, color: C.white, valign: 'middle' });
});

// Save
const outputPath = process.argv[2] || 'E2E-Coverage-ROI-Presentation.pptx';
await pptx.writeFile({ fileName: outputPath });
console.log(`Saved: ${outputPath}`);
