import { expect, test, type Page } from '@playwright/test';

const PROJECT = {
    version: 1,
    id: 'project:e2e-core',
    name: 'F-07 核心流程',
    terrain: {
        seed: 'f-07-core-flow', sampleWidth: 1000, sampleHeight: 700,
        noiseScale: 0.005, mountainScale: 4, seaLevel: 0.3, mountainMaskRange: 0.2,
        land: { octaves: 6, lacunarity: 2, persistence: 0.5, rotationStep: Math.PI / 4 },
        mountains: { octaves: 6, lacunarity: 2, gain: 0.5, ridgeOffset: 0.9 },
    },
    countries: [{ id: 'country:dawn', name: '黎明王国', color: '#0072B2', notes: '浏览器测试国家' }],
    branches: [{
        id: 'branch:root', name: '主世界线', events: [
            {
                id: 'event:foundation', at: { year: 0 }, order: 0, title: '建立黎明王国',
                tags: ['建立'], relatedCountryIds: ['country:dawn'],
                changes: [{ type: 'territory-overlay', targetCountryId: 'country:dawn', sourceComponentId: 'component:e2e', stroke: [{ u: 0.45, v: 0.5 }], affectedCells: { encoding: 'rle-v1', runs: [{ start: 330_000, length: 500 }] } }],
            },
            {
                id: 'event:expansion', at: { year: 50 }, order: 0, title: '向东扩张',
                tags: ['扩张'], relatedCountryIds: ['country:dawn'],
                changes: [{ type: 'territory-overlay', targetCountryId: 'country:dawn', sourceComponentId: 'component:e2e', stroke: [{ u: 0.55, v: 0.5 }], affectedCells: { encoding: 'rle-v1', runs: [{ start: 330_500, length: 250 }] } }],
            },
            {
                id: 'event:loss', at: { year: 100 }, order: 0, title: '东境失地',
                tags: ['失地'], relatedCountryIds: ['country:dawn'],
                changes: [{ type: 'territory-overlay', targetCountryId: 'country:unclaimed', sourceComponentId: 'component:e2e', stroke: [{ u: 0.52, v: 0.5 }], affectedCells: { encoding: 'rle-v1', runs: [{ start: 330_600, length: 100 }] } }],
            },
        ],
    }],
    rootBranchId: 'branch:root',
} as const;

async function seedProject(page: Page): Promise<void> {
    await page.goto('/');
    await page.evaluate(async (project) => {
        localStorage.setItem('kingdom-painter:onboarding-dismissed-v1', '1');
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('kingdom-painter', 1);
            request.onupgradeneeded = () => {
                if (!request.result.objectStoreNames.contains('projects')) request.result.createObjectStore('projects');
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        await new Promise<void>((resolve, reject) => {
            const transaction = database.transaction('projects', 'readwrite');
            transaction.objectStore('projects').put(JSON.stringify(project), 'current-project');
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
        });
        database.close();
    }, PROJECT);
    await page.reload();
    await expect(page.getByRole('status')).toContainText('已恢复本地工程');
}

test('建立、扩张、失地、分支、恢复与导出串联通过', async ({ page }) => {
    await seedProject(page);

    await expect(page.getByRole('button', { name: '主世界线 3 个事件' })).toBeVisible();
    await page.getByRole('button', { name: /^历史 3$/ }).click();
    const history = page.getByLabel('历史事件列表');
    await expect(history.getByRole('button')).toHaveCount(3);
    await expect(history).toContainText('建立黎明王国');
    await expect(history).toContainText('向东扩张');
    await history.getByRole('button', { name: /东境失地/ }).click();

    await page.getByRole('button', { name: '世界', exact: true }).click();
    await page.getByRole('button', { name: '+ 分支' }).click();
    await page.getByLabel('世界线名称').fill('和平世界线');
    await page.getByRole('button', { name: '创建并切换' }).click();
    await expect(page.getByRole('button', { name: '和平世界线 3 个事件' })).toBeVisible();

    await page.getByRole('button', { name: /标注 · B/ }).click();
    await page.getByRole('button', { name: '文字', exact: true }).click();
    await page.getByLabel('标注文字').fill('仅分支可见');
    const canvas = page.getByLabel('世界地图画布');
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await canvas.click({ position: { x: box!.width / 2, y: box!.height / 2 } });
    await expect(page.getByText(/已放置文字标注“仅分支可见”/)).toBeVisible();
    await page.getByRole('button', { name: '世界', exact: true }).click();
    await expect(page.getByRole('button', { name: '和平世界线 4 个事件' })).toBeVisible();
    await page.getByRole('button', { name: '主世界线 3 个事件' }).click();
    await expect(page.getByRole('button', { name: '主世界线 3 个事件' })).toHaveClass(/active/);

    const projectDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出项目' }).click();
    await expect((await projectDownload).suggestedFilename()).toMatch(/\.kingdom\.json$/);

    await page.getByLabel('PNG 分辨率').selectOption('1280x720');
    const pngDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出 PNG' }).click();
    await expect((await pngDownload).suggestedFilename()).toMatch(/\.png$/);

    await page.waitForTimeout(700);
    await page.reload();
    await expect(page.getByRole('button', { name: '主世界线 3 个事件' })).toBeVisible();
    await expect(page.getByRole('button', { name: '和平世界线 4 个事件' })).toBeVisible();
});
