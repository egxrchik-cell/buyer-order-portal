import type { OrderItem, OrderTotals, ShippingGroupSummary } from './types.js';

function checkedInteger(value: number, field: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${field}: нужно неотрицательное целое число в безопасном диапазоне`);
  }
  return value;
}

export function calculateOrderTotals(items: readonly OrderItem[]): OrderTotals {
  let matchedCount = 0;
  let matchedQuantity = 0;
  let pendingQuantity = 0;
  let matchedTotalKopecks = 0;
  for (const item of items) {
    const quantity = checkedInteger(item.quantity, 'Количество');
    if (item.status === 'pending') {
      pendingQuantity += quantity;
      continue;
    }
    const price = checkedInteger(item.unitPriceKopecks, 'Цена');
    const lineTotal = checkedInteger(quantity * price, 'Сумма по позиции');
    if (lineTotal !== item.lineTotalKopecks) {
      throw new RangeError(`Позиция №${item.id}: сумма не совпадает с количеством и ценой`);
    }
    matchedCount++;
    matchedQuantity += quantity;
    matchedTotalKopecks = checkedInteger(matchedTotalKopecks + lineTotal, 'Итого');
  }
  const totalCount = items.length;
  const pendingCount = totalCount - matchedCount;
  return {
    matchedCount, pendingCount, totalCount, matchedQuantity, pendingQuantity,
    totalQuantity: checkedInteger(matchedQuantity + pendingQuantity, 'Общее количество'),
    matchedTotalKopecks,
    isPreliminary: pendingCount > 0,
    progressPercent: totalCount ? Math.round(matchedCount * 100 / totalCount) : 0,
  };
}

const fast = '2-3 рабочих дня после оплаты';
const slow = '5-7 рабочих дней после оплаты';
const pending = 'Срок уточняется после подбора';

function etaRank(label: string): number {
  if (label === fast) return 0;
  if (label === slow) return 1;
  return label === pending ? 3 : 2;
}

export function groupShippingEtas(items: readonly OrderItem[]): ShippingGroupSummary[] {
  const groups = new Map<string, ShippingGroupSummary>();
  for (const item of items) {
    const label = item.shippingEta ?? pending;
    let group = groups.get(label);
    if (!group) {
      group = {
        key: label === pending ? 'pending' : label,
        label,
        shortLabel: label === pending ? 'Уточняется' : label.replace(' после оплаты', '').replace(/(\d)-(\d)/, '$1–$2'),
        isPending: label === pending,
        positionCount: 0,
        totalQuantity: 0,
        itemIds: [],
        previewNames: [],
      };
      groups.set(label, group);
    }
    group.positionCount++;
    group.totalQuantity += item.quantity;
    group.itemIds.push(item.id);
    if (group.previewNames.length < 3) group.previewNames.push(item.clientName);
  }
  return [...groups.values()].sort((a, b) => etaRank(a.label) - etaRank(b.label));
}

export function formatRubles(
  kopecks: number,
  { showKopecks = false, withSymbol = true }: { showKopecks?: boolean; withSymbol?: boolean } = {},
): string {
  if (!Number.isSafeInteger(kopecks)) throw new RangeError('Сумма должна быть в целых копейках');
  const amount = Math.abs(kopecks);
  const rubles = Math.floor(amount / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  const fraction = showKopecks ? ',' + String(amount % 100).padStart(2, '0') : '';
  return (kopecks < 0 ? '-' : '') + rubles + fraction + (withSymbol ? '\u00A0₽' : '');
}

const columns = [
  'id', 'clientName', 'supplierName', 'supplierSku', 'quantity', 'unit',
  'unitPriceKopecks', 'lineTotalKopecks', 'shippingEta', 'status',
] as const;

function csvField(value: string | number | null): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function buildPositionsCsv(order: { items: readonly OrderItem[] }): string {
  const rows = order.items.map(item => columns.map(key => csvField(item[key])).join(','));
  return '\uFEFF' + [columns.join(','), ...rows].join('\r\n') + '\r\n';
}
