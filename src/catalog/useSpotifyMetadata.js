import { useEffect, useState } from 'react';
import { referenceKey, spotifyReference } from './reference.ts';

export function useSpotifyMetadata(items) {
  const [response, setResponse] = useState(null);
  const refs = items.filter(item => item && !item.name).map(item => spotifyReference(item)).filter(Boolean);
  const key = [...new Set(refs.map(referenceKey))].sort().join(',');

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    async function resolve() {
      const results = {};
      const keys = key.split(',');
      for (let index = 0; index < keys.length; index += 8) {
        const query = new URLSearchParams({ resolve: keys.slice(index, index + 8).join(',') });
        try {
          const response = await fetch(`/api/spotify?${query}`, { signal: controller.signal, cache: 'no-store' });
          if (!response.ok) break;
          Object.assign(results, await response.json());
        } catch {
          break;
        }
      }
      if (!controller.signal.aborted) setResponse({ key, results });
    }
    void resolve();
    return () => controller.abort();
  }, [key]);

  return response?.key === key ? response.results : {};
}
