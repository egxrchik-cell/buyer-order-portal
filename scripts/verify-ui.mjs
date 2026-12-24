import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

const report = { checks: [], screenshots: [], warnings: [], errors: [] };
const normalize = text => text.replace(/\s+/gu, ' ').trim();

function findChrome() {
  const paths = process.platform === 'win32'
    ? [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA,
        'C:\\Program Files', 'C:\\Program Files (x86)'].filter(Boolean)
    : [];
  const candidates = [
    process.env.CHROME_PATH,
    ...paths.map(root => join(root, 'Google/Chrome/Application/chrome.exe')),
    ...paths.map(root => join(root, 'Microsoft/Edge/Application/msedge.exe')),
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  const executable = candidates.find(path => path && existsSync(path));
  assert(executable, 'Не найден Chrome или Edge. Укажите путь к браузеру в CHROME_PATH.');
  return executable;
}

function trackErrors(page, device) {
  function record(url, problem) {
    const externalFont = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//i.test(url);
    const list = externalFont ? report.warnings : report.errors;
    list.push(device + ' · ' + problem + (url ? ' — ' + url : ''));
  }
  page.on('console', message => {
    if (message.type() === 'error') record(message.location().url, message.text());
  });
  page.on('pageerror', error => record('', error.message));
  page.on('response', response => {
    if (response.status() >= 400) record(response.url(), 'HTTP ' + response.status());
  });
  page.on('requestfailed', request => {
    // Встроенный просмотрщик PDF также открывает служебные chrome-extension:// URL.
    if (/^https?:/.test(request.url())) record(request.url(), request.failure()?.errorText || 'Сбой сети');
  });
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
  assert(details.includes('ООО Учебный покупатель') && details.includes('0000000000'), 'Реквизиты плательщика');
  const rows = page.getByRole('table', { name: 'Состав заявки' }).locator('tbody tr');
  assert.equal(await rows.count(), 10, 'Количество позиций');
  for (const { id, clientName } of original.items) {
    const row = normalize(await rows.nth(id - 1).innerText());
    assert(row.includes(normalize(clientName)), 'Нет названия — ' + clientName);
    if (id === 10) {
      assert.match(row, /Ожидает подбора/);
      assert.doesNotMatch(row, /(?:^|[^\d,])0(?:,00)?\s*₽/);
    } else {
      assert(row.includes('DEMO-00' + id), 'Не найден SKU в позиции №' + id);
    }
  }
  report.checks.push('Реквизиты, 10 названий, 9 SKU, позиция №10 без нулевой цены');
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
  report.checks.push('Счёт · HTTP 200, PDF, 79 481 байт, %PDF-');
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
  await page.waitForLoadState('networkidle');
  await screenshot(page, '04-desktop-invoice-modal', false);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  report.checks.push('Сброс, предпросмотр счёта, кнопка «Закрыть» и Escape');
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
}

async function run(browser, options, verify) {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    trackErrors(page, verify.name);
    await page.goto(report.url, { timeout: 30000, waitUntil: 'domcontentloaded' });
    await verify(page);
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
