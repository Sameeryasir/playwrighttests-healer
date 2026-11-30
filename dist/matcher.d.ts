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
export type FailureReason = 'label-renamed' | 'element-removed' | 'element-missing' | 'duplicate-matches' | 'wrong-role' | 'not-unique' | 'weak-match' | 'role-changed' | 'testid-changed' | 'attributes-changed' | 'same-fingerprint';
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
export declare const REASON_LABELS: Record<FailureReason, string>;
export declare function confidenceFromScore(score: number): Confidence;
export declare function diagnose(expected: ElementFingerprint, found?: ElementFingerprint): Diagnosis;
export declare function rank(old: ElementFingerprint, candidates: ElementFingerprint[]): Suggestion[];
export declare function suggest(old: ElementFingerprint, candidates: ElementFingerprint[]): Suggestion | undefined;
export declare function analyze(old: ElementFingerprint, candidates: ElementFingerprint[]): Analysis;
export declare function formatDiagnosis(diagnosis: Diagnosis, suggestion?: Suggestion, alternatives?: Suggestion[], pageContext?: {
    url?: string;
    title?: string;
    step?: string;
}): string;
