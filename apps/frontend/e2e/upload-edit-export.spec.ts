import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('uploads a CV, saves an edit across reload, and exports a PDF', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.setViewportSize({ width: 360, height: 800 });
  const homeResponse = await page.goto('/');
  expect(homeResponse?.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(homeResponse?.headers()['x-content-type-options']).toBe('nosniff');
  expect(homeResponse?.headers()['x-frame-options']).toBe('DENY');
  expect(homeResponse?.headers()['x-powered-by']).toBeUndefined();
  await page.getByRole('button', { name: 'Try an anonymized sample CV' }).click();
  await expect(page.getByRole('heading', { name: 'Review parsed sections' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.getByRole('button', { name: 'Start editing' }).click();
  const fullName = page.getByRole('textbox', { name: 'Full name' });
  const editedName = 'Lê Minh Khôi — E2E edit';
  await fullName.fill(editedName);
  const longEmail = 'candidate.with.a.long.name.and.multiple.segments@example.com';
  await page.getByRole('textbox', { name: 'Email' }).fill(longEmail);
  await page.getByRole('button', { name: 'Add link' }).click();
  const longUrl = `https://example.com/${'long-path-segment-'.repeat(6)}`;
  await page.getByRole('textbox', { name: 'URL' }).last().fill(longUrl);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await expect
    .poll(() =>
      page.evaluate(
        ({ name, email, url }) => {
          const draft = Object.values(localStorage).join(' ');
          return draft.includes(name) && draft.includes(email) && draft.includes(url);
        },
        { name: editedName, email: longEmail, url: longUrl },
      ),
    )
    .toBe(true);

  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Full name' })).toHaveValue(
    'Lê Minh Khôi — E2E edit',
  );
  await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue(longEmail);
  await expect(page.getByRole('textbox', { name: 'URL' }).last()).toHaveValue(longUrl);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.setViewportSize({ width: 1440, height: 1000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole('button', { name: 'Preview & export' }).click();
  await expect(page.getByRole('heading', { name: 'Export your edited CV as PDF' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

  const downloadedPath = await download.path();
  expect(downloadedPath).not.toBeNull();
  if (!downloadedPath) throw new Error('The PDF download did not produce a file.');
  const pdfBytes = await readFile(downloadedPath);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  await expect(page.getByText('PDF downloaded', { exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('shows a retryable parse error and retries only when the user asks', async ({ page }) => {
  let parseRequestCount = 0;
  await page.route('http://127.0.0.1:3101/api/parse', async (route) => {
    parseRequestCount += 1;
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Something went wrong while parsing this PDF. Please try again.',
        },
      }),
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Try an anonymized sample CV' }).click();
  await expect(
    page.getByText('Something went wrong while parsing this PDF. Please try again.'),
  ).toBeVisible();

  await page.waitForTimeout(300);
  expect(parseRequestCount).toBe(1);

  await page.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => parseRequestCount).toBe(2);
  await expect(
    page.getByText('Something went wrong while parsing this PDF. Please try again.'),
  ).toBeVisible();
});

test('shows a terminal upload error without a futile Try again button', async ({ page }) => {
  await page.route('http://127.0.0.1:3101/api/parse', async (route) => {
    await route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'INVALID_FILE_TYPE',
          message: 'Only PDF files (.pdf) are supported.',
        },
      }),
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Try an anonymized sample CV' }).click();
  await expect(page.getByText('Only PDF files (.pdf) are supported.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Choose another file' })).toBeVisible();
});
