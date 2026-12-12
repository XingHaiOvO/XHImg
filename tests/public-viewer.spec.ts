import { expect, test } from '@playwright/test';

const images = ['山间', '海边', '林中'].map((name, index) => ({
  id: String(index),
  name,
  format: 'webp',
  width: 2172,
  height: 724,
  url: '/coast.webp?image=' + index,
  thumbnailUrl: '/coast.webp?thumb=' + index,
  thumbnailState: 'ready',
}));

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/public/images?*', (route) =>
    route.fulfill({ json: { items: images, total: images.length } }),
  );
});

test('mobile header follows scroll and keeps theme and navigation keyboard accessible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await page.goto('/');
  const header = page.getByRole('banner');
  await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.evaluate(() => window.scrollTo(0, 120));
  await expect(header).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect.poll(async () => (await header.boundingBox())!.y).toBe(0);
  await header.getByRole('button', { name: '主题：跟随系统' }).click();
  await header.getByRole('button', { name: '深色', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const toggle = header.getByRole('button', { name: '切换导航' });
  await toggle.press('Enter');
  const nav = header.getByRole('navigation');
  await expect(nav.getByRole('link', { name: '首页' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await nav.getByRole('link', { name: '图库' }).click();
  await expect(page).toHaveURL(/\/gallery$/);
  await expect(nav).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('back to top stays in the viewport and clears the mobile footer links', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs');
  const button = page.getByRole('button', { name: '返回顶部' });
  await expect(button).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect(button).toBeVisible();
  const position = (await button.boundingBox())!;
  expect(position.x + position.width).toBeGreaterThan(280);
  expect(position.y + position.height).toBeGreaterThan(600);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const links = page.getByRole('navigation', { name: '页脚导航' });
  await expect(links).toBeInViewport();
  expect(await button.boundingBox()).toEqual(position);
  const nav = (await links.boundingBox())!;
  expect(nav.x + nav.width).toBeLessThan(position.x);
  await button.click();
  await expect(button).toBeHidden();
  await expect(page.locator('header .brand')).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('public viewer bounds zoom, switches within results and returns focus', async ({ page }) => {
  await page.goto('/gallery');
  const tile = page.getByRole('button', { name: '查看 海边' });
  await tile.click();
  const viewer = page.getByRole('dialog');
  const zoom = viewer.getByRole('button', { name: '恢复适应窗口' });
  const photo = viewer.getByRole('img');
  await expect(photo).toHaveAttribute('src', images[1].url);
  const width = () => photo.evaluate((el) => el.getBoundingClientRect().width / el.clientWidth);
  for (let i = 0; i < 5; i++) await page.keyboard.press('-');
  await expect(zoom).toHaveText('20%');
  await expect(viewer.getByRole('button', { name: '缩小' })).toBeDisabled();
  await expect.poll(width).toBeCloseTo(0.2);
  await zoom.click();
  await expect(zoom).toHaveText('100%');
  for (let i = 0; i < 13; i++) await page.keyboard.press('=');
  await expect(zoom).toHaveText('400%');
  await expect.poll(width).toBeCloseTo(4);
  await page.keyboard.press('ArrowRight');
  await expect(zoom).toHaveText('100%');
  await expect(viewer).toHaveAccessibleName('林中');
  await viewer.getByRole('button', { name: '下一张' }).click();
  await expect(viewer).toHaveAccessibleName('山间');
  await viewer.getByRole('button', { name: '切换至 海边' }).click();
  await expect(photo).toHaveAttribute('src', images[1].url);
  await viewer.getByRole('button', { name: '详情与复制链接' }).click();
  await expect(viewer.getByRole('button', { name: '复制直链' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(tile).toBeFocused();
});

test('mobile pinch, swipe and drag coexist with the thumbnail strip', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/gallery');
  await page.getByRole('button', { name: '查看 山间' }).click();
  const viewer = page.getByRole('dialog');
  const zoom = viewer.getByRole('button', { name: '恢复适应窗口' });
  const cdp = await page.context().newCDPSession(page);
  const gesture = async (from: number[], to: number[]) => {
    const points = (xs: number[]) => xs.map((x, id) => ({ x, y: 390, id }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(from) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(to) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await gesture([45, 345], [180, 210]);
  await expect(zoom).toHaveText('20%');
  await gesture([280], [100]);
  await expect(viewer).toHaveAccessibleName('海边');
  await expect(zoom).toHaveText('100%');
  await gesture([140, 240], [90, 290]);
  await expect(zoom).toHaveText('200%');
  const photo = viewer.getByRole('img');
  const before = await photo.boundingBox();
  await gesture([130], [230]);
  await expect(viewer).toHaveAccessibleName('海边');
  await expect.poll(async () => (await photo.boundingBox())!.x).toBeGreaterThan(before!.x);
});

test('home headline fits wide screens and small service lists fill the row', async ({ page }) => {
  await page.setViewportSize({ width: 1986, height: 1087 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const services = images.slice(0, 2).map(({ id, name }) => ({
    id,
    name,
    url: '/api/v1/random/' + id,
  }));
  let title = 'XHImg';
  await page.route('**/api/v1/public/settings', (route) =>
    route.fulfill({ json: { title, description: 'test', homeBackgroundUrl: '/coast.webp' } }),
  );
  await page.route('**/api/v1/public/services', (route) =>
    route.fulfill({ json: { items: services } }),
  );
  await page.route('**/api/v1/random/*', (route) => route.fulfill({ json: images[0] }));
  await page.goto('/');
  const heading = page.locator('.home-banner h1');
  const cards = page.locator('.service-card');
  const grid = page.locator('.service-grid');
  await expect(cards).toHaveCount(2);
  await expect(heading).toHaveText('一次整理，随处调用。');
  await expect(heading).toHaveCSS('overflow-y', 'visible');
  const lines = await heading.evaluate(
    (el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
  );
  expect(lines).toBeCloseTo(1, 1);
  const row = (await grid.boundingBox())!;
  const first = (await cards.first().boundingBox())!;
  const last = (await cards.last().boundingBox())!;
  expect(first.y).toBe(last.y);
  expect(first.width).toBeCloseTo(last.width, 0);
  expect(last.x + last.width).toBeCloseTo(row.x + row.width, 0);

  services.pop();
  title = '自定义站点名称'.repeat(5);
  await page.reload();
  await expect(heading).toHaveText(title);
  await expect(cards).toHaveCount(1);
  expect((await cards.boundingBox())!.width).toBeCloseTo((await grid.boundingBox())!.width, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  const banner = (await page.locator('.home-banner').boundingBox())!;
  const links = (await page.locator('.home-links').boundingBox())!;
  expect(links.y).toBeGreaterThan(
    (await heading.boundingBox())!.y + (await heading.boundingBox())!.height,
  );
  expect(links.y + links.height).toBeLessThan(banner.y + banner.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('refresh highlight stays on its own control and grouped refresh uses each endpoint', async ({
  page,
}) => {
  const services = images
    .slice(0, 2)
    .map(({ id, name }) => ({ id, name, url: '/api/v1/random/' + id }));
  const calls = [0, 0];
  await page.route('**/api/v1/public/services', (route) =>
    route.fulfill({ json: { items: services } }),
  );
  await page.route('**/api/v1/random/*', (route) => {
    const index = Number(new URL(route.request().url()).pathname.split('/').pop());
    calls[index]++;
    return route.fulfill({ json: images[index] });
  });
  await page.goto('/');
  await expect.poll(() => calls).toEqual([1, 1]);
  const refresh = page.getByRole('button', { name: '刷新 山间 预览' });
  const background = () => refresh.evaluate((el) => getComputedStyle(el).backgroundColor);
  const initial = await background();
  await page.getByRole('button', { name: '刷新 山间 图片' }).hover();
  expect(await background()).toBe(initial);
  await refresh.hover();
  await expect.poll(background).not.toBe(initial);
  await page.getByRole('button', { name: '换一组' }).click();
  await expect.poll(() => calls).toEqual([2, 2]);
  await expect.poll(background).toBe(initial);
  await page.getByRole('link', { name: '接口文档' }).last().click();
  await expect(page.locator('pre').first()).toContainText('/api/v1/random/1');
  await page.getByRole('button', { name: '山间', exact: true }).click();
  await expect(page.locator('pre').first()).toContainText('/api/v1/random/0');
});
