import { ElementFingerprint } from './matcher';

interface Locator {
  count(): Promise<number>;
  click(options?: { timeout?: number }): Promise<void>;
  evaluate<T>(fn: (el: Element) => T): Promise<T>;
  waitFor(options: { state: 'attached'; timeout: number }): Promise<void>;
  nth(i: number): Locator;
}

type BinaryBody = Uint8Array;

interface Page {
  url(): string;
  title(): Promise<string>;
  screenshot(options?: { type?: 'png' | 'jpeg'; fullPage?: boolean }): Promise<BinaryBody>;
  locator(selector: string): Locator & {
    evaluateAll<T>(fn: (els: Element[]) => T): Promise<T>;
    evaluate<T>(fn: (el: Element) => T): Promise<T>;
  };
  getByRole(role: any, options: { name: string; exact: boolean }): Locator;
}

interface TestInfo {
  attach(name: string, options: { body: string | BinaryBody; contentType: string }): Promise<void>;
}

export interface PageContext {
  url: string;
  title: string;
}

export interface Capture {
  key: string;
  lookedFor?: { role: string; name: string };
  target?: ElementFingerprint;
  candidates: ElementFingerprint[];
  pageContext?: PageContext;
  domSnippet?: string;
  screenshotAttachment?: string;
}

function fingerprint(el: Element): ElementFingerprint {
  const tag = el.tagName.toLowerCase();
  const role =
    el.getAttribute('role') ||
    (tag === 'button'
      ? 'button'
      : tag === 'a'
        ? 'link'
        : tag === 'input' && ['submit', 'button'].includes(el.getAttribute('type') || '')
          ? 'button'
          : '');
  const name = (
    el.getAttribute('aria-label') ||
    (tag === 'input' ? el.getAttribute('value') || '' : el.textContent || '')
  )
    .trim()
    .slice(0, 120);
  return {
    role,
    name,
    tag,
    testId: el.getAttribute('data-testid') || undefined,
    type: el.getAttribute('type') || undefined,
    context: el.closest('form,section,nav')?.getAttribute('id') || undefined,
  };
}

function collectDomSnippet(root: Element): string {
  const nodes = Array.from(
    root.querySelectorAll('button,a[href],input[type=submit],input[type=button],[role=button],[role=link]'),
  ).slice(0, 20);
  return nodes
    .map((n) => {
      const clone = n.cloneNode(true) as Element;
      if (clone.tagName.toLowerCase() === 'input') clone.removeAttribute('value');
      return clone.outerHTML.slice(0, 300);
    })
    .join('\n')
    .slice(0, 4000);
}

async function captureFailureExtras(page: Page, key: string, info: TestInfo): Promise<{
  pageContext: PageContext;
  domSnippet: string;
  screenshotAttachment?: string;
}> {
  let url = '';
  let title = '';
  try {
    url = page.url();
  } catch {}
  try {
    title = await page.title();
  } catch {}

  let domSnippet = '';
  try {
    domSnippet = await page.locator('body').evaluate(collectDomSnippet);
  } catch {}

  let screenshotAttachment: string | undefined;
  try {
    const png = await page.screenshot({ type: 'png', fullPage: false });
    screenshotAttachment = `healer-screenshot-${key}`;
    await info.attach(screenshotAttachment, { body: png, contentType: 'image/png' });
  } catch {
    screenshotAttachment = undefined;
  }

  return { pageContext: { url, title }, domSnippet, screenshotAttachment };
}

export function createHealer(page: Page, info: TestInfo, timeout = 5000) {
  const captures: Capture[] = [];
  return {
    async click(key: string, role: string, name: string) {
      if (captures.some((c) => c.key === key)) throw new Error(`Duplicate healer step key: ${key}`);
      const locator = page.getByRole(role, { name, exact: true });
      try {
        await locator.waitFor({ state: 'attached', timeout });
      } catch (error) {
        if ((await locator.count()) !== 0) throw error;

        const candidates: ElementFingerprint[] = [];
        const nodes = page.locator(
          'button,a[href],input[type=submit],input[type=button],[role=button],[role=link]',
        );
        const count = Math.min(await nodes.count(), 200);
        for (let i = 0; i < count; i++) {
          try {
            candidates.push(await nodes.nth(i).evaluate(fingerprint));
          } catch {}
        }

        const extras = await captureFailureExtras(page, key, info);
        captures.push({
          key,
          lookedFor: { role, name },
          candidates,
          pageContext: extras.pageContext,
          domSnippet: extras.domSnippet,
          screenshotAttachment: extras.screenshotAttachment,
        });
        throw new Error(`[healer:missing:${key}] Missing ${role} named ${name}`);
      }

      if ((await locator.count()) === 1) {
        captures.push({ key, lookedFor: { role, name }, target: await locator.evaluate(fingerprint), candidates: [] });
      }
      await locator.click({ timeout });
    },
    async flush() {
      await info.attach('healer-capture', {
        body: JSON.stringify(captures),
        contentType: 'application/json',
      });
    },
  };
}
