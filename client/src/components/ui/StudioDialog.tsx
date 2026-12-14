import { useLayoutEffect, useRef, type ReactNode } from 'react';

type Props = {
  children: ReactNode;
  onClose: () => void;
  titleId?: string;
  label?: string;
};

export function StudioDialog({ children, onClose, titleId, label }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={titleId} aria-label={label}
      className="studio-dialog" onCancel={event => {
        event.preventDefault();
        onClose();
      }}>
      {children}
    </dialog>
  );
}
