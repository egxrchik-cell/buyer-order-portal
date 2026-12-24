export type ProcessingStatus =
  | 'received' | 'matching' | 'partial_offer' | 'ready' | 'fulfillment' | 'completed';

export type PaymentStatus = 'not_invoiced' | 'unpaid' | 'partially_paid' | 'paid';
export type ItemStatus = 'matched' | 'pending';

export type DemoScenarioId =
  | 'received_not_invoiced'
  | 'matching_in_progress'
  | 'partial_unpaid'
  | 'partial_partially_paid'
  | 'ready_unpaid'
  | 'fulfillment_paid'
  | 'completed_paid';

export interface Payer {
  name: string;
  inn: string;
  kpp: string;
  address: string;
  email: string;
  isFictional: boolean;
  note: string;
}

export interface Invoice {
  number: string;
  filename: string;
  url: string;
  isTraining: boolean;
  note: string;
  available: boolean;
  isPreliminary: boolean;
}

export type OrderItem = {
  id: number;
  clientName: string;
  quantity: number;
  unit: string;
  isDemoSimulated?: boolean;
  pendingReason?: string;
} & ({
  status: 'matched';
  supplierName: string;
  supplierSku: string;
  unitPriceKopecks: number;
  lineTotalKopecks: number;
  shippingEta: string | null;
} | {
  status: 'pending';
  supplierName: null;
  supplierSku: null;
  unitPriceKopecks: null;
  lineTotalKopecks: null;
  shippingEta: null;
});

export interface OrderEvent {
  id: string;
  at: string;
  title: string;
  description: string;
  kind: 'processing' | 'payment' | 'document';
}

export interface OrderDocument {
  id: string;
  kind: 'invoice' | 'closing';
  title: string;
  archived: boolean;
  filename?: string;
  url?: string;
}

export interface ShippingGroupSummary {
  key: string;
  label: string;
  shortLabel: string;
  isPending: boolean;
  positionCount: number;
  totalQuantity: number;
  itemIds: number[];
  previewNames: string[];
}

export interface OrderTotals {
  matchedCount: number;
  pendingCount: number;
  totalCount: number;
  matchedQuantity: number;
  pendingQuantity: number;
  totalQuantity: number;
  matchedTotalKopecks: number;
  isPreliminary: boolean;
  progressPercent: number;
}

export interface ActionRequirement {
  required: boolean;
  tone: 'info' | 'action' | 'success' | 'waiting';
  title: string;
  description: string;
  nextStep: string;
  ctaLabel?: string;
}

export interface ProcessingStepMeta {
  id: ProcessingStatus;
  order: number;
  label: string;
  shortLabel: string;
  summary: string;
  whatHappensNow: string;
  whatsNext: string;
  buyerHint: string;
}

export interface PaymentStatusMeta {
  label: string;
  shortLabel: string;
  description: string;
  tone: ActionRequirement['tone'];
}

export interface BaseOrder {
  number: string;
  paymentStatus: PaymentStatus;
  processedCount: number;
  totalCount: number;
  currency: 'RUB';
  totalKopecks: number;
  payer: Payer;
  invoice: Omit<Invoice, 'available' | 'isPreliminary'>;
  items: OrderItem[];
  processingNote: string;
}

export interface Order extends BaseOrder {
  scenarioId: DemoScenarioId | null;
  processingStatus: ProcessingStatus;
  paidAmountKopecks: number;
  invoice: Invoice;
  events: OrderEvent[];
  documents: OrderDocument[];
}

export interface OrderScenarioMeta {
  id: DemoScenarioId;
  label: string;
  shortLabel: string;
  processingStatus: ProcessingStatus;
  paymentStatus: PaymentStatus;
  matchedCount: number;
  totalCount: number;
  matchedTotalKopecks: number;
  isDefault: boolean;
}

export interface OrderScenarioDefinition extends OrderScenarioMeta {
  order: Order;
}

export interface OrderResponse extends Order {
  totals: OrderTotals;
  shippingGroups: ShippingGroupSummary[];
  buyerAction: ActionRequirement;
  processingMeta: ProcessingStepMeta;
  paymentMeta: PaymentStatusMeta;
  scenario: OrderScenarioMeta | null;
}
