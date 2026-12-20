import { useEffect } from 'react';

const SITE = 'HireBlind';

/** Sets the browser tab title for the current page, and restores the site name on leaving it. */
export function usePageTitle(title?: string | null) {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE}` : SITE;
    return () => {
      document.title = SITE;
    };
  }, [title]);
}
