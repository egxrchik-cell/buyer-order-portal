import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SCENARIO_ID, getOrderForStatuses, getScenarioOrder, type Order } from '@buyer-portal/shared';
import { orderState } from './schemas.js';

export interface StoreOptions {
  persistence?: boolean;
  filePath?: string;
}

export class OrderStore {
  private current: Order;
  private readonly filePath: string | undefined;

  constructor(options: StoreOptions = {}) {
    if (options.persistence ?? process.env.DISABLE_PERSISTENCE !== '1') {
      this.filePath = options.filePath ?? fileURLToPath(new URL('../data/runtime-state.json', import.meta.url));
    }
    this.current = this.load();
  }

  private load(): Order {
    if (this.filePath) {
      try {
        const data = JSON.parse(readFileSync(this.filePath, 'utf8'));
        const { processingStatus, paymentStatus } = orderState.parse(data);
        return getOrderForStatuses(processingStatus, paymentStatus);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
    return getScenarioOrder(DEFAULT_SCENARIO_ID);
  }

  get(): Order {
    return structuredClone(this.current);
  }

  set(order: Order): Order {
    if (this.filePath) {
      // Для восстановления демо достаточно двух статусов. Замена файла атомарна.
      const { processingStatus, paymentStatus } = order;
      mkdirSync(dirname(this.filePath), { recursive: true });
      const temporaryPath = this.filePath + '.tmp.json';
      writeFileSync(temporaryPath, JSON.stringify({ processingStatus, paymentStatus }), 'utf8');
      renameSync(temporaryPath, this.filePath);
    }
    this.current = structuredClone(order);
    return this.get();
  }

  reset(): Order {
    return this.set(getScenarioOrder(DEFAULT_SCENARIO_ID));
  }
}
