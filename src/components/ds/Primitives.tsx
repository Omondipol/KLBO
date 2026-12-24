import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { ChevronRight, X } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* BUTTONS                                                                     */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg px-4 min-h-[44px] text-[15px] font-bold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

  const styles: Record<ButtonVariant, string> = {
    primary:
      'bg-[var(--green-700)] text-white hover:bg-[var(--green-700-hover)] border border-transparent',
    secondary:
      'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--line)] hover:border-[var(--green-700)]',
    danger:
      'bg-[var(--danger-bg)] text-white hover:bg-[var(--danger-bg-hover)] border border-transparent',
  };

  return (
    <button type={type} className={`${base} ${styles[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* CARD                                                                        */
/* -------------------------------------------------------------------------- */

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={`rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] p-5 ${className}`}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* BREADCRUMBS                                                                 */
/* -------------------------------------------------------------------------- */

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-1.5">
      <ol className="flex flex-wrap items-center gap-1 text-[13px] text-[var(--text-muted)]">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1">
              {idx > 0 && <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              {item.onClick && !isLast ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="text-[var(--text-link)] hover:underline font-normal min-h-[28px] px-0.5"
                >
                  {item.label}
                </button>
              ) : (
                <span aria-current={isLast ? 'page' : undefined} className={isLast ? 'font-bold text-[var(--text-primary)]' : ''}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/* STATUS CHIPS & K-NUMBER TAG                                                 */
/* -------------------------------------------------------------------------- */

export type StatusKind = 'pending' | 'verified' | 'locked' | 'error';

const STATUS_LABELS: Record<StatusKind, string> = {
  pending: 'Pending',
  verified: 'Verified',
  locked: 'Locked',
  error: 'Removed',
};

export function StatusChip({
  status,
  label,
}: {
  status: StatusKind;
  label?: string;
}) {
  const styleMap: Record<StatusKind, { color: string; backgroundColor: string }> = {
    pending: { color: 'var(--status-pending-fg)', backgroundColor: 'var(--status-pending-bg)' },
    verified: { color: 'var(--status-verified-fg)', backgroundColor: 'var(--status-verified-bg)' },
    locked: { color: 'var(--status-locked-fg)', backgroundColor: 'var(--status-locked-bg)' },
    error: { color: 'var(--status-error-fg)', backgroundColor: 'var(--status-error-bg)' },
  };
  return (
    <span
      style={styleMap[status]}
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-bold whitespace-nowrap"
    >
      {label ?? STATUS_LABELS[status]}
    </span>
  );
}

/**
 * K number is ALWAYS displayed as a rounded tag with --green-300 background and bold dark text.
 */
export function KNumberTag({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-[#B0E888] px-2.5 py-0.5 text-[13px] font-bold text-[#111111] tabular-nums whitespace-nowrap">
      {value}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* FORMS (label above field, required marker, inline error text below)         */
/* -------------------------------------------------------------------------- */

interface FieldWrapperProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  helper?: string;
  children: ReactNode;
}

export function FieldWrapper({
  id,
  label,
  required,
  error,
  helper,
  children,
}: FieldWrapperProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-[14px] font-bold text-[var(--text-primary)]"
      >
        {label}
        {required && (
          <span className="ml-1 text-[var(--text-heading)]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[13px] font-bold text-[var(--text-heading)]">
          {error}
        </p>
      ) : helper ? (
        <p id={`${id}-helper`} className="text-[13px] text-[var(--text-muted)]">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

const inputBaseClass =
  'w-full min-h-[44px] rounded-lg border px-3 py-2 text-[16px] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors';

export function TextField({
  id,
  label,
  required,
  error,
  helper,
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string;
  helper?: string;
}) {
  return (
    <FieldWrapper id={id} label={label} required={required} error={error} helper={helper}>
      <input
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : helper ? `${id}-helper` : undefined}
        className={`${inputBaseClass} ${
          error ? 'border-[var(--maroon)]' : 'border-[var(--line)]'
        } ${className}`}
        {...rest}
      />
    </FieldWrapper>
  );
}

export function SelectField({
  id,
  label,
  required,
  error,
  helper,
  children,
  className = '',
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & {
  id: string;
  label: string;
  error?: string;
  helper?: string;
  children: ReactNode;
}) {
  return (
    <FieldWrapper id={id} label={label} required={required} error={error} helper={helper}>
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : helper ? `${id}-helper` : undefined}
        className={`${inputBaseClass} ${
          error ? 'border-[var(--maroon)]' : 'border-[var(--line)]'
        } ${className}`}
        {...rest}
      >
        {children}
      </select>
    </FieldWrapper>
  );
}

export function TextAreaField({
  id,
  label,
  required,
  error,
  helper,
  className = '',
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  id: string;
  label: string;
  error?: string;
  helper?: string;
}) {
  return (
    <FieldWrapper id={id} label={label} required={required} error={error} helper={helper}>
      <textarea
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : helper ? `${id}-helper` : undefined}
        className={`${inputBaseClass} min-h-[96px] ${
          error ? 'border-[var(--maroon)]' : 'border-[var(--line)]'
        } ${className}`}
        {...rest}
      />
    </FieldWrapper>
  );
}

/* -------------------------------------------------------------------------- */
/* EMPTY STATE                                                                 */
/* -------------------------------------------------------------------------- */

export function EmptyState({
  message,
  actionLabel,
  onAction,
}: {
  message: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="rounded-[12px] border border-dashed border-[var(--line)] bg-[var(--bg-surface)] px-6 py-10 text-center space-y-4">
      <p className="text-[16px] text-[var(--text-muted)] max-w-md mx-auto">{message}</p>
      <Button variant="primary" onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* LOADING SKELETONS (no spinners)                                             */
/* -------------------------------------------------------------------------- */

export function SkeletonCard() {
  return (
    <Card className="space-y-3" aria-hidden="true">
      <div className="klba-skeleton h-5 w-1/3 rounded" />
      <div className="klba-skeleton h-4 w-full rounded" />
      <div className="klba-skeleton h-4 w-4/5 rounded" />
    </Card>
  );
}

export function SkeletonTable({ rows = 4 }: { rows?: number }) {
  return (
    <div
      className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-surface)] overflow-hidden"
      role="status"
      aria-label="Loading records"
    >
      <div className="h-11 bg-[var(--bg-table-head)] border-b border-[var(--line)] px-4 flex items-center gap-4">
        <div className="klba-skeleton h-3.5 w-24 rounded" />
        <div className="klba-skeleton h-3.5 w-32 rounded" />
        <div className="klba-skeleton h-3.5 w-20 rounded" />
        <div className="klba-skeleton h-3.5 w-24 rounded ml-auto" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={`h-12 px-4 flex items-center gap-4 border-b border-[var(--line)] last:border-b-0 ${
            i % 2 === 1 ? 'bg-[var(--bg-zebra)]' : ''
          }`}
        >
          <div className="klba-skeleton h-4 w-24 rounded-full" />
          <div className="klba-skeleton h-3.5 w-36 rounded" />
          <div className="klba-skeleton h-3.5 w-24 rounded" />
          <div className="klba-skeleton h-5 w-20 rounded-full ml-auto" />
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TOAST MESSAGES (bottom centre)                                              */
/* -------------------------------------------------------------------------- */

export interface ToastItem {
  id: number;
  kind: 'success' | 'info' | 'warning' | 'error';
  message: string;
}

export function ToastHost({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  const styleMap: Record<ToastItem['kind'], { bg: string; fg: string; border: string }> = {
    success: { bg: 'var(--status-verified-bg)', fg: 'var(--status-verified-fg)', border: 'var(--green-700)' },
    info: { bg: 'var(--bg-surface)', fg: 'var(--text-primary)', border: 'var(--blue)' },
    warning: { bg: 'var(--status-pending-bg)', fg: 'var(--status-pending-fg)', border: '#B26A00' },
    error: { bg: 'var(--status-error-bg)', fg: 'var(--status-error-fg)', border: 'var(--maroon)' },
  };

  return (
    <div
      className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[calc(100%-32px)] max-w-md pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const s = styleMap[t.kind];
        return (
          <div
            key={t.id}
            role="status"
            style={{ backgroundColor: s.bg, color: s.fg, borderColor: s.border }}
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-[10px] border-2 px-4 py-3 text-[14px] font-bold shadow-lg"
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded hover:opacity-75 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
