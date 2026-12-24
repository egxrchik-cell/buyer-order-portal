import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BASE_ORDER, SCENARIO_ORDER, buildOrderResponse, buildPositionsCsv, calculateOrderTotals,
  formatRubles, getScenarioOrder, groupShippingEtas,
} from '../src/index.js';

const materials = new URL('../../client/public/materials/', import.meta.url);

describe('Данные заявки и расчёты', () => {
  it('сохраняет каждое поле исходного JSON', () => {
    const source = JSON.parse(readFileSync(new URL('order.json', materials), 'utf8'));
    expect(BASE_ORDER).toStrictEqual(source);
    expect(getScenarioOrder()).toMatchObject(source);
    expect(getScenarioOrder().items).toStrictEqual(source.items);
  });

  it('считает итог только по 9 подобранным позициям', () => {
    const order = buildOrderResponse(getScenarioOrder());
    expect(order.totals).toEqual({
      matchedCount: 9, pendingCount: 1, totalCount: 10,
      matchedQuantity: 102, pendingQuantity: 4, totalQuantity: 106,
      matchedTotalKopecks: 13178600, isPreliminary: true, progressPercent: 90,
    });
    expect(order.invoice).toMatchObject({ number: 'DEMO-853933', available: true, isPreliminary: true });
    expect(order.items[9]).toMatchObject({
      id: 10, status: 'pending', unitPriceKopecks: null, lineTotalKopecks: null, shippingEta: null,
    });
    expect(calculateOrderTotals(order.items.slice(0, 9)).matchedTotalKopecks).toBe(order.totalKopecks);
  });

  it('сверяет произведение цены и количества во всех сценариях', () => {
    for (const id of SCENARIO_ORDER) {
      const { items } = getScenarioOrder(id);
      for (const item of items) {
        if (item.status === 'matched') {
          expect(item.lineTotalKopecks).toBe(item.quantity * item.unitPriceKopecks);
          expect(Number.isSafeInteger(item.lineTotalKopecks)).toBe(true);
        } else {
          expect(item).toMatchObject({ lineTotalKopecks: null, unitPriceKopecks: null, supplierName: null });
        }
      }
    }
  });

  it('отклоняет расхождение суммы строки, дробную цену и переполнение', () => {
    const item = BASE_ORDER.items[0]!;
    if (item.status !== 'matched') throw new Error('В исходных данных нет первой цены');
    expect(() => calculateOrderTotals([{ ...item, lineTotalKopecks: 1 }])).toThrow(/Позиция №1/);
    expect(() => calculateOrderTotals([{ ...item, unitPriceKopecks: 0.1 }])).toThrow(RangeError);
    expect(() => calculateOrderTotals([{ ...item, unitPriceKopecks: Number.MAX_SAFE_INTEGER }])).toThrow(RangeError);
  });

  it('не делит на ноль при пустом списке', () => {
    expect(calculateOrderTotals([])).toMatchObject({ progressPercent: 0, matchedTotalKopecks: 0 });
  });

  it('группирует сроки в порядке от ближайшего до неизвестного', () => {
    expect(groupShippingEtas(BASE_ORDER.items)).toMatchObject([
      { label: '2-3 рабочих дня после оплаты', positionCount: 7, totalQuantity: 90, itemIds: [1, 2, 3, 4, 5, 6, 7] },
      { label: '5-7 рабочих дней после оплаты', positionCount: 2, totalQuantity: 12, itemIds: [8, 9] },
      { label: 'Срок уточняется после подбора', isPending: true, positionCount: 1, totalQuantity: 4, itemIds: [10] },
    ]);
  });

  it('оставляет прочие сроки между стандартными группами и подбором', () => {
    const items = getScenarioOrder().items.reverse();
    const item = items.find(row => row.id === 2)!;
    item.shippingEta = 'По согласованию';
    expect(groupShippingEtas(items).map(group => group.label)).toEqual([
      '2-3 рабочих дня после оплаты', '5-7 рабочих дней после оплаты',
      'По согласованию', 'Срок уточняется после подбора',
    ]);
  });

  it('готовое предложение включает смоделированную десятую позицию', () => {
    const ready = buildOrderResponse(getScenarioOrder('ready_unpaid'));
    expect(ready.items[9]).toMatchObject({
      status: 'matched', isDemoSimulated: true, supplierSku: 'DEMO-010',
      quantity: 4, unitPriceKopecks: 145000, lineTotalKopecks: 580000,
    });
    expect(ready.totals).toMatchObject({
      matchedCount: 10, totalCount: 10, matchedTotalKopecks: 13758600, isPreliminary: false, progressPercent: 100,
    });
    expect(ready.invoice.isPreliminary).toBe(false);
    expect(ready.shippingGroups).toHaveLength(2);
  });

  it('подбор первых пяти позиций даёт 60 614 рублей', () => {
    const matching = getScenarioOrder('matching_in_progress');
    expect(calculateOrderTotals(matching.items)).toMatchObject({
      matchedCount: 5, pendingCount: 5, matchedTotalKopecks: 6061400,
    });
    expect(matching.invoice.available).toBe(false);
    expect(matching.items.slice(5).every(item => item.status === 'pending')).toBe(true);
  });
});

describe('Формат суммы и выгрузка', () => {
  it('разделяет разряды и знак рубля неразрывными пробелами', () => {
    expect(formatRubles(13178600)).toBe('131\u00A0786\u00A0₽');
    expect(formatRubles(13178600, { showKopecks: true })).toBe('131\u00A0786,00\u00A0₽');
    expect(formatRubles(5, { showKopecks: true, withSymbol: false })).toBe('0,05');
    expect(() => formatRubles(1.23)).toThrow(RangeError);
  });

  it('выгружает исходный CSV с BOM и пустыми полями для подбора', () => {
    const csv = buildPositionsCsv(getScenarioOrder());
    const source = readFileSync(new URL('positions.csv', materials), 'utf8');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.trimEnd().split(/\r?\n/)).toEqual(source.trimEnd().split(/\r?\n/));
  });

  it('экранирует запятые, кавычки и переносы строк', () => {
    const order = getScenarioOrder();
    order.items[0]!.clientName = 'Труба "ПВХ", 3 м\nSN4';
    expect(buildPositionsCsv(order)).toContain('1,"Труба ""ПВХ"", 3 м\nSN4",');
  });
});
