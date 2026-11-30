interface Attachment {
    name: string;
    body?: {
        toString(encoding?: string): string;
    } | Uint8Array;
    path?: string;
    contentType?: string;
}
interface Result {
    status: string;
    errors?: {
        message?: string;
    }[];
    attachments: Attachment[];
}
interface Test {
    id: string;
    title: string;
    location: {
        file: string;
        line: number;
    };
    expectedStatus: string;
}
interface Options {
    baselineDir?: string;
    reportFile?: string;
    htmlReportFile?: string;
    artifactDir?: string;
}
declare class HealerReporter {
    private baselineDir;
    private reportFile;
    private htmlReportFile;
    private artifactDir;
    private reports;
    constructor(options?: Options);
    onTestEnd(test: Test, result: Result): void;
    onEnd(): void;
}
export = HealerReporter;
