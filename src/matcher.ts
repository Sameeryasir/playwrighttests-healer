export interface ElementFingerprint {
  role: string;
  name: string;
  testId?: string;
  tag?: string;
  type?: string;
  context?: string;
}

export interface ScorePart {
  label: string;
  points: number;
  matched: boolean;
}

export type Confidence = 'High' | 'Medium' | 'Low';

export interface Suggestion {
  element: ElementFingerprint;
  score: number;
  locator: string;
  scoreParts: ScorePart[];
  scoreExplanation: string;
  confidence: Confidence;
}

export interface FieldChange {
  field: string;
  expected: string;
  actual: string;
  status: 'same' | 'changed' | 'added' | 'removed';
}

export type FailureReason =
  | 'label-renamed'
  | 'element-removed'
  | 'element-missing'
  | 'duplicate-matches'
  | 'wrong-role'
  | 'not-unique'
  | 'weak-match'
  | 'role-changed'
  | 'testid-changed'
  | 'attributes-changed'
  | 'same-fingerprint';

export interface Diagnosis {
  reason: FailureReason;
  reasonLabel: string;
  summary: string;
  details: string[];
  expected: ElementFingerprint;
  found?: ElementFingerprint;
  changes: FieldChange[];
}

export interface Analysis {
  recommendation?: Suggestion;
  diagnosis: Diagnosis;
  alternatives: Suggestion[];
}

const normal = (s?: string) => (s || '').trim().toLowerCase();
const display = (value?: string) => (value && value.trim() ? value.trim() : '(none)');

export const REASON_LABELS: Record<FailureReason, string> = {
  'label-renamed': 'Label renamed',
  'element-removed': 'Element removed',
  'element-missing': 'Element missing',
  'duplicate-matches': 'Duplicate matches',
  'wrong-role': 'Wrong role',
  'not-unique': 'Not unique',
  'weak-match': 'Weak match',
  'role-changed': 'Role changed',
  'testid-changed': 'Test id changed',
  'attributes-changed': 'Attributes changed',
  'same-fingerprint': 'Same fingerprint',
};

function fieldChange(field: string, expected?: string, actual?: string): FieldChange {
  const exp = (expected || '').trim();
  const act = (actual || '').trim();
  let status: FieldChange['status'] = 'same';
  if (exp === act) status = 'same';
  else if (!exp && act) status = 'added';
  else if (exp && !act) status = 'removed';
  else status = 'changed';
  return { field, expected: display(exp), actual: display(act), status };
}

function buildScoreParts(old: ElementFingerprint, element: ElementFingerprint): ScorePart[] {
  return [
    { label: 'same role', points: 20, matched: true },
    { label: 'matched testId', points: 50, matched: !!(old.testId && old.testId === element.testId) },
    { label: 'same tag', points: 10, matched: !!(old.tag && old.tag === element.tag) },
    { label: 'same type', points: 10, matched: !!(old.type && old.type === element.type) },
    { label: 'same context', points: 15, matched: !!(old.context && old.context === element.context) },
    { label: 'same name', points: 25, matched: !!(normal(old.name) && normal(old.name) === normal(element.name)) },
  ];
}

function scoreExplanationFromParts(parts: ScorePart[]): string {
  const matched = parts.filter((p) => p.matched);
  if (!matched.length) return 'no scoring signals matched';
  return matched.map((p) => `${p.label} (+${p.points})`).join(', ');
}

function totalScore(parts: ScorePart[]): number {
  return Math.min(100, parts.filter((p) => p.matched).reduce((sum, p) => sum + p.points, 0));
}

export function confidenceFromScore(score: number): Confidence {
  if (score >= 85) return 'High';
  if (score >= 70) return 'Medium';
  return 'Low';
}

