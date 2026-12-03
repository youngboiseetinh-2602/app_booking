import { useCallback, useEffect, useRef } from 'react';
export function useDialogDismiss(onDismiss: () => void, direction: 'down' | 'left' = 'down') {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const callback = useRef(onDismiss);
  const animation = useRef<Animation | null>(null);
  const closing = useRef(false);
  useEffect(() => { callback.current = onDismiss; }, [onDismiss]);

  const reset = useCallback(() => {
    const current = animation.current;
    animation.current = null;
    current?.cancel();
    closing.current = false;
    dialogRef.current?.removeAttribute('data-closing');
  }, []);

  useEffect(() => {
    const element = dialogRef.current;
    function blockWhileClosing(event: Event): void {
      if (closing.current) { event.preventDefault(); event.stopImmediatePropagation(); }
    }
    element?.addEventListener('click', blockWhileClosing, true);
    element?.addEventListener('keydown', blockWhileClosing, true);
    return () => {
      element?.removeEventListener('click', blockWhileClosing, true);
      element?.removeEventListener('keydown', blockWhileClosing, true);
      reset();
    };
  }, [reset]);

  const dismiss = useCallback(() => {
    if (closing.current) return;
    const element = dialogRef.current;
    if (!element?.open) {
      callback.current(); return;
    }
    closing.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof element.animate !== 'function') {
      callback.current(); return;
    }
    element.setAttribute('data-closing', 'true');
    const style = window.getComputedStyle(element);
    const duration = Number.parseFloat(style.getPropertyValue('--motion-fast')) || 160;
    const exit = element.animate([
      { opacity: style.opacity, transform: style.transform },
      { opacity: 0, transform: direction === 'left' ? 'translateX(-100%)' : 'translateY(6px)' },
    ], { duration, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
    animation.current = exit;
    void exit.finished.then(() => {
      if (animation.current === exit) callback.current();
    }).catch(() => { /* Navigation or unmount cancels the closing animation. */ });
  }, [direction]);

  return { dialogRef, dismiss, reset, closing };
}
