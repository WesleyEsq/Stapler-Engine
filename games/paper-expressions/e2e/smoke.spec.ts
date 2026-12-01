import { expect, test, type Page } from '@playwright/test';

interface ErrorCollectors {
  pageErrors: string[];
  consoleErrors: string[];
  failedResponses: string[];
}

function attachErrorCollectors(page: Page): ErrorCollectors {
  const collectors: ErrorCollectors = {
    pageErrors: [],
    consoleErrors: [],
    failedResponses: [],
  };
  page.on('pageerror', (err) => collectors.pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      collectors.consoleErrors.push(msg.text());
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      collectors.failedResponses.push(`${res.status()} ${res.url()}`);
    }
  });
  return collectors;
}

function expectNoRuntimeErrors(collectors: ErrorCollectors): void {
  expect(collectors.pageErrors, 'Unexpected uncaught page errors').toEqual([]);
  expect(collectors.consoleErrors, 'Unexpected console.error messages').toEqual([]);
  expect(collectors.failedResponses, 'Unexpected HTTP >= 400 asset requests').toEqual([]);
}

async function advanceIntroToMainStudio(page: Page): Promise<void> {
  const uiRoot = page.locator('.stapler-ui-root');
  await expect(uiRoot).toHaveAttribute('data-engine-mode', 'DIALOGUE');
  await expect(uiRoot).toHaveAttribute('data-environment', 'vn_bus_stop_intro');

  for (let i = 0; i < 30; i += 1) {
    const mode = await uiRoot.getAttribute('data-engine-mode');
    if (mode === 'EXPLORE') break;
    if (mode === 'DIALOGUE') {
      await page.keyboard.press('Space');
    }
    await page.waitForFunction(
      () => {
        const el = document.querySelector('.stapler-ui-root');
        return el !== null;
      },
      undefined,
      { timeout: 2000 },
    );
  }

  await expect(uiRoot).toHaveAttribute('data-engine-mode', 'EXPLORE', { timeout: 15_000 });
  await expect(uiRoot).toHaveAttribute('data-environment', 'main_studio');
}

test.describe('Paper expressions E2E smoke suite', () => {
  test('boots into opening VN scene with loaded CG, WebGL canvas, and zero runtime or HTTP errors', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    await page.goto('/');

    const uiRoot = page.locator('.stapler-ui-root');
    await expect(uiRoot).toHaveAttribute('data-engine-mode', 'DIALOGUE');
    await expect(uiRoot).toHaveAttribute('data-environment', 'vn_bus_stop_intro');

    const canvas = page.locator('#viewport canvas');
    await expect(canvas).toBeVisible();
    const canvasBox = await canvas.boundingBox();
    expect(canvasBox?.width ?? 0).toBeGreaterThan(200);
    expect(canvasBox?.height ?? 0).toBeGreaterThan(200);

    const cgImg = page.locator('.stapler-cg-img.is-visible');
    await expect(cgImg).toBeVisible();
    await expect
      .poll(() => cgImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
      .toBe(true);

    const dialogueBox = page.locator('.stapler-dialogue-box');
    await expect(dialogueBox).toBeVisible();
    await expect(page.locator('.stapler-dialogue-text')).not.toHaveText('');

    expectNoRuntimeErrors(errors);
  });

  test('toggles dialogue UI visibility with H and transitions from VN intro into 3D main_studio', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    await page.goto('/');

    const uiRoot = page.locator('.stapler-ui-root');
    const dialogueLayer = page.locator('.stapler-dialogue-layer');
    await expect(uiRoot).toHaveAttribute('data-engine-mode', 'DIALOGUE');

    await page.keyboard.press('KeyH');
    await expect(dialogueLayer).toHaveClass(/is-ui-hidden/);

    await page.keyboard.press('KeyH');
    await expect(dialogueLayer).not.toHaveClass(/is-ui-hidden/);

    await advanceIntroToMainStudio(page);
    await expect(dialogueLayer).toBeHidden();
    expectNoRuntimeErrors(errors);
  });

  test('switches language live in Pause Menu and persists settings + Slot 1 save across page reload', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    await page.goto('/');
    await advanceIntroToMainStudio(page);

    const uiRoot = page.locator('.stapler-ui-root');

    // Open Pause Menu and switch locale en -> es live
    await page.keyboard.press('Escape');
    await expect(uiRoot).toHaveAttribute('data-engine-mode', 'PAUSED');
    await expect(page.getByTestId('pause-title')).toHaveText('Paused');

    await page.getByTestId('pause-tab-settings').click();
    await page.getByTestId('pause-language-select').selectOption('es');
    await expect(page.getByTestId('pause-title')).toHaveText('Pausa');

    // Save current main_studio state into Slot 1
    await page.getByTestId('pause-tab-saves').click();
    await page.getByTestId('save-slot-1-save').click();
    await expect(page.getByTestId('save-slot-1-load')).toBeEnabled();

    // Reload browser and verify IndexedDB persisted both language and Slot 1 save
    await page.reload();
    await expect(uiRoot).toHaveAttribute('data-engine-mode', 'DIALOGUE');
    await expect(uiRoot).toHaveAttribute('data-environment', 'vn_bus_stop_intro');

    await page.keyboard.press('Escape');
    await expect(uiRoot).toHaveAttribute('data-engine-mode', 'PAUSED');
    await expect(page.getByTestId('pause-title')).toHaveText('Pausa');

    await page.getByTestId('save-slot-1-load').click();
    await expect(uiRoot).toHaveAttribute('data-engine-mode', 'EXPLORE', { timeout: 15_000 });
    await expect(uiRoot).toHaveAttribute('data-environment', 'main_studio');

    expectNoRuntimeErrors(errors);
  });

  test('keeps WebGL canvas and dialogue box inside viewport bounds across desktop and compact sizes', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);
    await page.goto('/');

    const uiRoot = page.locator('.stapler-ui-root');
    await expect(uiRoot).toHaveAttribute('data-engine-mode', 'DIALOGUE');

    for (const vp of [
      { width: 1280, height: 720 },
      { width: 800, height: 600 },
    ]) {
      await page.setViewportSize(vp);

      const canvasBox = await page.locator('#viewport canvas').boundingBox();
      expect(canvasBox).not.toBeNull();
      expect(canvasBox!.width).toBeGreaterThanOrEqual(vp.width - 2);
      expect(canvasBox!.height).toBeGreaterThanOrEqual(vp.height - 2);

      const box = await page.locator('.stapler-dialogue-box').boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
      expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);
    }

    expectNoRuntimeErrors(errors);
  });
});