export function diagnose(expected: ElementFingerprint, found?: ElementFingerprint): Diagnosis {
  if (!found) {
    return {
      reason: 'element-missing',
      reasonLabel: REASON_LABELS['element-missing'],
      summary: `Expected a ${expected.role} named "${display(expected.name)}", but no similar element was found on the page.`,
      details: [
        `Expected role: ${expected.role}`,
        `Expected name/label: ${display(expected.name)}`,
        expected.testId ? `Expected data-testid: ${expected.testId}` : 'Expected data-testid: (none)',
        'No close matching candidate was available to compare against.',
      ],
      expected,
      changes: [],
    };
  }

  const changes = [
    fieldChange('role', expected.role, found.role),
    fieldChange('name', expected.name, found.name),
    fieldChange('testId', expected.testId, found.testId),
    fieldChange('tag', expected.tag, found.tag),
    fieldChange('type', expected.type, found.type),
    fieldChange('context', expected.context, found.context),
  ];
  const changed = changes.filter((c) => c.status !== 'same');
  const nameChanged = changes.find((c) => c.field === 'name')?.status === 'changed';
  const testIdSame = changes.find((c) => c.field === 'testId')?.status === 'same' && !!expected.testId;
  const roleSame = changes.find((c) => c.field === 'role')?.status === 'same';

  let reason: FailureReason = 'attributes-changed';
  if (nameChanged && roleSame) reason = 'label-renamed';
  else if (changed.length === 0) reason = 'same-fingerprint';
  else if (changes.find((c) => c.field === 'role')?.status === 'changed') reason = 'role-changed';
  else if (changes.find((c) => c.field === 'testId')?.status === 'changed') reason = 'testid-changed';

  let summary: string;
  if (nameChanged && roleSame) {
    summary = `The ${expected.role} label/name changed from "${display(expected.name)}" to "${display(found.name)}".`;
    if (testIdSame) summary += ` The stable data-testid "${expected.testId}" is unchanged.`;
  } else if (changed.length === 0) {
    summary = `A matching ${expected.role} named "${display(expected.name)}" was found with the same fingerprint.`;
  } else {
    summary = `The expected ${expected.role} named "${display(expected.name)}" appears to have changed (${changed.map((c) => c.field).join(', ')}).`;
  }

  const details = [
    `Expected: ${expected.role} named "${display(expected.name)}"${expected.testId ? ` [data-testid="${expected.testId}"]` : ''}`,
    `Found: ${found.role} named "${display(found.name)}"${found.testId ? ` [data-testid="${found.testId}"]` : ''}`,
  ];
  if (changed.length) {
    details.push('What changed:');
    for (const c of changed) {
      if (c.status === 'changed') details.push(`  - ${c.field}: "${c.expected}" → "${c.actual}"`);
      else if (c.status === 'added') details.push(`  - ${c.field}: added "${c.actual}"`);
      else if (c.status === 'removed') details.push(`  - ${c.field}: removed (was "${c.expected}")`);
    }
  } else {
    details.push('What changed: none (fingerprints match)');
  }
  const unchanged = changes.filter((c) => c.status === 'same' && c.expected !== '(none)');
  if (unchanged.length) {
    details.push(`Unchanged: ${unchanged.map((c) => `${c.field}="${c.expected}"`).join(', ')}`);
  }

  return { reason, reasonLabel: REASON_LABELS[reason], summary, details, expected, found, changes };
}

function buildLocator(element: ElementFingerprint, candidates: ElementFingerprint[]): string {
  return element.testId && candidates.filter((c) => c.testId === element.testId).length === 1
    ? `page.getByTestId(${JSON.stringify(element.testId)})`
    : `page.getByRole(${JSON.stringify(element.role)}, { name: ${JSON.stringify(element.name)}, exact: true })`;
}

export function rank(old: ElementFingerprint, candidates: ElementFingerprint[]): Suggestion[] {
  return candidates.filter((c) => c.role === old.role).map((element) => {
    const scoreParts = buildScoreParts(old, element);
    const score = totalScore(scoreParts);
    return {
      element,
      score,
      locator: buildLocator(element, candidates),
      scoreParts,
      scoreExplanation: scoreExplanationFromParts(scoreParts),
      confidence: confidenceFromScore(score),
    };
  }).sort((a, b) => b.score - a.score);
}

export function suggest(old: ElementFingerprint, candidates: ElementFingerprint[]): Suggestion | undefined {
  const results = rank(old, candidates);
  const [best, next] = results;
  if (!best || best.score < 60 || (next && best.score - next.score < 15)) return;
  if (!best.element.name && !best.element.testId) return;
  if (results.filter((r) => r.locator === best.locator).length !== 1) return;
  return best;
}

