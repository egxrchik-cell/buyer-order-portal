import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

const report = { checks: [], screenshots: [], warnings: [], errors: [] };
const normalize = text => text.replace(/\s+/gu, ' ').trim();
const money = value => (value / 100).toFixed(2).replace('.', ',') + '₽';

function findChrome() {
  const paths = process.platform === 'win32'
    ? [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)
    : [];
  const candidates = [
    process.env.CHROME_PATH,
    ...paths.map(root => join(root, 'Google/Chrome/Application/chrome.exe')),
    ...paths.map(root => join(root, 'Chromium/Application/chrome.exe')),
    ...paths.map(root => join(root, 'Microsoft/Edge/Application/msedge.exe')),
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  const executable = candidates.find(path => path && existsSync(path));
  assert(executable, 'Не найден Chrome или Edge. Укажите путь к браузеру в CHROME_PATH.');
  return executable;
}

function trackErrors(page, device) {
  const cancelledLoads = new Set();
  function record(url, problem) {
    const externalFont = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//i.test(url);
    const list = externalFont ? report.warnings : report.errors;
    list.push(device + ' · ' + problem + (url ? ' — ' + url : ''));
  }
  page.on('console', message => {
    if (message.type() === 'error') record(message.location().url, message.text());
    if (message.type() === 'warning') report.warnings.push(device + ' · ' + message.text());
  });
  page.on('pageerror', error => record('', error.message));
  page.on('response', response => {
    if (response.status() >= 400) record(response.url(), 'HTTP ' + response.status());
  });
  page.on('requestfailed', request => {
    // StrictMode повторяет GET, а Chrome отменяет навигацию при скачивании вложения.
    // Снимаем ошибку только после завершения повторного GET или события download.
    if (request.method() === 'GET' && request.failure()?.errorText === 'net::ERR_ABORTED' &&
        (request.url().endsWith('/api/orders/853933') || (request.isNavigationRequest() && request.url().endsWith('.pdf')))) {
      cancelledLoads.add(request.url());
      return;
    }
    // Встроенный просмотрщик PDF также открывает служебные chrome-extension:// URL.
    if (/^https?:/.test(request.url())) record(request.url(), request.failure()?.errorText || 'Сбой сети');
  });
  page.on('requestfinished', request => {
    if (request.method() === 'GET') cancelledLoads.delete(request.url());
  });
  page.on('download', file => cancelledLoads.delete(file.url()));
  return () => {
    for (const url of cancelledLoads) record(url, 'Загрузка прервана');
  };
}

async function checkWidth(page, label) {
  await page.evaluate(() => document.fonts.ready.then(() => null));
  const [width, viewport] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert(width <= viewport, label + ' — ширина ' + width + ' > ' + viewport);
  report.checks.push(label + ' · ' + width + '/' + viewport + ' px');
}

async function screenshot(page, name, fullPage = true) {
  const path = join(report.out, name + '.png');
  await page.screenshot({ path, fullPage, animations: 'disabled' });
  report.screenshots.push(path);
}

async function expectTotal(page, amount) {
  const summary = page.getByRole('complementary', { name: 'Итог и счёт' });
  await summary.getByText(amount + ' ₽', { exact: true }).waitFor();
  assert(normalize(await summary.innerText()).includes(amount + ',00 ₽'), 'Итог с копейками — ' + amount);
}

async function checkDefault(page) {
  await page.getByRole('heading', { level: 1, name: /853933/ }).waitFor();
  await page.getByRole('button', { name: 'Сброс', exact: true, disabled: false }).waitFor();
  await expectTotal(page, '131 786');
  const download = page.getByRole('banner').locator('a[download="invoice-demo.pdf"]');
  await download.waitFor();
  return download;
}

async function checkItems(page) {
  const original = JSON.parse(await readFile(new URL('../client/public/materials/order.json', import.meta.url), 'utf8'));
  const details = normalize(await page.getByRole('region', { name: 'Реквизиты плательщика' }).innerText());
  const { name, inn, kpp, address, email, note } = original.payer;
  for (const value of [name, 'ИНН ' + inn, 'КПП ' + kpp, address, email, note]) {
    assert(details.includes(value), 'Нет реквизита — ' + value);
  }
  const rows = page.getByRole('table', { name: 'Состав заявки' }).locator('tbody tr');
  assert.equal(await rows.count(), 10, 'Количество позиций');
  for (const item of original.items) {
    const { id, clientName, quantity, unit, supplierName, supplierSku, shippingEta } = item;
    const cells = (await rows.nth(id - 1).locator('td').allInnerTexts()).map(normalize);
    const row = cells.join(' ');
    assert.equal(cells[0], String(id));
    assert(row.includes(normalize(clientName)), 'Нет названия — ' + clientName);
    assert.equal(cells[2], quantity + ' ' + unit);
    if (item.status === 'pending') {
      assert.match(row, /Ожидает подбора/);
      assert.doesNotMatch(row, /(?:^|[^\d,])0(?:,00)?\s*₽/);
      assert.deepEqual(cells.slice(3), ['После подбора', 'Не в итоге', 'Уточняется']);
    } else {
      assert(row.includes(supplierName) && row.includes(supplierSku), 'Предложение поставщика №' + id);
      assert.equal(cells[3].replaceAll(' ', ''), money(item.unitPriceKopecks));
      assert.equal(cells[4].replaceAll(' ', ''), money(item.lineTotalKopecks));
      assert.equal(cells[5].replace('–', '-').replace('раб.', 'рабочих'), shippingEta);
    }
  }
  report.checks.push('Реквизиты, 10 позиций, предложения, цены, суммы, сроки, №10 без нулевой цены');
}

async function checkPdf(page, link) {
  const href = await link.getAttribute('href');
  assert(href, 'У ссылки на счёт нет href');
  const response = await page.request.get(new URL(href, page.url()).href);
  assert.equal(response.status(), 200, 'HTTP при скачивании PDF');
  assert.match(response.headers()['content-type'] ?? '', /pdf/i);
  const bytes = await response.body();
  assert.equal(bytes.length, 79481, 'Размер PDF');
  assert.equal(bytes.subarray(0, 5).toString('utf8'), '%PDF-', 'Сигнатура PDF');
  const original = await readFile(new URL('../client/public/materials/invoice-demo.pdf', import.meta.url));
  assert(bytes.equals(original), 'Ответ сервера отличается от исходного PDF');
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  assert.equal(download.suggestedFilename(), 'invoice-demo.pdf');
  assert((await readFile(await download.path())).equals(original), 'Скачанный файл отличается от исходного PDF');
  report.checks.push('Счёт · HTTP 200, скачан кнопкой, все 79 481 байт совпали');
}

async function desktop(page) {
  const link = await checkDefault(page);
  const header = page.getByRole('banner');
  const button = name => page.getByRole('button', { name, exact: true });
  const scenarios = [
    ['partial_partially_paid', 'Частичная оплата', 'Частично подобрана', 'Частично оплачено'],
    ['ready_unpaid', 'Ожидает оплаты', 'Полностью подобрана', 'Ожидает оплаты'],
    ['received_not_invoiced', 'Принята', 'Принята', 'Счёт не выставлен'],
    ['matching_in_progress', 'Идёт подбор', 'Идёт подбор', 'Счёт не выставлен'],
    ['fulfillment_paid', 'В отгрузке', 'В отгрузке', 'Оплачено'],
    ['completed_paid', 'Завершена', 'Завершена', 'Оплачено'],
  ];
  const initial = page.getByRole('button', { name: 'Предварительный счёт', pressed: true });
  await initial.waitFor();
  await checkWidth(page, 'Десктоп · partial_unpaid');
  await checkItems(page);
  await checkPdf(page, link);
  await screenshot(page, '01-desktop-default');

  for (const [id, label, processing, payment] of scenarios) {
    await button(label).click();
    await page.getByRole('button', { name: label, pressed: true, exact: true }).waitFor();
    await header.getByText(processing, { exact: true }).waitFor();
    await header.getByText(payment, { exact: true }).waitFor();
    await checkWidth(page, 'Десктоп · ' + id);
    if (id === 'partial_partially_paid') await screenshot(page, '03-desktop-partial-paid');
    if (id === 'ready_unpaid') {
      await expectTotal(page, '137 586');
      await page.getByRole('heading', { name: 'Оплатите счёт', exact: true }).waitFor();
      await screenshot(page, '02-desktop-ready-action');
    }
  }

  await button('Сброс').click();
  await initial.waitFor();
  await checkDefault(page);
  const dialog = page.getByRole('dialog');
  await Promise.all([
    page.waitForResponse(r => r.request().resourceType() === 'document' && /pdf/i.test(r.headers()['content-type'])),
    button('Посмотреть счёт').click(),
  ]);
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).waitFor();
  assert.equal(await dialog.getAttribute('aria-modal'), 'true');
  await page.waitForLoadState('networkidle');
  await screenshot(page, '04-desktop-invoice-modal', false);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await button('Модель статусов').first().click();
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  report.checks.push('Сброс, предпросмотр счёта, модель статусов, кнопка «Закрыть» и Escape');
}

