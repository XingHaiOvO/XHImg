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

test('gallery layout preserves image order, search and filters on narrow screens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const items = [
    { ...images[0], width: 800, height: 1000 },
    { ...images[1], width: 1200, height: 800 },
  ];
  await page.route('**/api/v1/public/folders', (route) =>
    route.fulfill({ json: { items: [{ id: 'nature', name: '自然风景与城市街景' }] } }),
  );
  await page.route('**/api/v1/public/images?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    const matches = query.get('search') ? [] : items;
    return route.fulfill({ json: { items: matches, total: matches.length } });
  });
  await page.goto('/gallery?folderId=nature&mediaType=image&sort=oldest');
  const portrait = page.getByRole('button', { name: '查看 山间' });
  const landscape = page.getByRole('button', { name: '查看 海边' });
  await expect(portrait).toBeVisible();
  expect((await portrait.boundingBox())!.width).toBeLessThan(
    (await landscape.boundingBox())!.width,
  );
  await page.getByRole('button', { name: '紧凑网格' }).click();
  expect((await portrait.boundingBox())!.width).toBeCloseTo(
    (await landscape.boundingBox())!.width,
    0,
  );
  await portrait.click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('海边');
  await page.keyboard.press('Escape');
  await expect(portrait).toBeFocused();
  const search = page.getByRole('searchbox');
  await search.fill('不存在');
  await search.press('Enter');
  await expect(page.getByText('没有找到匹配的资源')).toBeVisible();
  await page.getByRole('button', { name: '清空搜索' }).click();
  await expect(search).toBeFocused();
  await expect(portrait).toBeVisible();
  await expect(page).toHaveURL(/folderId=nature&mediaType=image&sort=oldest$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: '清除筛选' }).click();
  await expect(page).toHaveURL(/\/gallery$/);
  await expect(page.getByRole('button', { name: '紧凑网格' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('gallery retries from the start on legacy page links and only offers load more', async ({
  page,
}) => {
  let failed = false;
  const firstPage = Array.from({ length: 40 }, (_, id) => ({
    ...images[0],
    id: String(id),
    name: '风景 ' + id,
  }));
  await page.route('**/api/v1/public/images?*', (route) => {
    if (!failed) {
      failed = true;
      return route.fulfill({ status: 503, json: { error: { message: '请稍后重试' } } });
    }
    const next = new URL(route.request().url()).searchParams.get('page') === '2';
    return route.fulfill({
      json: { items: next ? [{ ...images[1], id: '40' }] : firstPage, total: 41 },
    });
  });
  await page.goto('/gallery?sort=oldest&page=2');
  await expect(page.getByRole('alert')).toContainText('请稍后重试');
  await page.getByRole('button', { name: '重新加载' }).click();
  await expect(page.locator('.gallery-item')).toHaveCount(40);
  await expect(page.getByRole('navigation', { name: '分页' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /上一页|下一页/ })).toHaveCount(0);
  await page.getByRole('button', { name: '加载更多' }).click();
  await expect(page.locator('.gallery-item')).toHaveCount(41);
  await expect(page.getByRole('button', { name: '查看 海边' })).toBeVisible();
  await expect(page).toHaveURL(/sort=oldest$/);
});

test('gallery appends in place, retries the same page and browses across page boundaries', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const items = Array.from({ length: 81 }, (_, i) => ({
    ...images[0],
    id: String(i),
    name: '照片 ' + i,
  }));
  let attempts = 0;
  await page.route('**/api/v1/public/images?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    const current = Number(query.get('page'));
    if (current === 2 && ++attempts === 1)
      return route.fulfill({ status: 503, json: { error: { message: '请稍后重试' } } });
    const start = (current - 1) * 40;
    return route.fulfill({ json: { items: items.slice(start, start + 40), total: items.length } });
  });
  await page.goto('/gallery?sort=oldest');
  const more = page.getByRole('button', { name: '加载更多' });
  const tiles = page.locator('.gallery-item');
  await expect(tiles).toHaveCount(40);
  await more.click();
  await expect(page.getByRole('alert')).toContainText('请稍后重试');
  await expect(tiles).toHaveCount(40);
  const y = await page.evaluate(() => window.scrollY);
  await page.getByRole('button', { name: '重试加载' }).click();
  await expect(tiles).toHaveCount(80);
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
  await page.getByRole('button', { name: '查看 照片 39', exact: true }).click();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('照片 40');
  await page.keyboard.press('Escape');
  await more.press('Enter');
  await expect(tiles).toHaveCount(81);
  await expect(tiles.last().getByRole('button')).toBeFocused();
  await expect(more).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: '分页' })).toHaveCount(0);
  await expect(page).toHaveURL(/sort=oldest$/);
});

