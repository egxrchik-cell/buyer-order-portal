import type {
  ActionRequirement, Order, PaymentStatus, PaymentStatusMeta, ProcessingStatus, ProcessingStepMeta,
} from './types.js';

export const PROCESSING_STEPS: readonly ProcessingStepMeta[] = [
  {
    id: 'received', order: 1, label: 'Принята', shortLabel: 'Приём',
    summary: 'Заявка зарегистрирована.',
    whatHappensNow: 'Менеджер проверяет список товаров и реквизиты плательщика.',
    whatsNext: 'Начнём искать товары у поставщика.',
    buyerHint: 'Если заметили ошибку в заявке, сообщите менеджеру.',
  },
  {
    id: 'matching', order: 2, label: 'Идёт подбор', shortLabel: 'Подбор',
    summary: 'Часть товаров уже найдена.',
    whatHappensNow: 'Сверяем характеристики, цены и сроки отгрузки.',
    whatsNext: 'Подготовим предложение по подтверждённым позициям.',
    buyerHint: 'Дождитесь счёта. Сумма ещё изменится.',
  },
  {
    id: 'partial_offer', order: 3, label: 'Частично подобрана', shortLabel: 'Предложение',
    summary: 'Есть предложение по части заявки.',
    whatHappensNow: 'Уточняем наличие и цену оставшихся товаров.',
    whatsNext: 'Обновим итог и выставим счёт с учётом поступившей оплаты.',
    buyerHint: 'Сверьте предложенные товары с вашей заявкой.',
  },
  {
    id: 'ready', order: 4, label: 'Полностью подобрана', shortLabel: 'Готово',
    summary: 'Цены и сроки известны по всем позициям.',
    whatHappensNow: 'Подбор закончен. Итоговая сумма рассчитана.',
    whatsNext: 'Передадим товары на склад для отгрузки.',
    buyerHint: 'Проверьте итоговый список и статус оплаты.',
  },
  {
    id: 'fulfillment', order: 5, label: 'В отгрузке', shortLabel: 'Отгрузка',
    summary: 'Заказ отгружается партиями.',
    whatHappensNow: 'Склад комплектует каждую партию к своему сроку.',
    whatsNext: 'После отгрузки последней партии подготовим закрывающие документы.',
    buyerHint: 'При получении проверьте состав каждой партии.',
  },
  {
    id: 'completed', order: 6, label: 'Завершена', shortLabel: 'Завершение',
    summary: 'Все товары отгружены.',
    whatHappensNow: 'Счёт и закрывающие документы перенесены в архив.',
    whatsNext: 'Заявка останется доступна для просмотра.',
    buyerHint: 'При необходимости сохраните копию счёта.',
  },
];

export const PAYMENT_META: Record<PaymentStatus, PaymentStatusMeta> = {
  not_invoiced: {
    label: 'Счёт не выставлен', shortLabel: 'Без счёта', tone: 'waiting',
    description: 'Счёт появится после подтверждения цен.',
  },
  unpaid: {
    label: 'Не оплачено', shortLabel: 'Не оплачено', tone: 'action',
    description: 'Счёт выставлен. Поступлений пока нет.',
  },
  partially_paid: {
    label: 'Частично оплачено', shortLabel: 'Часть оплачена', tone: 'info',
    description: 'Платёж за часть заказа получен и будет учтён в итоговом счёте.',
  },
  paid: {
    label: 'Оплачено', shortLabel: 'Оплачено', tone: 'success',
    description: 'Оплата получена в полном объёме.',
  },
};

export const ALLOWED_PROCESSING_TRANSITIONS: Record<ProcessingStatus, readonly ProcessingStatus[]> = {
  received: ['matching'],
  matching: ['partial_offer', 'ready'],
  partial_offer: ['ready'],
  ready: ['fulfillment'],
  fulfillment: ['completed'],
  completed: [],
};

