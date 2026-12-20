/* eslint-disable react-refresh/only-export-components */
import { Toast as ToastPrimitive } from 'radix-ui';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { create } from 'zustand';
import { cn } from '@/lib/utils';

interface ToastItem {
  id: number;
  kind: 'success' | 'error';
  message: string;
}

const useToastStore = create<{ items: ToastItem[]; push: (item: Omit<ToastItem, 'id'>) => void; dismiss: (id: number) => void }>((set) => ({
  items: [],
  push: (item) => set((state) => ({ items: [...state.items, { ...item, id: Date.now() + Math.random() }] })),
  dismiss: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
}));

/** Brief confirmation or failure messages. Call from anywhere: `toast.success('Saved')`. */
export const toast = {
  success: (message: string) => useToastStore.getState().push({ kind: 'success', message }),
  error: (message: string) => useToastStore.getState().push({ kind: 'error', message }),
};

/** Mount once at the application root. */
export function Toaster() {
  const { items, dismiss } = useToastStore();
  return (
    <ToastPrimitive.Provider swipeDirection="right" duration={5000}>
      {items.map((item) => (
        <ToastPrimitive.Root
          key={item.id}
          onOpenChange={(open) => !open && dismiss(item.id)}
          className={cn(
            'flex animate-pop items-start gap-2.5 rounded-lg border bg-popover p-3 shadow-overlay',
            item.kind === 'error' && 'border-danger/30'
          )}
        >
          {item.kind === 'success' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          )}
          <ToastPrimitive.Description className="min-w-0 flex-1 text-sm text-foreground">{item.message}</ToastPrimitive.Description>
          <ToastPrimitive.Close className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Dismiss">
            <X className="size-3.5" />
          </ToastPrimitive.Close>
        </ToastPrimitive.Root>
      ))}
      <ToastPrimitive.Viewport className="fixed bottom-4 right-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2 outline-none" />
    </ToastPrimitive.Provider>
  );
}
