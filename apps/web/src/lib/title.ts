import { useEffect } from 'react';

/** "Schedule · Hostroll" in the tab, per route. */
export function useTitle(title: string | null) {
  useEffect(() => {
    document.title = title ? `${title} · Hostroll` : 'Hostroll · Live host scheduling and pay for online shops';
  }, [title]);
}
