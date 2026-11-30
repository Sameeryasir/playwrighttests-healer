import {
  analyze,
  formatDiagnosis,
  ElementFingerprint,
  Suggestion,
  Diagnosis,
  Analysis,
} from './matcher';

declare const require: (name: string) => any;
declare const process: { cwd(): string; stdout: { write(s: string): void } };
const fs = require('node:fs');
const path = require('node:path');
const { Buffer } = require('node:buffer');

interface Attachment {
  name: string;
  body?: { toString(encoding?: string): string } | Uint8Array;
  path?: string;
  contentType?: string;
}
interface Result { status: string; errors?: { message?: string }[]; attachments: Attachment[] }
interface Test { id: string; title: string; location: { file: string; line: number }; expectedStatus: string }
interface Capture {
  key: string;
  lookedFor?: { role: string; name: string };
  target?: ElementFingerprint;
  candidates: ElementFingerprint[];
  pageContext?: { url: string; title: string };
  domSnippet?: string;
  screenshotAttachment?: string;
}
interface Options { baselineDir?: string; reportFile?: string; htmlReportFile?: string; artifactDir?: string }

interface HealerReportEntry {
  test: string;
  file: string;
  line: number;
  status: string;
  step?: string;
  lookedFor?: { role: string; name: string };
  pageContext?: { url: string; title: string };
  previous?: ElementFingerprint;
  recommendation?: Suggestion;
  diagnosis?: Diagnosis;
  alternatives?: Suggestion[];
  domSnippet?: string;
  screenshotFile?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readAttachmentBytes(attachment: Attachment): Uint8Array | undefined {
  try {
    if (attachment.path && fs.existsSync(attachment.path)) return fs.readFileSync(attachment.path) as Uint8Array;
    if (!attachment.body) return undefined;
    const asAny = attachment.body as any;
    if (Buffer.isBuffer(asAny) || asAny instanceof Uint8Array) return asAny as Uint8Array;
    if (typeof asAny === 'string') return Buffer.from(asAny, 'binary') as Uint8Array;
    if (typeof asAny.toString === 'function') return Buffer.from(asAny) as Uint8Array;
  } catch {}
  return undefined;
}

function renderHtml(reports: HealerReportEntry[]): string {
  const cards = reports.map((r, idx) => {
    const changes = (r.diagnosis?.changes || [])
      .filter((c) => c.status !== 'same')
      .map((c) => {
        if (c.status === 'changed') return `<li><code>${escapeHtml(c.field)}</code>: <strong>${escapeHtml(c.expected)}</strong> → <strong>${escapeHtml(c.actual)}</strong></li>`;
        if (c.status === 'added') return `<li><code>${escapeHtml(c.field)}</code>: added <strong>${escapeHtml(c.actual)}</strong></li>`;
        return `<li><code>${escapeHtml(c.field)}</code>: removed (was <strong>${escapeHtml(c.expected)}</strong>)</li>`;
      })
      .join('');

    const alts = (r.alternatives || [])
      .map((a, i) => `<li><strong>#${i + 1}</strong> <code>${escapeHtml(a.locator)}</code> — ${a.score}/100<br/><span class="muted">${escapeHtml(a.scoreExplanation)}</span></li>`)
      .join('');

    const scoreBlock = r.recommendation
      ? `<p><strong>Confidence:</strong> ${escapeHtml(r.recommendation.confidence)} (${r.recommendation.score}/100)</p>
         <p><strong>Suggested locator:</strong> <code>${escapeHtml(r.recommendation.locator)}</code></p>
         <p><strong>Replace with:</strong> <code>${escapeHtml(r.recommendation.locator)}</code></p>
         <p><strong>Score explanation:</strong> ${escapeHtml(r.recommendation.scoreExplanation)}</p>`
      : `<p class="muted">No confident locator recommendation — review manually.</p>`;

    const screenshot = r.screenshotFile
      ? `<figure><img src="${escapeHtml(path.basename(r.screenshotFile))}" alt="Failure screenshot for ${escapeHtml(r.step || r.test)}" /><figcaption>Screenshot at failure</figcaption></figure>`
      : '';

    const dom = r.domSnippet
      ? `<details open><summary>DOM snippet (actionable controls)</summary><pre>${escapeHtml(r.domSnippet)}</pre></details>`
      : '';

    return `<article class="card" id="case-${idx}">
  <h2>${escapeHtml(r.test)}</h2>
  <p class="meta">${escapeHtml(r.file)}:${r.line} · status: <strong>${escapeHtml(r.status)}</strong></p>
  <p><strong>Failed step:</strong> ${escapeHtml(r.step || '(unknown)')}</p>
  <p><strong>Page URL:</strong> ${escapeHtml(r.pageContext?.url || '(unknown)')}</p>
  <p><strong>Page title:</strong> ${escapeHtml(r.pageContext?.title || '(unknown)')}</p>
  ${r.lookedFor ? `<p><strong>Looked for:</strong> ${escapeHtml(r.lookedFor.role)} named "${escapeHtml(r.lookedFor.name)}"</p>` : ''}
  <p><strong>Failure reason:</strong> ${escapeHtml(r.diagnosis?.reasonLabel || 'Manual investigation')} <span class="muted">(${escapeHtml(r.diagnosis?.reason || 'manual')})</span></p>
  <p>${escapeHtml(r.diagnosis?.summary || 'Manual investigation required')}</p>
  ${changes ? `<h3>What changed</h3><ul>${changes}</ul>` : ''}
  ${scoreBlock}
  ${alts ? `<h3>Top alternatives</h3><ol>${alts}</ol>` : ''}
  ${screenshot}
  ${dom}
</article>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Playwright Test Healer Report</title>
<style>
  :root { color-scheme: light; --bg:#f6f7f9; --card:#fff; --ink:#1b1f24; --muted:#5c6570; --line:#d8dde3; --accent:#0b6e4f; }
  body { margin:0; font:15px/1.5 system-ui,sans-serif; background:var(--bg); color:var(--ink); }
  header { padding:1.25rem 1.5rem; background:#102a43; color:#fff; }
  header p { margin:.35rem 0 0; opacity:.85; }
  main { max-width:920px; margin:0 auto; padding:1.25rem; display:grid; gap:1rem; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:1rem 1.15rem; }
  h2 { margin:0 0 .35rem; font-size:1.15rem; }
  h3 { margin:1rem 0 .4rem; font-size:1rem; }
  .meta,.muted { color:var(--muted); }
  code { background:#eef2f6; padding:.1rem .3rem; border-radius:4px; }
  pre { background:#0f1720; color:#e8eef5; padding:.75rem; border-radius:8px; overflow:auto; font-size:12px; }
  img { max-width:100%; border:1px solid var(--line); border-radius:8px; }
  figure { margin:1rem 0 0; }
  figcaption { color:var(--muted); font-size:.85rem; margin-top:.35rem; }
  strong { color:var(--accent); }
</style>
</head>
<body>
<header>
  <h1>Playwright Test Healer</h1>
  <p>Review-first locator diagnosis — ${reports.length} issue(s). No automatic test edits.</p>
</header>
<main>
${cards || '<p>No healer findings in this run.</p>'}
</main>
</body>
</html>`;
}

class HealerReporter {
  private baselineDir: string;
  private reportFile: string;
  private htmlReportFile: string;
  private artifactDir: string;
  private reports: HealerReportEntry[] = [];

  constructor(options: Options = {}) {
    this.baselineDir = path.resolve(options.baselineDir || '.healer/baselines');
    this.reportFile = path.resolve(options.reportFile || '.healer/report.json');
    this.htmlReportFile = path.resolve(options.htmlReportFile || '.healer/report.html');
    this.artifactDir = path.resolve(options.artifactDir || '.healer/artifacts');
  }

  onTestEnd(test: Test, result: Result) {
    if (test.expectedStatus !== 'passed') return;
    const attachment = result.attachments.find((a) => a.name === 'healer-capture');
    if (!attachment) return;

    let captures: Capture[];
    try {
      const raw = attachment.body?.toString('utf8') || fs.readFileSync(attachment.path, 'utf8');
      captures = JSON.parse(raw);
      if (!Array.isArray(captures)) return;
    } catch {
      return;
    }

    const key = require('node:crypto').createHash('sha256').update(test.id).digest('hex');
    const file = path.join(this.baselineDir, `${key}.json`);

    if (result.status === 'passed') {
      const baseline = Object.fromEntries(captures.filter((c) => c.target).map((c) => [c.key, c.target]));
      if (Object.keys(baseline).length) {
        fs.mkdirSync(this.baselineDir, { recursive: true });
        fs.writeFileSync(file, JSON.stringify(baseline, null, 2));
      }
      return;
    }

    if (result.status !== 'failed' && result.status !== 'timedOut') return;

    let baseline: Record<string, ElementFingerprint> = {};
    try {
      baseline = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {}

    const failed = captures.find((c) => !c.target && baseline[c.key]);
    const errors = (result.errors || []).map((e) => e.message || '').join('\n');
    const isHealerMiss = !!(failed && errors.includes(`[healer:missing:${failed.key}]`));

    let analysis: Analysis | undefined = failed && isHealerMiss
      ? analyze(baseline[failed.key], failed.candidates)
      : undefined;

    let screenshotFile: string | undefined;
    if (failed?.screenshotAttachment) {
      const shot = result.attachments.find((a) => a.name === failed.screenshotAttachment);
      if (shot) {
        const bytes = readAttachmentBytes(shot);
        if (bytes) {
          fs.mkdirSync(this.artifactDir, { recursive: true });
          screenshotFile = path.join(this.artifactDir, `${failed.key}.png`);
          fs.writeFileSync(screenshotFile, bytes);
          const besideHtml = path.join(path.dirname(this.htmlReportFile), `${failed.key}.png`);
          if (besideHtml !== screenshotFile) fs.writeFileSync(besideHtml, bytes);
        }
      }
    }

    const recommendation = analysis?.recommendation;
    const diagnosis = analysis?.diagnosis;
    const report: HealerReportEntry = {
      test: test.title,
      file: test.location.file,
      line: test.location.line,
      status: recommendation ? 'review-locator' : 'manual-investigation',
      step: failed?.key,
      lookedFor: failed?.lookedFor,
      pageContext: failed?.pageContext,
      previous: failed ? baseline[failed.key] : undefined,
      recommendation,
      diagnosis,
      alternatives: analysis?.alternatives,
      domSnippet: failed?.domSnippet,
      screenshotFile,
    };
    this.reports.push(report);

    if (diagnosis) {
      const body = formatDiagnosis(diagnosis, recommendation, analysis?.alternatives || [], {
        step: failed?.key,
        url: failed?.pageContext?.url,
        title: failed?.pageContext?.title,
      });
      process.stdout.write(`\n[healer] ${test.title}\n${body}\n`);
      if (screenshotFile) process.stdout.write(`[healer] Screenshot: ${screenshotFile}\n`);
      if (failed?.domSnippet) process.stdout.write(`[healer] DOM snippet captured (${failed.domSnippet.length} chars)\n`);
    } else {
      process.stdout.write(`\n[healer] ${test.title}: Manual investigation required\n`);
    }
  }

  onEnd() {
    fs.mkdirSync(path.dirname(this.reportFile), { recursive: true });
    fs.writeFileSync(this.reportFile, JSON.stringify(this.reports, null, 2));
    fs.mkdirSync(path.dirname(this.htmlReportFile), { recursive: true });
    fs.writeFileSync(this.htmlReportFile, renderHtml(this.reports));
    process.stdout.write(`\n[healer] JSON report: ${this.reportFile}\n[healer] HTML report: ${this.htmlReportFile}\n[healer] Open HTML: open ${this.htmlReportFile}\n`);
  }
}

export = HealerReporter;
