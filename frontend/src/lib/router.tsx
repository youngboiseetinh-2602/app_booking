import { useSyncExternalStore } from 'react';
import type { AnchorHTMLAttributes, MouseEvent } from 'react';

function subscribe(callback: () => void): () => void {
  window.addEventListener('popstate', callback);
  window.addEventListener('hashchange', callback);
  return () => { window.removeEventListener('popstate', callback); window.removeEventListener('hashchange', callback); };
}

export function useLocation(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname + window.location.search + window.location.hash);
}

export function navigate(to: string, replace = false, options: { preserveView?: boolean } = {}): void {
  if (replace) window.history.replaceState(null, '', to);
  else window.history.pushState(null, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  if (options.preserveView) return;
  requestAnimationFrame(() => {
    const target = window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (target) { target.scrollIntoView({ behavior: 'instant' }); target.focus({ preventScroll: true }); }
    else { window.scrollTo({ top: 0, behavior: 'instant' }); document.getElementById('page-title')?.focus({ preventScroll: true }); }
  });
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
}

export function Link({ to, onClick, children, ...props }: LinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target) return;
    event.preventDefault();
    navigate(to);
  }
  return <a href={to} onClick={handleClick} {...props}>{children}</a>;
}
