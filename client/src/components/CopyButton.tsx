import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';

interface Props {
  value: string;
  label: string;
  className: string;
  children?: ReactNode;
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);
  // Буфер обмена без Clipboard API, например при показе по локальной сети без HTTPS.
  const input = document.createElement('textarea');
  input.value = value;
  input.style.cssText = 'position:fixed;inset:0 auto auto -10000px;opacity:0';
  const active = document.activeElement;
  document.body.append(input);
  try {
    input.select();
    if (!document.execCommand('copy')) throw new Error('Нет доступа к буферу обмена');
  } finally {
    input.remove();
    if (active instanceof HTMLElement) active.focus({ preventScroll: true });
  }
}

export function CopyButton({ value, label, className, children }: Props) {
  const [message, setMessage] = useState('');
  const timeout = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timeout.current), []);
  async function copy() {
    try {
      await copyText(value);
      setMessage('Скопировано');
    } catch {
      setMessage('Копирование недоступно');
    }
    window.clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => setMessage(''), 1800);
  }

  return (
    <button className={`relative ${className}`} aria-label={label} title={label} onClick={copy}>
      {children}
      {message === 'Скопировано' ? <Check className="text-emerald-700" size={16} /> : <Copy size={16} />}
      <span role="status" className="absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-md bg-slate-900 px-2 py-1 font-sans text-xs font-medium whitespace-nowrap text-white shadow-sm empty:hidden">
        {message}
      </span>
    </button>
  );
}