function applyRejectionReason(
  diagnosis: Diagnosis,
  old: ElementFingerprint,
  candidates: ElementFingerprint[],
  ranked: Suggestion[],
): Diagnosis {
  if (!candidates.length) {
    return {
      ...diagnose(old, undefined),
      reason: 'element-removed',
      reasonLabel: REASON_LABELS['element-removed'],
      summary: `Expected a ${old.role} named "${display(old.name)}", but it appears removed from the page (no actionable candidates).`,
    };
  }

  if (!ranked.length) {
    const otherRoles = [...new Set(candidates.map((c) => c.role).filter(Boolean))];
    return {
      ...diagnosis,
      reason: 'wrong-role',
      reasonLabel: REASON_LABELS['wrong-role'],
      summary: `No candidates with role "${old.role}" were found. Page had roles: ${otherRoles.join(', ') || '(none)'}.`,
      details: [
        ...diagnosis.details,
        `Looked for role: ${old.role}`,
        `Roles present among candidates: ${otherRoles.join(', ') || '(none)'}`,
      ],
    };
  }

  const [best, next] = ranked;
  const sameLocatorCount = ranked.filter((r) => r.locator === best.locator).length;

  if (sameLocatorCount > 1) {
    return {
      ...diagnosis,
      reason: 'not-unique',
      reasonLabel: REASON_LABELS['not-unique'],
      summary: `Best candidate locator is not unique (${sameLocatorCount} elements share ${best.locator}).`,
      found: best.element,
    };
  }

  if (next && best.score - next.score < 15) {
    return {
      ...diagnosis,
      reason: 'duplicate-matches',
      reasonLabel: REASON_LABELS['duplicate-matches'],
      summary: `Multiple close matches (top scores ${best.score} and ${next.score}); no clear unique winner.`,
      found: best.element,
    };
  }

  if (best.score < 60) {
    return {
      ...diagnosis,
      reason: 'weak-match',
      reasonLabel: REASON_LABELS['weak-match'],
      summary: `Closest candidate scored only ${best.score}/100 (${best.scoreExplanation}); too weak to recommend.`,
      found: best.element,
    };
  }

  return diagnosis;
}

export function analyze(old: ElementFingerprint, candidates: ElementFingerprint[]): Analysis {
  const ranked = rank(old, candidates);
  const recommendation = suggest(old, candidates);
  const found = recommendation?.element ?? ranked[0]?.element;
  let diagnosis = diagnose(old, found);
  if (!recommendation) {
    diagnosis = applyRejectionReason(diagnosis, old, candidates, ranked);
  }
  return {
    recommendation,
    diagnosis,
    alternatives: ranked.slice(0, 3),
  };
}

export function formatDiagnosis(
  diagnosis: Diagnosis,
  suggestion?: Suggestion,
  alternatives: Suggestion[] = [],
  pageContext?: { url?: string; title?: string; step?: string },
): string {
  const lines: string[] = [];

  if (pageContext?.step) lines.push(`Failed step: ${pageContext.step}`);
  if (pageContext?.url) lines.push(`Page URL: ${pageContext.url}`);
  if (pageContext?.title) lines.push(`Page title: ${pageContext.title}`);

  lines.push(`Failure reason: ${diagnosis.reasonLabel} (${diagnosis.reason})`);
  lines.push(diagnosis.summary);
  lines.push(...diagnosis.details);

  if (suggestion) {
    lines.push(`Confidence: ${suggestion.confidence} (${suggestion.score}/100)`);
    lines.push(`Suggested locator: ${suggestion.locator}`);
    lines.push(`Replace with: ${suggestion.locator}`);
    lines.push(`Score explanation: ${suggestion.scoreExplanation}`);
    lines.push('Review this suggestion before changing the test; a renamed control may still be intentional product change.');
  }

  if (alternatives.length) {
    lines.push('Top alternatives:');
    alternatives.forEach((alt, i) => {
      lines.push(
        `  ${i + 1}. ${alt.locator} — score ${alt.score}/100 (${alt.scoreExplanation})` +
          ` | ${alt.element.role} "${display(alt.element.name)}"` +
          (alt.element.testId ? ` [data-testid="${alt.element.testId}"]` : ''),
      );
    });
  }

  return lines.join('\n');
}
