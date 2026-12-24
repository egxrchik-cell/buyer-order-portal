import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  title: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  onClose: () => void;
}

export function Modal({ title, children, action, onClose }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // showModal удерживает фокус внутри окна и отключает остальную страницу.
    if (dialog.showModal) dialog.showModal();
    else dialog.open = true;
    dialog.querySelector('button')?.focus();
    return () => {
      dialog.close?.();
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 m-auto w-[calc(100%-1.5rem)] max-w-4xl max-h-none overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
    >
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4">
          <h2 id={titleId} className="text-base font-semibold leading-snug sm:text-lg">{title}</h2>
          <button type="button" className="icon-button shrink-0" aria-label="Закрыть окно" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {children}
        <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-4 py-3 max-[420px]:flex-col sm:px-6 sm:py-4">
          {action}
          <button type="button" className="button" onClick={onClose}><X size={16} />Закрыть</button>
        </footer>
      </div>
    </dialog>
  );
}
