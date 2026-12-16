import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('admin creates a nested folder, changes view and removes only the requested image', async ({
  page,
}) => {
  const setup = await (await page.request.get('/api/v1/setup')).json();
  if (!setup.installed) {
    const account = { username: 'owner', password: 'browser-test-password-123' };
    await page.request.post('/api/v1/setup', {
      data: { ...account, token: (await readFile('.cache/e2e-token.txt', 'utf8')).trim() },
    });
    await page.request.post('/api/v1/auth/login', { data: account });
  } else {
    await page
      .context()
      .addCookies(JSON.parse(await readFile('.cache/e2e-session.json', 'utf8')).cookies);
  }
  const headers = {
    'X-CSRF-Token': (await (await page.request.get('/api/v1/auth/me')).json()).csrf,
  };
  const root = await page.request.post('/api/v1/admin/folders', {
    headers,
    data: { name: '图集父目录' },
  });
  const parent = (await root.json()).id;
  await page.goto('/admin/folders?folder=' + parent);
  await page.getByRole('button', { name: '新建文件夹', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('上级文件夹')).toHaveValue(parent);
  await dialog.getByLabel('文件夹名称').fill('子图集');
  await dialog.getByRole('button', { name: '创建文件夹' }).click();
  const child = page.getByRole('link', { name: /子图集/ });
  await child.click();
  await page.getByRole('link', { name: '返回上级文件夹 图集父目录' }).click();
  await expect(page.getByRole('heading', { name: '图集父目录', exact: true })).toBeVisible();
  await child.click();
  await page.getByRole('tab', { name: '权限' }).click();
  await page.getByLabel('文件夹自身权限').selectOption('public');
  await expect(page.getByText('保存后私有', { exact: true })).toBeVisible();
  await expect(page.getByText(/上级文件夹为私有，保存后/)).toBeVisible();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' && response.url().includes('/admin/folders/'),
  );
  await page.getByRole('button', { name: '保存设置' }).click();
  expect(await (await saved).json()).toMatchObject({
    visibility: 'public',
    effective_visibility: 'private',
  });
  await page.getByRole('tab', { name: '图片', exact: true }).click();
  await page.getByRole('button', { name: '上传图片', exact: true }).first().click();
  await expect(dialog.getByRole('group', { name: '目标文件夹' })).toHaveText('图集父目录 / 子图集');
  await expect(dialog.getByLabel('使用文件夹 / 系统默认处理策略')).toBeVisible();
  const buffer = await readFile('.cache/e2e-image.png');
  await dialog
    .getByLabel('选择上传图片')
    .setInputFiles(
      ['keep.png', 'drop.png'].map((name) => ({ name, mimeType: 'image/png', buffer })),
    );
  await expect(dialog.getByText('上传成功', { exact: true })).toHaveCount(2, { timeout: 20000 });
  await expect(dialog.getByText('已成功 2 / 2', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  await page.getByRole('button', { name: '列表视图' }).click();
  await page.getByLabel('选择 keep.png').check();
  await page.getByRole('button', { name: '查看 drop.png' }).click();
  for (let i = 0; i < 4; i++) await dialog.getByRole('button', { name: '缩小' }).click();
  await expect(dialog.getByRole('button', { name: '恢复适应窗口' })).toHaveText('20%');
  await dialog.getByRole('button', { name: '详情与复制链接' }).click();
  await dialog.getByRole('button', { name: '移入回收站' }).click();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  await page.getByRole('button', { name: '删除图片 drop.png' }).click();
  await expect(dialog).toContainText('drop.png');
  await dialog.getByRole('button', { name: '确认执行' }).click();
  await expect(page.getByLabel('选择 drop.png')).toHaveCount(0);
  await expect(page.getByLabel('选择 keep.png')).toBeChecked();
  await page.goto('/admin/trash');
  await page.getByLabel('搜索回收站').fill('drop.png');
  await expect(page.getByLabel('选择 drop.png')).toBeVisible();
  await expect(page.getByRole('button', { name: '清空回收站' })).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 800 });
  const row = page.getByRole('row').filter({ hasText: 'drop.png' });
  await expect(row.getByRole('button', { name: '恢复', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(row.getByRole('button', { name: '彻底删除' })).toBeInViewport({ ratio: 1 });
  await row.getByRole('button', { name: '预览 drop.png' }).click();
  await expect(dialog.getByRole('img')).toHaveAttribute('src', /\/trash-preview$/);
  await expect(dialog.getByRole('button', { name: '下一张' })).toBeHidden();
  await dialog.getByRole('button', { name: '放大', exact: true }).click();
  await expect(dialog.getByRole('button', { name: '恢复适应窗口' })).toHaveText('125%');
  await dialog.getByRole('button', { name: '详情与复制链接' }).click();
  await expect(dialog.getByRole('button', { name: '复制直链', exact: true })).toBeInViewport({
    ratio: 1,
  });
  await page.keyboard.press('Escape');
  await page.getByLabel('全选本页回收站图片').check();
  await expect(page.getByLabel('选择 drop.png')).toBeChecked();
  await page.locator('.trash-selection').getByRole('button', { name: '彻底删除' }).click();
  await expect(dialog).toContainText('彻底删除 1 项资源');
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '取消选择' }).click();
  await expect(page.getByLabel('选择 drop.png')).not.toBeChecked();
});
