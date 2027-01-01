/**
 * LargeDialog — a dialog with a fixed header and footer and a body that scrolls, for work that
 * needs room: an editor, a picker, a preview. Short confirms and notices use ModalDialog.
 *
 * Shares ModalDialog's backdrop, tokens and keyboard behaviour (Escape closes the one on top, Tab
 * stays inside, focus goes back afterwards), so a ModalDialog opened later always sits above it.
 */
import { useTranslation } from "react-i18next";
import { useId, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "./icons/NativeIcons";
import { useDialogFocus } from "./useDialogFocus";
import "./ModalDialog.css";
import "./LargeDialog.css";

interface LargeDialogProps {
  title: string;
  subtitle?: ReactNode;
  /** Escape, the corner X and (unless switched off) a click on the backdrop. */
  onClose: () => void;
  /** Pass false when a stray click could lose work. */
  closeOnBackdrop?: boolean;
  width?: number;
  /** Fill the window's height instead of fitting the content. */
  tall?: boolean;
  footer?: ReactNode;
  bodyClassName?: string;
  children: ReactNode;
}

export default function LargeDialog({ title, subtitle, onClose, closeOnBackdrop = true, width = 640, tall, footer, bodyClassName, children }: LargeDialogProps) {
  const { t: tr } = useTranslation();
  const titleId = useId();
  const { backdropRef, cardRef, keepFocusInside } = useDialogFocus({ open: true, blocking: true, onEscape: onClose });
  return createPortal(
    <div
      ref={backdropRef}
      className="mce-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={closeOnBackdrop ? onClose : undefined}
    >
      <div
        ref={(node) => { cardRef.current = node; }}
        tabIndex={-1}
        className={`large-dialog${tall ? " large-dialog--tall" : ""}`}
        style={{ maxWidth: width }}
        onKeyDown={keepFocusInside}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="large-dialog__header">
          <div className="large-dialog__heading">
            <h2 id={titleId} className="large-dialog__title">{title}</h2>
            {subtitle ? <p className="large-dialog__subtitle">{subtitle}</p> : null}
          </div>
          <button type="button" className="large-dialog__close" onClick={onClose} aria-label={tr("ui.close")}>
            <X size={16} />
          </button>
        </header>
        <div className={`large-dialog__body${bodyClassName ? ` ${bodyClassName}` : ""}`}>{children}</div>
        {footer ? <footer className="large-dialog__footer">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}