export const ALLOWED_PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  not_invoiced: ['unpaid'],
  unpaid: ['partially_paid', 'paid'],
  partially_paid: ['paid'],
  paid: [],
};

export function canTransitionProcessing(from: ProcessingStatus, to: ProcessingStatus): boolean {
  return from === to || ALLOWED_PROCESSING_TRANSITIONS[from].includes(to);
}

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return from === to || ALLOWED_PAYMENT_TRANSITIONS[from].includes(to);
}

const compatiblePayments: Record<ProcessingStatus, readonly PaymentStatus[]> = {
  received: ['not_invoiced'],
  matching: ['not_invoiced'],
  partial_offer: ['not_invoiced', 'unpaid', 'partially_paid'],
  ready: ['not_invoiced', 'unpaid', 'partially_paid', 'paid'],
  fulfillment: ['unpaid', 'partially_paid', 'paid'],
  completed: ['paid'],
};

export function validateAxisCombination(processing: ProcessingStatus, payment: PaymentStatus): boolean {
  return compatiblePayments[processing].includes(payment);
}

export function getBuyerAction(
  { processingStatus, paymentStatus }: Pick<Order, 'processingStatus' | 'paymentStatus'>,
): ActionRequirement {
  const step = PROCESSING_STEPS.find(s => s.id === processingStatus)!;
  if (paymentStatus === 'not_invoiced') {
    return {
      required: false, tone: 'waiting', title: 'Действий пока не требуется',
      description: step.whatHappensNow,
      nextStep: processingStatus === 'received' ? step.whatsNext : 'Дождитесь выставления счёта.',
    };
  }
  if (processingStatus === 'partial_offer') {
    if (paymentStatus === 'partially_paid') {
      return {
        required: false, tone: 'waiting', title: 'Подобранные товары оплачены',
        description: 'Платёж за девять позиций получен. Для тройника ещё уточняем цену.',
        nextStep: 'После подбора последней позиции пришлём счёт на доплату.',
      };
    }
    return {
      required: false, tone: 'info', title: 'Можно проверить предварительный счёт',
      description: 'В сумму вошли только подобранные товары. Цена последней позиции пока неизвестна.',
      nextStep: 'Дождитесь итогового счёта или оплатите подобранные товары отдельно.',
      ctaLabel: 'Скачать предварительный счёт',
    };
  }
  if (paymentStatus === 'paid') {
    return {
      required: false, tone: 'success',
      title: processingStatus === 'completed' ? 'Заказ выполнен и оплачен' : 'Оплата получена',
      description: step.whatHappensNow,
      nextStep: processingStatus === 'ready' ? step.whatsNext : step.buyerHint,
    };
  }
  const deferred = processingStatus === 'fulfillment';
  return {
    required: true, tone: 'action',
    title: paymentStatus === 'partially_paid' ? 'Оплатите остаток' : 'Оплатите счёт',
    description: deferred ? 'Товары отгружаются с отсрочкой платежа.' : 'Сумма по всем позициям подтверждена.',
    nextStep: deferred ? 'Внесите платёж в согласованный срок.' : 'После оплаты начнём отгрузку.',
    ctaLabel: 'Скачать счёт',
  };
}

export const STATUS_GUIDE_EXAMPLES = [
  {
    processingStatus: 'matching', paymentStatus: 'not_invoiced',
    description: 'Товары уже подбирают, но счёта для оплаты пока нет.',
  },
  {
    processingStatus: 'partial_offer', paymentStatus: 'unpaid',
    description: 'Предварительный счёт включает только товары с подтверждённой ценой.',
  },
  {
    processingStatus: 'partial_offer', paymentStatus: 'partially_paid',
    description: 'Девять позиций оплачены. Подбор десятой продолжается.',
  },
  {
    processingStatus: 'fulfillment', paymentStatus: 'unpaid',
    description: 'При отсрочке платежа отгрузка начинается до поступления денег.',
  },
] satisfies Array<Pick<Order, 'processingStatus' | 'paymentStatus'> & { description: string }>;
