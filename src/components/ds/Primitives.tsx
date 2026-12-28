import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Inbox,
  Info,
  X,
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* BUTTONS                                                                     */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const sizeStyles =
    size === 'sm'
      ? 'px-3 min-h-[34px] text-[13px] gap-1.5'
      : 'px-4 min-h-[42px] text-[14px] gap-2';

  const base = `inline-flex items-center justify-center rounded-lg font-semibold tracking-[-0.005em] transition-all duration-150 ease-out active:scale-[0.985] whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${sizeStyles}`;

  const styles: Record<ButtonVariant, string> = {
    primary:
      'bg-[var(--green-700)] text-white hover:bg-[var(--green-700-hover)] border border-transparent shadow-[var(--shadow-xs)]',
    secondary:
      'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--bg-surface-muted)] shadow-[var(--shadow-xs)]',
    danger:
      'bg-[var(--danger-bg)] text-white hover:bg-[var(--danger-bg-hover)] border border-transparent shadow-[var(--shadow-xs)]',
    ghost:
      'bg-transparent text-[var(--text-primary)] border border-transparent hover:bg-[var(--bg-hover)]',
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
      className={`rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] transition-colors duration-150 ${className}`}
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
              {idx > 0 && (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" aria-hidden="true" />
              )}
              {item.onClick && !isLast ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="text-[var(--text-muted)] hover:text-[var(--text-link)] hover:underline font-medium min-h-[26px] px-0.5 transition-colors"
                >
                  {item.label}
                </button>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={isLast ? 'font-semibold text-[var(--text-primary)]' : ''}
                >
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
  const styleMap: Record<
    StatusKind,
    { color: string; backgroundColor: string; borderColor: string }
  > = {
    pending: {
      color: 'var(--status-pending-fg)',
      backgroundColor: 'var(--status-pending-bg)',
      borderColor: 'var(--status-pending-border)',
    },
    verified: {
      color: 'var(--status-verified-fg)',
      backgroundColor: 'var(--status-verified-bg)',
      borderColor: 'var(--status-verified-border)',
    },
    locked: {
      color: 'var(--status-locked-fg)',
      backgroundColor: 'var(--status-locked-bg)',
      borderColor: 'var(--status-locked-border)',
    },
    error: {
      color: 'var(--status-error-fg)',
      backgroundColor: 'var(--status-error-bg)',
      borderColor: 'var(--status-error-border)',
    },
  };
  return (
    <span
      style={styleMap[status]}
      className="inline-flex items-center rounded-md border px-2 py-0.5 text-[12px] font-semibold leading-tight whitespace-nowrap"
    >
      {label ?? STATUS_LABELS[status]}
    </span>
  );
}

/**
 * K number is displayed as a distinct high-contrast green monospace tag for rapid visual scanning.
 */
export function KNumberTag({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center rounded-md bg-[#B0E888] border border-[#8DCC60] px-2 py-0.5 text-[12px] font-mono font-semibold text-[#141914] tabular-nums whitespace-nowrap">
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
        className="block text-[13.5px] font-semibold text-[var(--text-primary)]"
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
        <p
          id={`${id}-error`}
          role="alert"
          className="text-[12.5px] font-semibold text-[var(--text-heading)] flex items-center gap-1"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helper ? (
        <p id={`${id}-helper`} className="text-[12.5px] text-[var(--text-muted)]">
          {helper}
        </p>
      ) : null}
    </div>
  );
}

const inputBaseClass =
  'w-full min-h-[42px] rounded-lg border px-3.5 py-2 text-[14.5px] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-all duration-150 hover:border-[var(--line-strong)] focus:outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[var(--focus-ring)]/20';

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
          error ? 'border-[var(--maroon)] focus:border-[var(--maroon)] focus:ring-[var(--maroon)]/20' : 'border-[var(--line)]'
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
          error ? 'border-[var(--maroon)] focus:border-[var(--maroon)] focus:ring-[var(--maroon)]/20' : 'border-[var(--line)]'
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
          error ? 'border-[var(--maroon)] focus:border-[var(--maroon)] focus:ring-[var(--maroon)]/20' : 'border-[var(--line)]'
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
    <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--bg-surface-muted)]/60 px-6 py-10 text-center space-y-4">
      <div className="mx-auto w-11 h-11 rounded-xl bg-[var(--bg-surface)] border border-[var(--line)] flex items-center justify-center text-[var(--text-muted)] shadow-[var(--shadow-xs)]">
        <Inbox className="w-5 h-5" aria-hidden="true" />
      </div>
      <p className="text-[14.5px] text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
        {message}
      </p>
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
      <div className="klba-skeleton h-5 w-1/3 rounded-md" />
      <div className="klba-skeleton h-4 w-full rounded-md" />
      <div className="klba-skeleton h-4 w-4/5 rounded-md" />
    </Card>
  );
}

export function SkeletonTable({ rows = 4 }: { rows?: number }) {
  return (
    <div
      className="rounded-xl border border-[var(--line)] bg-[var(--bg-surface)] overflow-hidden"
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
          <div className="klba-skeleton h-5 w-24 rounded-md" />
          <div className="klba-skeleton h-3.5 w-36 rounded" />
          <div className="klba-skeleton h-3.5 w-24 rounded" />
          <div className="klba-skeleton h-5 w-20 rounded-md ml-auto" />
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

  const styleMap: Record<
    ToastItem['kind'],
    { bg: string; fg: string; border: string; Icon: typeof Info }
  > = {
    success: {
      bg: 'var(--status-verified-bg)',
      fg: 'var(--status-verified-fg)',
      border: 'var(--status-verified-border)',
      Icon: CheckCircle2,
    },
    info: {
      bg: 'var(--bg-surface)',
      fg: 'var(--text-primary)',
      border: 'var(--line-strong)',
      Icon: Info,
    },
    warning: {
      bg: 'var(--status-pending-bg)',
      fg: 'var(--status-pending-fg)',
      border: 'var(--status-pending-border)',
      Icon: AlertTriangle,
    },
    error: {
      bg: 'var(--status-error-bg)',
      fg: 'var(--status-error-fg)',
      border: 'var(--status-error-border)',
      Icon: AlertCircle,
    },
  };

  return (
    <div
      className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[70] flex flex-col gap-2 w-[calc(100%-32px)] max-w-md pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const { bg, fg, border, Icon } = styleMap[t.kind];
        return (
          <div
            key={t.id}
            role="status"
            style={{ backgroundColor: bg, color: fg, borderColor: border }}
            className="klba-toast-enter pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[13.5px] font-semibold shadow-[var(--shadow-md)] backdrop-blur-sm"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="leading-snug">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-md hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
