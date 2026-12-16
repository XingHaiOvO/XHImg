import { expect, test } from '@playwright/test';

test('long folder choices fit a narrow screen and Escape keeps the form draft', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { username: 'owner', csrf: 'test' } }),
  );
  await page.route('**/api/v1/admin/folders', (route) =>
    route.fulfill({
      json: {
        items: [
          { id: 'parent', name: '旅行相册', parent_id: null, count: 0, size: 0 },
          {
            id: 'child',
            name: '超长文件夹名称'.repeat(12),
            parent_id: 'parent',
            effective_visibility: 'private',
            count: 0,
            size: 0,
          },
        ],
      },
    }),
  );
  await page.route('**/api/v1/admin/storage-backends', (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.route('**/api/v1/admin/images?*', (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );
  await page.goto('/admin/folders?folder=child');
  const filter = page.getByLabel('选择资源文件夹');
  await expect(filter).toHaveValue('child');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: '新建文件夹', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const name = dialog.getByLabel('文件夹名称');
  const parent = dialog.getByLabel('上级文件夹');
  await expect(name).toBeFocused();
  await expect(dialog.getByRole('button', { name: '创建文件夹' })).toBeDisabled();
  await name.fill('保留草稿');
  await expect(parent).toHaveValue('child');
  await dialog.getByLabel('自身权限', { exact: true }).selectOption('public');
  await expect(dialog.getByRole('status')).toHaveText('实际私有');
  await expect(dialog.getByText(/上级文件夹为私有/)).toBeVisible();
  if (await page.evaluate(() => CSS.supports('appearance: base-select'))) {
    await parent.click();
    const selected = parent.locator('option:checked');
    await expect(selected).toBeVisible();
    const box = await selected.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    await page.keyboard.press('Escape');
    await expect(selected).toBeHidden();
    await expect(name).toHaveValue('保留草稿');
    await parent.click();
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
  } else await parent.selectOption('');
  await expect(parent).toHaveValue('');
  await expect(dialog.getByRole('status')).toHaveText('实际公开');
  await expect(dialog.getByText('根目录 / 保留草稿', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('service creation checks folder visibility and focuses newly added rules', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { username: 'owner', csrf: 'test' } }),
  );
  await page.route('**/api/v1/admin/random-services', (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.route('**/api/v1/admin/folders', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: 'root',
            name: '旅行',
            parent_id: null,
            effective_visibility: 'public',
            count: 0,
            size: 0,
          },
          {
            id: 'child',
            name: '随拍',
            parent_id: 'root',
            effective_visibility: 'private',
            count: 0,
            size: 0,
          },
        ],
      },
    }),
  );
  await page.goto('/admin/services');
  await page.getByRole('button', { name: '创建服务', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const save = dialog.getByRole('button', { name: '保存服务' });
  await dialog.getByLabel('服务名称').fill('旅行随机图');
  await dialog.getByLabel('服务类型').selectOption('folder');
  await dialog.getByLabel('来源文件夹').selectOption('child');
  await dialog.getByLabel('访问策略').selectOption('public');
  await expect(dialog.getByRole('alert')).toContainText('私有文件夹');
  await expect(save).toBeDisabled();
  await dialog.getByLabel('访问策略').selectOption('private');
  await expect(save).toBeEnabled();
  await dialog.getByRole('button', { name: '添加规则' }).click();
  await expect(dialog.getByLabel('规则 1 类型')).toBeFocused();
  await expect(dialog.getByLabel('规则 1 文件夹')).toBeInViewport();
  await expect(dialog.getByLabel('规则 1 文件夹').locator('option[value="child"]')).toHaveText(
    '旅行 / 随拍',
  );
  await expect(save).toBeInViewport();
  await dialog.getByRole('button', { name: '删除规则 1' }).click();
  await expect(dialog.getByLabel('规则 1 类型')).toHaveCount(0);
});
