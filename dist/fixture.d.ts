import { ElementFingerprint } from './matcher';
interface Locator {
    count(): Promise<number>;
    click(options?: {
        timeout?: number;
    }): Promise<void>;
    evaluate<T>(fn: (el: Element) => T): Promise<T>;
    waitFor(options: {
        state: 'attached';
        timeout: number;
    }): Promise<void>;
    nth(i: number): Locator;
}
type BinaryBody = Uint8Array;
interface Page {
    url(): string;
    title(): Promise<string>;
    screenshot(options?: {
        type?: 'png' | 'jpeg';
        fullPage?: boolean;
    }): Promise<BinaryBody>;
    locator(selector: string): Locator & {
        evaluateAll<T>(fn: (els: Element[]) => T): Promise<T>;
        evaluate<T>(fn: (el: Element) => T): Promise<T>;
    };
    getByRole(role: any, options: {
        name: string;
        exact: boolean;
    }): Locator;
}
interface TestInfo {
    attach(name: string, options: {
        body: string | BinaryBody;
        contentType: string;
    }): Promise<void>;
}
export interface PageContext {
    url: string;
    title: string;
}
export interface Capture {
    key: string;
    lookedFor?: {
        role: string;
        name: string;
    };
    target?: ElementFingerprint;
    candidates: ElementFingerprint[];
    pageContext?: PageContext;
    domSnippet?: string;
    screenshotAttachment?: string;
}
export declare function createHealer(page: Page, info: TestInfo, timeout?: number): {
    click(key: string, role: string, name: string): Promise<void>;
    flush(): Promise<void>;
};
export {};
