import { create } from 'zustand';

export type DialogType = 'info' | 'success' | 'warning' | 'danger';

export interface DialogOptions {
  title?: string;
  message: string;
  type?: DialogType;
  confirmText?: string;
  cancelText?: string;
  isConfirm?: boolean;
}

interface DialogStore {
  isOpen: boolean;
  options: DialogOptions;
  resolvePromise: ((value: boolean) => void) | null;
  openDialog: (options: DialogOptions) => Promise<boolean>;
  closeDialog: () => void;
  confirm: () => void;
  cancel: () => void;
}

export const useDialogStore = create<DialogStore>((set, get) => ({
  isOpen: false,
  options: {
    title: 'Notice',
    message: '',
    type: 'info',
    confirmText: 'OK',
    cancelText: 'Cancel',
    isConfirm: false,
  },
  resolvePromise: null,

  openDialog: (options: DialogOptions) => {
    return new Promise<boolean>((resolve) => {
      set({
        isOpen: true,
        options: {
          title: options.title || (options.isConfirm ? 'Confirm Action' : 'Notice'),
          message: options.message,
          type: options.type || (options.isConfirm ? 'warning' : 'info'),
          confirmText: options.confirmText || (options.isConfirm ? 'Confirm' : 'Got It'),
          cancelText: options.cancelText || 'Cancel',
          isConfirm: Boolean(options.isConfirm),
        },
        resolvePromise: resolve,
      });
    });
  },

  closeDialog: () => {
    const { resolvePromise } = get();
    if (resolvePromise) resolvePromise(false);
    set({ isOpen: false, resolvePromise: null });
  },

  confirm: () => {
    const { resolvePromise } = get();
    if (resolvePromise) resolvePromise(true);
    set({ isOpen: false, resolvePromise: null });
  },

  cancel: () => {
    const { resolvePromise } = get();
    if (resolvePromise) resolvePromise(false);
    set({ isOpen: false, resolvePromise: null });
  },
}));

/**
 * Universal Dialog Helper
 * Can be called anywhere (inside or outside React components)
 */
export const dialog = {
  alert: (message: string, options?: { title?: string; type?: DialogType; confirmText?: string }): Promise<boolean> => {
    return useDialogStore.getState().openDialog({
      message,
      title: options?.title || 'Notice',
      type: options?.type || 'info',
      confirmText: options?.confirmText || 'Got It',
      isConfirm: false,
    });
  },

  confirm: (
    message: string,
    options?: { title?: string; type?: DialogType; confirmText?: string; cancelText?: string }
  ): Promise<boolean> => {
    return useDialogStore.getState().openDialog({
      message,
      title: options?.title || 'Confirmation',
      type: options?.type || 'warning',
      confirmText: options?.confirmText || 'Confirm',
      cancelText: options?.cancelText || 'Cancel',
      isConfirm: true,
    });
  },

  success: (message: string, title: string = 'Success', confirmText: string = 'Continue'): Promise<boolean> => {
    return useDialogStore.getState().openDialog({
      message,
      title,
      type: 'success',
      confirmText,
      isConfirm: false,
    });
  },

  error: (message: string, title: string = 'Error', confirmText: string = 'Dismiss'): Promise<boolean> => {
    return useDialogStore.getState().openDialog({
      message,
      title,
      type: 'danger',
      confirmText,
      isConfirm: false,
    });
  },
};
