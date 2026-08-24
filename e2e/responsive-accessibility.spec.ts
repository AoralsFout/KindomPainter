import { expect, test, type Browser } from '@playwright/test';

async function openReadyPage(browser: Browser, options: {
    viewport: { width: number; height: number };
    deviceScaleFactor: number;
}) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem('kingdom-painter:onboarding-dismissed-v1', '1'));
    await page.goto('/');
    await expect(page.getByLabel('世界地图画布')).toBeVisible();
    return { context, page };
}

test('1024x768 桌面布局不溢出且主要区域留在视口内', async ({ browser }) => {
    const { context, page } = await openReadyPage(browser, {
        viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1,
    });
    const layout = await page.locator('body').evaluate(() => ({
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
    }));
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
    for (const locator of [
        page.getByRole('banner'),
        page.getByRole('navigation', { name: '绘制工具' }),
        page.getByRole('region', { name: '历史时间线' }),
        page.getByRole('tablist', { name: '左侧面板' }),
        page.getByRole('tablist', { name: '右侧面板' }),
    ]) {
        const box = await locator.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(layout.viewportWidth + 1);
        expect(box!.y + box!.height).toBeLessThanOrEqual(layout.viewportHeight + 1);
    }
    await context.close();
});

test('DPR 2 画布使用双倍缓冲区且不改变 CSS 布局', async ({ browser }) => {
    const { context, page } = await openReadyPage(browser, {
        viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2,
    });
    const canvas = await page.getByLabel('世界地图画布').evaluate((element) => {
        const value = element as HTMLCanvasElement;
        return { width: value.width, height: value.height, clientWidth: value.clientWidth, clientHeight: value.clientHeight };
    });
    expect(canvas.width / canvas.clientWidth).toBeCloseTo(2, 1);
    expect(canvas.height / canvas.clientHeight).toBeCloseTo(2, 1);
    await context.close();
});

test('键盘焦点可见且所有可见按钮都有名称', async ({ browser }) => {
    const { context, page } = await openReadyPage(browser, {
        viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1,
    });
    await page.keyboard.press('Tab');
    const focus = await page.locator(':focus').evaluate((element) => {
        const style = getComputedStyle(element);
        return { tag: element.tagName, outlineWidth: Number.parseFloat(style.outlineWidth), outlineStyle: style.outlineStyle };
    });
    expect(['BUTTON', 'CANVAS']).toContain(focus.tag);
    expect(focus.outlineStyle).not.toBe('none');
    expect(focus.outlineWidth).toBeGreaterThanOrEqual(2);
    const unnamed = await page.locator('button:visible').evaluateAll((buttons) => buttons.filter((button) => {
        const element = button as HTMLButtonElement;
        return !(element.getAttribute('aria-label') || element.textContent?.trim() || element.title);
    }).length);
    expect(unnamed).toBe(0);
    await context.close();
});
