"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHealer = createHealer;
function fingerprint(el) {
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute('role') ||
        (tag === 'button'
            ? 'button'
            : tag === 'a'
                ? 'link'
                : tag === 'input' && ['submit', 'button'].includes(el.getAttribute('type') || '')
                    ? 'button'
                    : '');
    const name = (el.getAttribute('aria-label') ||
        (tag === 'input' ? el.getAttribute('value') || '' : el.textContent || ''))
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
function collectDomSnippet(root) {
    const nodes = Array.from(root.querySelectorAll('button,a[href],input[type=submit],input[type=button],[role=button],[role=link]')).slice(0, 20);
    return nodes
        .map((n) => {
        const clone = n.cloneNode(true);
        if (clone.tagName.toLowerCase() === 'input')
            clone.removeAttribute('value');
        return clone.outerHTML.slice(0, 300);
    })
        .join('\n')
        .slice(0, 4000);
}
async function captureFailureExtras(page, key, info) {
    let url = '';
    let title = '';
    try {
        url = page.url();
    }
    catch { }
    try {
        title = await page.title();
    }
    catch { }
    let domSnippet = '';
    try {
        domSnippet = await page.locator('body').evaluate(collectDomSnippet);
    }
    catch { }
    let screenshotAttachment;
    try {
        const png = await page.screenshot({ type: 'png', fullPage: false });
        screenshotAttachment = `healer-screenshot-${key}`;
        await info.attach(screenshotAttachment, { body: png, contentType: 'image/png' });
    }
    catch {
        screenshotAttachment = undefined;
    }
    return { pageContext: { url, title }, domSnippet, screenshotAttachment };
}
function createHealer(page, info, timeout = 5000) {
    const captures = [];
    return {
        async click(key, role, name) {
            if (captures.some((c) => c.key === key))
                throw new Error(`Duplicate healer step key: ${key}`);
            const locator = page.getByRole(role, { name, exact: true });
            try {
                await locator.waitFor({ state: 'attached', timeout });
            }
            catch (error) {
                if ((await locator.count()) !== 0)
                    throw error;
                const candidates = [];
                const nodes = page.locator('button,a[href],input[type=submit],input[type=button],[role=button],[role=link]');
                const count = Math.min(await nodes.count(), 200);
                for (let i = 0; i < count; i++) {
                    try {
                        candidates.push(await nodes.nth(i).evaluate(fingerprint));
                    }
                    catch { }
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
