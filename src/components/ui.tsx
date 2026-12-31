'use client';

import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { shouldClose } from '@/lib/sheet-drag';

/** Piezas de interfaz chicas y reutilizables. */

export function Button({
  children, onClick, variant = 'primary', type = 'button', disabled, className = '',
}: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  type?: 'button' | 'submit'; disabled?: boolean; className?: string;
}) {
  const styles = {
    primary: 'bg-marca text-white font-semibold',
    secondary: 'border border-stone-300 bg-white font-medium',
    ghost: 'text-marca font-medium',
    danger: 'border border-en-contra/30 text-en-contra font-medium',
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`break-words rounded-xl px-4 py-3 active:scale-[0.98] disabled:opacity-50 ${styles} ${className}`}>
      {children}
    </button>
  );
}

/**
 * Hoja que sube desde abajo (como en las apps del celular). Se cierra arrastrando hacia abajo
 * desde la parte de arriba: solo desde ahí, para no perder un gasto a medio cargar al deslizar el contenido.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; time: number } | null>(null);

  function move(offset: number, animated: boolean) {
    const el = sheet.current;
    if (!el || !backdrop.current) return;
    const ease = animated ? '200ms ease-out' : '0s';
    el.style.transition = `transform ${ease}`;
    el.style.transform = offset ? `translateY(${offset}px)` : '';
    backdrop.current.style.transition = `background-color ${ease}`;
    backdrop.current.style.backgroundColor = offset ? `rgb(0 0 0 / ${0.4 * Math.max(0, 1 - offset / el.offsetHeight)})` : '';
  }

  const dragHandlers = {
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
      drag.current = { y: e.clientY, time: e.timeStamp };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      if (drag.current) move(Math.max(0, e.clientY - drag.current.y), false);
    },
    onPointerUp(e: PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      const height = sheet.current?.offsetHeight ?? 0;
      drag.current = null;
      if (!start) return;
      if (!shouldClose(e.clientY - start.y, e.timeStamp - start.time, height)) return move(0, true);
      move(height, true);
      setTimeout(onClose, 200);
    },
    onPointerCancel() {
      drag.current = null;
      move(0, true);
    },
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={backdrop} className="hoja-fondo fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div ref={sheet} role="dialog" aria-modal="true" aria-label={title}
        className="hoja max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl bg-fondo px-4 pb-8"
        onClick={(e) => e.stopPropagation()}>
        <div {...dragHandlers} className="sticky top-0 z-10 -mx-4 cursor-grab touch-none select-none bg-fondo px-4 pb-3 pt-2.5 active:cursor-grabbing">
          <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-stone-300" />
          <div className="flex items-center justify-between">
            <h2 className="min-w-0 break-words text-lg font-semibold">{title}</h2>
            <button onClick={onClose} className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center text-2xl leading-none text-stone-500" aria-label="Cerrar">×</button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={`max-w-full break-words rounded-full px-3 py-1.5 text-sm ${active ? 'bg-marca text-white' : 'border border-stone-300 bg-white text-stone-700'}`}>
      {children}
    </button>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-xl bg-en-contra-fondo px-3 py-2 text-sm text-en-contra">{children}</p>;
}

export const CATEGORY_LABEL: Record<string, string> = {
  comida: '🍽️ Comida', transporte: '🚗 Transporte', alojamiento: '🛏️ Alojamiento', bebida: '🍷 Bebida',
  entradas: '🎟️ Entradas', super: '🛒 Súper', otro: '📦 Otro', sin_categoria: '· Sin categoría',
};
