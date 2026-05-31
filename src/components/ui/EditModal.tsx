'use client';

import { useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Button from './Button';
import { useLanguage } from '@/lib/i18n/language-context';

export interface EditModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  loading?: boolean;
  submitLabel?: string;
  cancelLabel?: string;
  className?: string;
  children: React.ReactNode;
}

function EditModal({
  open,
  title,
  onClose,
  onSubmit,
  loading = false,
  submitLabel,
  cancelLabel,
  className,
  children,
}: EditModalProps) {
  const { t } = useLanguage();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Auto-focus cancel button on open
  useEffect(() => {
    if (open) {
      cancelRef.current?.focus();
    }
  }, [open]);

  // ESC key closes modal
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Focus trap: Tab cycles within modal
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusable = dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    []
  );

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-modal-title"
        className={`relative flex w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-xl)] border border-nb-border-subtle bg-nb-bg shadow-lg${className ? ` ${className}` : ''}`}
        style={{ maxHeight: 'min(90vh, 800px)' }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* 标题 — 固定 */}
        <div className="shrink-0 px-6 py-4">
          <h2
            id="edit-modal-title"
            className="text-base font-semibold text-nb-text"
          >
            {title}
          </h2>
        </div>

        {/* 内容区 — 可滚动，滚动条在内边距内侧 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 [scrollbar-color:var(--color-nb-border-subtle)_transparent] [scrollbar-width:thin]">
          {children}
        </div>

        {/* 按钮 — 固定 */}
        <div className="shrink-0 border-t border-nb-border-subtle px-6 py-4">
          <div className="flex justify-end gap-3">
            <Button
              ref={cancelRef}
              variant="secondary"
              onClick={onClose}
              disabled={loading}
            >
              {cancelLabel || t('common.cancel', 'Cancel')}
            </Button>
            <Button
              variant="primary"
              onClick={onSubmit}
              loading={loading}
            >
              {submitLabel || t('common.submit', 'Submit')}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default EditModal;