async function mobile(page) {
  await checkDefault(page);
  const select = page.getByRole('combobox', { name: 'Сценарий заявки' });
  await select.waitFor();
  assert.equal(await select.inputValue(), 'partial_unpaid');
  await checkWidth(page, 'Телефон · partial_unpaid');
  await screenshot(page, '05-mobile-default');
  await select.selectOption('ready_unpaid');
  await expectTotal(page, '137 586');
  await checkWidth(page, 'Телефон · ready_unpaid');
  await screenshot(page, '06-mobile-ready');
  await page.getByRole('button', { name: 'Сброс', exact: true }).click();
  await checkDefault(page);
}

async function run(browser, options, verify) {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const checkLoads = trackErrors(page, verify.name);
    await page.goto(report.url, { timeout: 30000, waitUntil: 'domcontentloaded' });
    await verify(page);
    checkLoads();
  } finally {
    await context.close();
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    url: { type: 'string', default: 'http://127.0.0.1:4173' },
    out: { type: 'string', default: '.ai/screenshots/verify' },
  } });
  report.url = new URL(values.url).href;
  report.out = values.out;
  await mkdir(report.out, { recursive: true });
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
  try {
    await run(browser, { viewport: { width: 1440, height: 900 } }, desktop);
    await run(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, mobile);
    assert.equal(browser.contexts().length, 0, 'Остались открытые контексты');
  } finally {
    await browser.close();
  }
}

try {
  await main();
} catch (error) {
  report.errors.push(error.stack ?? String(error));
}
report.ok = report.errors.length === 0;
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exitCode = 1;