test('gallery keeps filters on append and clears appended results when filters change', async ({
  page,
}) => {
  const first = Array.from({ length: 40 }, (_, i) => ({ ...images[0], id: String(i) }));
  await page.route('**/api/v1/public/images?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    if (query.get('sort') !== 'oldest' || query.get('mediaType') !== 'image')
      return route.fulfill({ json: { items: images, total: 3 } });
    const next = [first[39], { ...images[1], id: '40' }];
    return route.fulfill({ json: { items: query.get('page') === '2' ? next : first, total: 42 } });
  });
  await page.goto('/gallery?mediaType=image&sort=oldest');
  const tiles = page.locator('.gallery-item');
  await page.getByRole('button', { name: '加载更多' }).click();
  await expect(tiles).toHaveCount(41);
  await page.getByRole('button', { name: '紧凑网格' }).click();
  await expect(tiles).toHaveCount(41);
  await page.getByRole('combobox', { name: '图片排序' }).selectOption('name');
  await expect(tiles).toHaveCount(3);
  await expect(page.getByRole('button', { name: '加载更多' })).toHaveCount(0);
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
  await header.getByRole('button', { name: '主题：跟随系统' }).press('ArrowDown');
  await expect(header.getByRole('button', { name: '跟随系统', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(header.getByRole('button', { name: '深色', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(header.getByRole('button', { name: '主题：深色' })).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const toggle = header.getByRole('button', { name: '切换导航' });
  await toggle.press('Enter');
  const nav = header.getByRole('navigation');
  await expect(nav.getByRole('link', { name: '首页' })).toBeFocused();
  await page.keyboard.press('End');
  await expect(nav.getByRole('link', { name: 'API 文档' })).toBeFocused();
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
  await page.getByRole('combobox', { name: '选择随机服务' }).selectOption({ label: '山间' });
  await expect(page.locator('pre').first()).toContainText('/api/v1/random/0');
  expect(calls).toEqual([2, 2]);
});

test('public docs keep service, response type, address and copied examples in sync', async ({
  page,
}) => {
  const items = [
    { id: 'a', name: '风景', url: '/api/v1/random/landscape', mediaType: 'image' },
    { id: 'b', name: '短片', url: '/api/v1/random/clips', mediaType: 'video' },
    { id: 'c', name: '混合', url: '/api/v1/random/mixed', mediaType: 'mixed' },
  ];
  await page.route('**/api/v1/public/services', (route) => route.fulfill({ json: { items } }));
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async (text) => {
      window.name = text;
    };
  });
  await page.goto('/docs?endpoint=/api/v1/random/clips');
  const service = page.getByRole('combobox', { name: '选择随机服务' });
  await expect(service).toHaveValue(items[1].url);
  const demo = page.locator('#random-images');
  const image = demo.getByRole('button', { name: '图片直出' });
  const video = demo.getByRole('button', { name: '视频地址' });
  await expect(image).toHaveCount(0);
  await video.click();
  await demo.getByRole('button', { name: 'JavaScript' }).click();
  const url = new URL(items[1].url + '?mode=json&mediaType=video', page.url()).href;
  await expect(demo.getByRole('link', { name: '打开接口' })).toHaveAttribute('href', url);
  await demo.getByRole('button', { name: '复制请求地址' }).click();
  await expect.poll(() => page.evaluate(() => window.name)).toBe(url);
  await demo.getByRole('button', { name: '复制代码' }).click();
  await expect
    .poll(() => page.evaluate(() => window.name))
    .toBe(await demo.locator('pre').textContent());
  await expect(demo.locator('pre')).toContainText(url);
  await service.selectOption(items[0].url);
  await expect(video).toHaveCount(0);
  await expect(demo.locator('pre')).toContainText(items[0].url + '?mode=image');
  await service.selectOption(items[2].url);
  await expect(video).toBeVisible();
  await image.click();
  await demo.getByRole('button', { name: 'HTML' }).click();
  await expect(demo.locator('pre')).toContainText(items[2].url + '?mode=image');
  await demo.getByRole('button', { name: '服务默认' }).click();
  await expect(demo.getByRole('link', { name: '打开接口' })).toHaveAttribute(
    'href',
    new URL(items[2].url, page.url()).href,
  );
});

test('public docs support direct section links and narrow screen navigation', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/docs#authorized-upload');
  const nav = page.getByRole('navigation', { name: '文档目录' });
  await expect(nav.getByRole('link', { name: '授权上传' })).toHaveAttribute(
    'aria-current',
    'location',
  );
  await expect(page.getByRole('heading', { name: '授权上传' })).toBeInViewport();
  await page.getByRole('button', { name: '视频上传' }).click();
  await expect(page.locator('#authorized-upload pre')).toContainText('mediaType=video');
  await nav.getByRole('link', { name: '错误处理' }).click();
  await expect(page.getByRole('heading', { name: '错误与限流' })).toBeInViewport();
  expect(await nav.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
