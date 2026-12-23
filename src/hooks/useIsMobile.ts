import * as React from 'react';

const QUERY = '(max-width: 767px)';

/** True below the md breakpoint. The server and the first render say false, so the desktop layout is what hydrates. */
export function useIsMobile() {
  return React.useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(QUERY);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
