import { useEffect, useState } from 'react';
import { searchMusic } from './search';

export function useCatalogResults(kind, query) {
  const [response, setResponse] = useState(null);
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const items = await searchMusic(kind, term, controller.signal);
        if (!controller.signal.aborted) setResponse({ kind, term, items, status: items.length ? 'ready' : 'empty' });
      } catch {
        if (!controller.signal.aborted) {
          setResponse({ kind, term, items: [], status: 'error' });
        }
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, term]);

  if (term.length < 2) return { items: [], status: 'idle' };
  return response?.kind === kind && response.term === term ? response : { items: [], status: 'loading' };
}
