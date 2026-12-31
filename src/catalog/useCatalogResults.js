import { useEffect, useState } from 'react';
import { searchMusic } from './search';
import { useAuth } from '../context/useAuth';

export function useCatalogResults(kind, query) {
  const { user } = useAuth();
  const [response, setResponse] = useState(null);
  const [retryCount, retrySearch] = useState(0);
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2 || !user) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const items = await searchMusic(kind, term, controller.signal, 'musicbrainz', await user.getIdToken());
        if (!controller.signal.aborted) setResponse({ uid: user.uid, kind, term, retryCount, items, status: items.length ? 'ready' : 'empty' });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResponse({ uid: user.uid, kind, term, retryCount, items: [], status: error.message === 'busy' ? 'busy' : 'error' });
        }
      }
    }, 850);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, term, retryCount, user]);

  if (term.length < 2) return { items: [], status: 'idle' };
  if (!user) return { items: [], status: 'error' };
  return response?.uid === user.uid && response.kind === kind && response.term === term && response.retryCount === retryCount
    ? { ...response, retry: () => retrySearch(count => count + 1) }
    : { items: [], status: 'loading' };
}
