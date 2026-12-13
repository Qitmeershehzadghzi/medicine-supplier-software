import { useSyncExternalStore } from 'react';

const navigationEvent = 'pharmadistro:navigate';
const currentPath = () => window.location.pathname + window.location.search + window.location.hash;

function subscribe(listener) {
  window.addEventListener('popstate', listener);
  window.addEventListener(navigationEvent, listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(navigationEvent, listener);
  };
}

export function useWorkspaceLocation() {
  return useSyncExternalStore(subscribe, currentPath);
}

export function navigateWorkspace(path, { replace = false } = {}) {
  if (path === currentPath()) return;
  if (replace) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  window.dispatchEvent(new Event(navigationEvent));
  window.scrollTo({ top: 0 });
}

// Keep standard browser behavior for modified clicks and new tabs.
export function followWorkspaceLink(event) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey || event.currentTarget.target) return;
  event.preventDefault();
  navigateWorkspace(event.currentTarget.getAttribute('href'));
}
