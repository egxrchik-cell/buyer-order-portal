import { BookOpen, ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { SCENARIOS, SCENARIO_ORDER, type DemoScenarioId } from '@buyer-portal/shared';
import type { OrderData } from '../lib/orderApi';

interface Props {
  data: OrderData;
  busy: boolean;
  onSwitch: (id: DemoScenarioId | 'reset') => void;
  onGuide: () => void;
}

export function DemoScenarioBar({ data, busy, onSwitch, onGuide }: Props) {
  const active = data.order.scenarioId;
  const live = data.source === 'api';
  const action = 'inline-flex items-center justify-center gap-1.5 rounded-md text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 min-h-8 px-1.5 max-[360px]:text-[11px] sm:px-2.5';

  return (
    <section aria-label="Переключатель состояний" className="bg-slate-900 text-white [&_:focus-visible]:outline-blue-200">
      <div className="shell grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-1 gap-y-2 py-2.5 max-[360px]:px-2 md:gap-y-1.5 md:pt-1.5 md:pb-3">
        <div className="col-span-3 flex items-center justify-between gap-1 md:col-span-1 md:justify-start md:gap-4">
          <div className="flex items-center gap-2 text-[11px] leading-4 font-medium max-[360px]:text-[10px] sm:text-[13px]">
            <SlidersHorizontal size={15} className="hidden text-slate-300 sm:block" />
            <span>Прототип <span className="text-slate-400">·</span> Переключатель состояний</span>
          </div>
          <span role="status" className="flex shrink-0 items-center gap-1.5 text-[10px] text-slate-300 sm:text-xs">
            <span className={`size-1.5 rounded-full ${live ? 'bg-emerald-300' : 'bg-slate-400'}`} />
            {live ? 'Live API' : 'Статические данные'}
          </span>
        </div>

        <div className="relative min-w-0 md:hidden">
          <select
            className="h-9 w-full appearance-none rounded-lg border border-slate-600 bg-slate-800 pr-6 pl-2 text-xs font-medium max-[380px]:text-[11px]"
            aria-label="Сценарий заявки" disabled={busy} value={active ?? ''}
            onChange={event => onSwitch(event.target.value as DemoScenarioId)}
          >
            {!active && <option value="" disabled>Ручной переход</option>}
            {SCENARIO_ORDER.map(id => <option key={id} value={id}>{SCENARIOS[id].shortLabel}</option>)}
          </select>
          <ChevronDown size={15} className="pointer-events-none absolute top-2.5 right-2" />
        </div>
        <button className={action} aria-label="Сброс" title="Вернуть исходное состояние из order.json"
          disabled={busy} onClick={() => onSwitch('reset')}>
          <RotateCcw size={15} /><span className="hidden sm:inline">Сброс</span>
        </button>
        <button className={action} onClick={onGuide}>
          <BookOpen size={16} className="max-[380px]:hidden" /><span>Модель статусов</span>
        </button>

        <div className="col-span-3 hidden gap-1 md:flex lg:gap-1.5" aria-busy={busy}>
          {SCENARIO_ORDER.map(id => {
            const scenario = SCENARIOS[id];
            return (
              <button key={id} aria-pressed={id === active} disabled={busy} onClick={() => onSwitch(id)}
                title={scenario.isDefault ? 'Исходное состояние из order.json' : scenario.label}
                className="flex min-h-8 grow items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-1 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 aria-pressed:border-blue-500 aria-pressed:bg-blue-700 aria-pressed:text-white min-[860px]:text-xs lg:gap-2 lg:px-2.5 lg:text-[13px]">
                {scenario.isDefault && <span className="size-1.5 rounded-full bg-blue-200" />}
                {scenario.shortLabel}
              </button>
            );
          })}
        </div>
        {data.fallback && <p className="col-span-3 text-xs text-amber-200" role="status">API недоступен. Сценарии переключаются локально.</p>}
      </div>
    </section>
  );
}
