'use client';

import { forwardRef, useCallback, useId, useLayoutEffect, useRef } from 'react';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from 'react';
import { AlertCircle } from 'lucide-react';

export const inputClass =
  'field-control w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 placeholder:opacity-100 transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500';

export const errorInputClass = 'border-red-500';

export const labelClass =
  'block text-[13px] font-semibold tracking-[-0.01em] text-slate-800';

export const helperClass = 'text-xs leading-5 text-slate-500';

export const errorClass =
  'flex items-start gap-1.5 text-sm font-medium text-red-800';

export function FieldError({
  id,
  message,
}: {
  id?: string;
  message: string;
}) {
  return (
    <p id={id} role="alert" className={errorClass}>
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="break-words">{message}</span>
    </p>
  );
}

interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  id?: string;
  label: string;
  error?: string | null;
  helper?: string;
  hideLabel?: boolean;
  containerClassName?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  function TextField(
    {
      id,
      label,
      error,
      helper,
      hideLabel = false,
      containerClassName = '',
      className = '',
      ...props
    },
    ref,
  ) {
    const autoId = useId();
    const fieldId = id ?? autoId;
    const errorId = `${fieldId}-error`;
    const helperId = `${fieldId}-helper`;
    const describedBy =
      [error ? errorId : null, helper ? helperId : null]
        .filter(Boolean)
        .join(' ') || undefined;

    return (
      <div className={`min-w-0 ${containerClassName}`}>
        <label
          htmlFor={fieldId}
          className={hideLabel ? 'sr-only' : labelClass}
        >
          {label}
        </label>
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputClass} ${hideLabel ? '' : 'mt-1.5'} ${
            error ? errorInputClass : ''
          } ${className}`}
          {...props}
        />
        {helper ? (
          <p id={helperId} className={`${helperClass} mt-1`}>
            {helper}
          </p>
        ) : null}
        {error ? (
          <div className="mt-1">
            <FieldError id={errorId} message={error} />
          </div>
        ) : null}
      </div>
    );
  },
);

interface TextAreaFieldProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  id?: string;
  label: string;
  error?: string | null;
  helper?: string;
  hideLabel?: boolean;
  autoResize?: boolean;
  containerClassName?: string;
}

export const TextAreaField = forwardRef<
  HTMLTextAreaElement,
  TextAreaFieldProps
>(function TextAreaField(
  {
    id,
    label,
    error,
    helper,
    hideLabel = false,
    autoResize = false,
    containerClassName = '',
    className = '',
    rows = 4,
    value,
    ...props
  },
  ref,
) {
  const autoId = useId();
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const fieldId = id ?? autoId;
  const errorId = `${fieldId}-error`;
  const helperId = `${fieldId}-helper`;
  const describedBy =
    [error ? errorId : null, helper ? helperId : null].filter(Boolean).join(' ') ||
    undefined;
  const resizeToContent = useCallback(() => {
    const element = textAreaRef.current;
    if (!autoResize || !element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [autoResize]);

  useLayoutEffect(() => {
    resizeToContent();
  }, [resizeToContent, value]);

  const setTextAreaRef = useCallback(
    (element: HTMLTextAreaElement | null) => {
      textAreaRef.current = element;
      if (typeof ref === 'function') ref(element);
      else if (ref) ref.current = element;
    },
    [ref],
  );

  return (
    <div className={`min-w-0 ${containerClassName}`}>
      <label htmlFor={fieldId} className={hideLabel ? 'sr-only' : labelClass}>
        {label}
      </label>
      <textarea
        ref={setTextAreaRef}
        id={fieldId}
        rows={rows}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${inputClass} leading-6 ${autoResize ? 'resize-none overflow-hidden' : 'resize-y'} ${
          hideLabel ? '' : 'mt-1.5'
        } ${error ? errorInputClass : ''} ${className}`}
        {...props}
      />
      {helper ? (
        <p id={helperId} className={`${helperClass} mt-1`}>
          {helper}
        </p>
      ) : null}
      {error ? (
        <div className="mt-1">
          <FieldError id={errorId} message={error} />
        </div>
      ) : null}
    </div>
  );
});

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

const BUTTON_BASE =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'border-brand-700 bg-brand-700 text-white',
  secondary: 'border-slate-300 bg-white text-slate-800',
  ghost: 'border-transparent text-brand-700',
  danger: 'border-red-300 bg-red-50 text-red-800',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { variant = 'primary', className = '', children, type = 'button', ...props },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        className={`ui-button ui-button-${variant} ${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${className}`}
        {...props}
      >
        {children}
      </button>
    );
  },
);

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'secondary' | 'danger' | 'ghost';
  children: ReactNode;
}

const ICON_BUTTON_VARIANTS: Record<
  'secondary' | 'danger' | 'ghost',
  string
> = {
  secondary: 'border border-slate-300 bg-white text-slate-600',
  danger: 'border border-red-200 bg-white text-red-700',
  ghost: 'border-transparent text-slate-600',
};

export function IconButton({
  label,
  variant = 'secondary',
  className = '',
  children,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`ui-icon-button ui-icon-button-${variant} inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 ${ICON_BUTTON_VARIANTS[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
