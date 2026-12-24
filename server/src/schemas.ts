import { z } from 'zod';
import { PAYMENT_META, PROCESSING_STEPS, SCENARIO_ORDER, type PaymentStatus } from '@buyer-portal/shared';

export const processingStatus = z.enum(PROCESSING_STEPS.map(step => step.id));
export const paymentStatus = z.enum(Object.keys(PAYMENT_META) as PaymentStatus[]);
export const scenarioId = z.enum(SCENARIO_ORDER);
export const orderState = z.strictObject({ processingStatus, paymentStatus });
export const previewQuery = z.object({ scenario: scenarioId.optional() });
export const invoiceQuery = z.object({ inline: z.enum(['0', '1']).optional() });

// Варианты не пересекаются. Пустое тело и смесь сценария со статусами недопустимы.
export const statePatch = z.union([
  z.strictObject({ scenarioId }),
  z.strictObject({ processingStatus, paymentStatus: paymentStatus.optional() }),
  z.strictObject({ paymentStatus }),
]);
