'use client';

import { useEffect, type ReactNode } from 'react';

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

/** Hoja que sube desde abajo (como en las apps del celular). */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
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
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-fondo px-4 pb-8 pt-3"
        onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stone-300" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="min-w-0 break-words text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="px-2 text-2xl leading-none text-stone-400" aria-label="Cerrar">×</button>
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
