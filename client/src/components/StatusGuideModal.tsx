import { CreditCard, ListChecks } from 'lucide-react';
import {
  ALLOWED_PAYMENT_TRANSITIONS, ALLOWED_PROCESSING_TRANSITIONS,
  PAYMENT_META, PROCESSING_STEPS, STATUS_GUIDE_EXAMPLES,
  type PaymentStatus, type ProcessingStatus,
} from '@buyer-portal/shared';
import { Modal } from './Modal';

const paymentSteps = (Object.keys(PAYMENT_META) as PaymentStatus[]).map(id => ({
  id, label: PAYMENT_META[id].label,
}));

function Steps<T extends ProcessingStatus | PaymentStatus>({ steps, transitions }: {
  steps: readonly { id: T; label: string }[];
  transitions: Record<T, readonly T[]>;
}) {
  return (
    <ol className="mt-3 space-y-2 text-sm">
      {steps.map(({ id, label }, index) => {
        const alternative = transitions[id].find(next => next !== steps[index + 1]?.id);
        return (
          <li key={id} className="flex items-center gap-2.5">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-medium text-slate-600">
              {index + 1}
            </span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              {label}
              {alternative && (
                <span className="text-xs text-blue-700">
                  Можно сразу к шагу {steps.findIndex(step => step.id === alternative) + 1}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function StatusGuideModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Модель статусов и переходы" onClose={onClose}>
      <div tabIndex={0} role="region" aria-label="Описание статусов"
        className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 text-sm focus-visible:-outline-offset-2 sm:px-6">
        <p className="leading-relaxed text-slate-600">
          Обработка показывает, что происходит с товарами. Оплата отражает выставление счёта
          и поступление денег. Эти статусы меняются независимо.
        </p>
        <div className="my-5 grid gap-5 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 sm:p-5">
          <section>
            <h3 className="flex items-center gap-2 font-semibold">
              <ListChecks size={18} className="text-blue-700" />Обработка заявки
            </h3>
            <Steps steps={PROCESSING_STEPS} transitions={ALLOWED_PROCESSING_TRANSITIONS} />
          </section>
          <section className="border-slate-200 max-sm:border-t max-sm:pt-4 sm:border-l sm:pl-5">
            <h3 className="flex items-center gap-2 font-semibold">
              <CreditCard size={18} className="text-blue-700" />Оплата
            </h3>
            <Steps steps={paymentSteps} transitions={ALLOWED_PAYMENT_TRANSITIONS} />
          </section>
        </div>
        <p className="leading-relaxed text-slate-600">
          Обычно шаги идут по порядку. Если поставщик сразу нашёл все товары или покупатель
          внёс всю сумму одним платежом, промежуточный шаг пропускают.
          Заявку закрывают после полной оплаты и отгрузки всех товаров.
        </p>
        <h3 className="mt-6 mb-1 font-semibold">Примеры сочетаний</h3>
        <ul className="divide-y divide-slate-200">
          {STATUS_GUIDE_EXAMPLES.map(({ processingStatus, paymentStatus, description }) => (
            <li
              key={processingStatus + paymentStatus}
              className="grid items-center gap-2 py-3 last:pb-0 md:grid-cols-[1fr_1fr] md:gap-5"
            >
              <div className="flex flex-wrap gap-1.5">
                <span className="badge badge-info">
                  {PROCESSING_STEPS.find(step => step.id === processingStatus)?.label}
                </span>
                <span className={paymentStatus === 'partially_paid' ? 'badge badge-warning' : 'badge badge-neutral'}>
                  {PAYMENT_META[paymentStatus].label}
                </span>
              </div>
              <p className="text-slate-600">{description}</p>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
