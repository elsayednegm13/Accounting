import { toast, type ExternalToast } from 'sonner';

export interface NotifyPromiseMessages<T> {
  loading: string;
  success: string | ((data: T) => string);
  error: string | ((error: unknown) => string);
}

export const notify = {
  success(message: string, options?: ExternalToast): string | number {
    return toast.success(message, options);
  },
  error(message: string, options?: ExternalToast): string | number {
    return toast.error(message, options);
  },
  warning(message: string, options?: ExternalToast): string | number {
    return toast.warning(message, options);
  },
  info(message: string, options?: ExternalToast): string | number {
    return toast.info(message, options);
  },
  promise<T>(promise: Promise<T> | (() => Promise<T>), messages: NotifyPromiseMessages<T>): string | number | { unwrap: () => Promise<T> } {
    return toast.promise(promise, messages);
  },
  dismiss(id?: string | number): string | number {
    return toast.dismiss(id);
  },
};
