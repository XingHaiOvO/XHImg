import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { X, LoaderCircle, Search } from 'lucide-react';
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
const variants = cva('button', {
  variants: {
    variant: {
      default: 'primary',
      secondary: 'secondary',
      ghost: 'ghost',
      destructive: 'destructive',
    },
  },
  defaultVariants: { variant: 'default' },
});
export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof variants> & { asChild?: boolean }
>(({ className, variant, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(variants({ variant }), className)} ref={ref} {...props} />;
});
export function SearchInput({
  value,
  onValueChange,
  onKeyDown,
  inputRef,
  className = 'folder-search',
  ...props
}: Omit<React.ComponentPropsWithoutRef<'input'>, 'onChange' | 'value'> & {
  value: string;
  onValueChange: (value: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const local = React.useRef<HTMLInputElement>(null);
  const input = inputRef ?? local;
  const [draft, setDraft] = React.useState<string>();
  function clear() {
    setDraft(undefined);
    onValueChange('');
    input.current?.focus({ preventScroll: true });
  }
  return (
    <div className={cn('search-control', className)}>
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        enterKeyHint="search"
        {...props}
        ref={input}
        value={draft ?? value}
        onCompositionStart={(event) => setDraft(event.currentTarget.value)}
        onCompositionEnd={(event) => {
          setDraft(undefined);
          onValueChange(event.currentTarget.value);
        }}
        onChange={(event) => {
          if ((event.nativeEvent as InputEvent).isComposing) setDraft(event.target.value);
          else onValueChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && value) {
            event.preventDefault();
            event.stopPropagation();
            clear();
          } else onKeyDown?.(event);
        }}
      />
      {value && !props.disabled && (
        <button type="button" className="search-clear" aria-label="清空搜索" onClick={clear}>
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function Select({ children, onKeyDown, ...props }: React.ComponentProps<'select'>) {
  function handleKeyDown(event: React.KeyboardEvent<HTMLSelectElement>) {
    onKeyDown?.(event);
    const select = event.currentTarget;
    // A closed base-select otherwise scrolls the page on Home/End.
    if (
      (event.key !== 'Home' && event.key !== 'End') ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.target !== select ||
      !CSS.supports('appearance: base-select') ||
      select.matches(':open')
    )
      return;
    event.preventDefault();
    const options = select.querySelectorAll<HTMLOptionElement>('option:enabled');
    const next = options[event.key === 'Home' ? 0 : options.length - 1];
    if (!next || next.selected) return;
    select.selectedIndex = next.index;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return (
    <select {...props} onKeyDown={handleKeyDown}>
      <button type="button">{React.createElement('selectedcontent')}</button>
      {children}
    </select>
  );
}
export function Pagination({
  total,
  page,
  pageSize = 40,
  onChange,
}: {
  total: number;
  page: number;
  pageSize?: number;
  onChange: (page: number) => void;
}) {
  if (total <= pageSize) return null;
  return (
    <nav className="pagination" aria-label="分页">
      <Button
        type="button"
        variant="secondary"
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        上一页
      </Button>
      <span>
        第 {page} / {Math.ceil(total / pageSize)} 页
      </span>
      <Button
        type="button"
        variant="secondary"
        disabled={page * pageSize >= total}
        onClick={() => onChange(page + 1)}
      >
        下一页
      </Button>
    </nav>
  );
}
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  icon,
  children,
  footer,
  busy = false,
  cancelFocus = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  busy?: boolean;
  cancelFocus?: boolean;
}) {
  const opener = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    if (!open) return;
    // Let the IME or native picker consume Escape before Radix closes the dialog.
    const handlePickerEscape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        (event.isComposing || event.target instanceof HTMLOptionElement)
      ) {
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', handlePickerEscape, true);
    return () => window.removeEventListener('keydown', handlePickerEscape, true);
  }, [open]);
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(value) => {
        if (!busy) onOpenChange(value);
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="modal-overlay" />
        <DialogPrimitive.Content
          className="modal-content"
          aria-busy={busy}
          onEscapeKeyDown={(event) => {
            // Radix handles Escape on document capture, before the input can clear its query.
            const target = event.target;
            if (
              target instanceof HTMLInputElement &&
              target.matches('.search-control input') &&
              target.value
            )
              event.preventDefault();
          }}
          onOpenAutoFocus={(event) => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
            if (cancelFocus) {
              event.preventDefault();
              (event.currentTarget as HTMLElement)
                .querySelector<HTMLButtonElement>('[data-cancel]')
                ?.focus();
            }
          }}
          onCloseAutoFocus={(event) => {
            if (!opener.current?.isConnected) return;
            event.preventDefault();
            opener.current.focus({ preventScroll: true });
          }}
        >
          <header className="modal-heading">
            {icon && (
              <span className="modal-symbol" aria-hidden="true">
                {icon}
              </span>
            )}
            <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className={description ? 'muted' : 'sr-only'}>
              {description ?? title}
            </DialogPrimitive.Description>
            <DialogPrimitive.Close className="modal-close" aria-label="关闭" disabled={busy}>
              <X size={20} />
            </DialogPrimitive.Close>
          </header>
          <div className="modal-body">{children}</div>
          {footer && <footer className="modal-footer">{footer}</footer>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  const inputId = React.useId();
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      {React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<any>, {
            id: inputId,
            'aria-describedby': hint ? inputId + '-hint' : undefined,
          })
        : children}
      {hint && <small id={inputId + '-hint'}>{hint}</small>}
    </div>
  );
}
export function Check({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="check">
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  );
}
export function Busy() {
  return (
    <div className="empty" role="status">
      <LoaderCircle className="spin" />
      正在加载…
    </div>
  );
}

export function ActionFeedback({ action }: { action: { pending: boolean; error: string } }) {
  return (
    <>
      {action.pending && (
        <p className="form-status" role="status">
          <LoaderCircle size={16} className="spin" />
          正在提交，请稍候…
        </p>
      )}
      {action.error && (
        <p className="form-error" role="alert">
          {action.error}
        </p>
      )}
    </>
  );
}

export function QueryFeedback({
  query,
  backgroundOnly = false,
}: {
  query: {
    error?: string;
    refreshError?: string;
    refreshing?: boolean;
    reload: () => Promise<void>;
  };
  backgroundOnly?: boolean;
}) {
  const error = query.refreshError || (!backgroundOnly ? query.error : '');
  if (error)
    return (
      <div className="query-error" role="alert">
        <span>
          {error}
          {query.refreshError ? '，仍显示上次成功的数据。' : ''}
        </span>
        <Button variant="secondary" onClick={() => void query.reload()}>
          重试
        </Button>
      </div>
    );
  return (
    <div className="query-feedback" aria-busy={!!query.refreshing}>
      {query.refreshing && (
        <p className="refresh-status" role="status">
          <LoaderCircle size={14} className="spin" />
          正在刷新…
        </p>
      )}
    </div>
  );
}

const ConfirmContext = React.createContext<(message: string) => Promise<boolean>>(() =>
  Promise.resolve(false),
);
export const useConfirm = () => React.useContext(ConfirmContext);
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = React.useState('');
  const resolve = React.useRef<((value: boolean) => void) | undefined>(undefined);
  const finish = (value: boolean) => {
    resolve.current?.(value);
    resolve.current = undefined;
    setMessage('');
  };
  React.useEffect(() => () => resolve.current?.(false), []);
  return (
    <ConfirmContext.Provider
      value={(text) => {
        resolve.current?.(false);
        setMessage(text);
        return new Promise<boolean>((done) => {
          resolve.current = done;
        });
      }}
    >
      {children}
      <Modal
        open={!!message}
        onOpenChange={() => finish(false)}
        title="确认操作"
        description={message}
        cancelFocus
      >
        <div className="modal-actions">
          <Button data-cancel variant="secondary" onClick={() => finish(false)}>
            取消
          </Button>
          <Button variant="destructive" onClick={() => finish(true)}>
            确认执行
          </Button>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
}
