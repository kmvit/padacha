// Проверка локального сервера Django с DEBUG и наполненной базой.
// Требуются Playwright и Chrome. Запуск: node tests/preview.cjs [порт].
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

async function run(browser) {
  const root = 'http://127.0.0.1:' + Number(process.argv[2] || 8175);
  const page = await browser.newPage({reducedMotion:'reduce'});
  const issues = [];
  page.on('pageerror', e => issues.push(e.message));
  page.on('response', r => {
    if (r.status() >= 400) issues.push([r.status(),r.url()]);
  });
  await page.route('**/*', route => {
    const req = route.request();
    if (new URL(req.url()).origin === root && req.method() === 'GET') return route.continue();
    if (req.method() !== 'GET') issues.push(req.method());
    return route.abort();
  });
  async function visit(path) {
    const response = await page.goto(root + '/v2/' + path, {waitUntil:'domcontentloaded'});
    assert.equal(response.status(),200,path);
    await page.evaluate(() => document.fonts.ready);
  }
  await visit('sitemap.xml');
  const pages = await page.locator('loc').allTextContents();
  assert.ok(pages.length > 20);
  for (const url of pages) {
    await visit(new URL(url).pathname.slice(1));
    const info = await page.evaluate(async () => {
      const images = Array.from(document.images);
      await Promise.allSettled(images.map(img => {
        img.loading = 'eager';
        return img.decode();
      }));
      return {
        canonical:document.querySelector('[rel=canonical]').href,
        robots:document.querySelector('[name=robots]').content,
        schema:JSON.parse(document.querySelector('[type="application/ld+json"]').textContent),
        missing:images.filter(img => !img.naturalWidth).map(img => img.src),
      };
    });
    assert.equal(info.canonical,url);
    assert.equal(info.robots,'noindex');
    assert.ok(info.schema['@context']);
    assert.deepEqual(info.missing,[],url);
    for (const width of [1440,960,390,320]) {
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(() => document.body.scrollWidth),width,url);
      if (new URL(url).pathname === '/') {
        const image = await page.locator('#actors').boundingBox();
        const text = await page.locator('.proof').boundingBox();
        if (width > 900) {
          assert.ok(Math.abs(image.x + image.width - text.x) < 2, 'Фото и текст должны быть рядом');
          assert.ok(text.y < image.y + image.height);
        } else {
          assert.ok(text.y >= image.y + image.height - 1);
        }
      }
    }
  }
  console.log('Проверено страниц:', pages.length);
  await page.setViewportSize({width:390,height:844});
  await visit('tarify/');
  await page.click('#burger');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-controls')), 'products');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.pathname),'/v2/menu/');
  await page.keyboard.press('Escape');
  for (const [mode,plan] of Object.entries({mixed:'Зал', hall:'Зал', delivery:'Стойка', counter:'Стойка'})) {
    await page.selectOption('#service',mode);
    assert.equal(await page.locator('.chosen h3').innerText(),plan);
  }
  await page.click('[data-venue=hall]');
  await page.waitForURL(/venue=hall/);
  const venue = page.locator('[name=venue]');
  assert.equal(await venue.inputValue(),'hall');
  await page.click('#pricing [data-venue=counter]');
  await page.reload();
  assert.equal(await venue.inputValue(),'counter');
  await page.fill('[name=name]','Тест');
  await page.fill('[name=phone]','0000000000');
  await page.check('[name=consent]');
  await page.click('form[data-sandbox] button');
  assert.match(await page.locator('.lead-msg').innerText(),/не отправляются/);

  async function calculate(values) {
    const inputs = page.locator('.sheet input[type=number]');
    for (const [i,value] of values.entries()) await inputs.nth(i).fill(value);
    return page.locator('output').innerText();
  }
  await visit('tools/point/');
  assert.match(await calculate(['930000','7','500']),/2\s000$/);
  assert.match(await calculate(['930000.01','7','500']),/2\s001$/);
  assert.match(await calculate(['300000','100']),/проверьте/);
  await visit('tools/check/');
  assert.match(await calculate(['1','1.001']),/— 1$/);
  assert.match(await page.locator('.ingredient span').innerText(),/0,001/);
  const [file] = await Promise.all([page.waitForEvent('download'),page.click('[data-export]')]);
  assert.match(await fs.readFile(await file.path(),'utf8'),/0,001/);
  await visit('tools/recipe/');
  assert.match(await calculate(['4']),/72,5/);
  await page.click('[data-add]');
  assert.ok(await page.locator('[data-export]').isDisabled());
  await page.locator('.ingredient:last-child button').click();
  assert.ok(await page.locator('[data-export]').isEnabled());

  await visit('blog/');
  await page.fill('[name=q]','как сфотографировать блюда');
  await page.click('.filters button');
  await page.waitForURL(/q=/);
  await page.click('a.post[href*="foto-blyud"]');
  await page.click('.contents summary');
  await page.locator('.contents a').last().click();
  await page.waitForURL(/#part-/);
  await visit('');
  await page.click('.actions a');
  await page.click('#send-ticket');
  for (let i=0; i<2; i++) await page.locator('.station-action').first().click();
  await page.click('#finish-ticket');
  await page.click('#pay-ticket');
  assert.equal(await page.locator('#service-demo').getAttribute('data-scene'),'done');
  assert.deepEqual(issues,[]);
}
(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try { await run(browser); } finally { await browser.close(); }
})();
