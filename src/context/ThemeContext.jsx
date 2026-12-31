import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { db, themeSyncEnabled } from '../firebase/config.js';
import { atmosphereKey, defaultAtmosphere, parseAtmosphere } from '../design/atmospheres';
import { useAuth } from './useAuth.js';
import { ThemeContext } from './useTheme.js';

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // The current session can still use the selected atmosphere.
  }
}

export function ThemeProvider({ children }) {
  const { user, loading } = useAuth();
  return (
    <AccountTheme key={loading ? 'loading' : user?.uid || 'guest'} uid={user?.uid} loading={loading}>
      {children}
    </AccountTheme>
  );
}

function AccountTheme({ uid, loading, children }) {
  const accountKey = uid ? `${atmosphereKey}.${uid}` : null;
  const pendingKey = accountKey ? `${accountKey}.pending` : null;
  const [atmosphere, setAtmosphere] = useState(() => {
    const key = accountKey || (loading ? atmosphereKey : `${atmosphereKey}.guest`);
    return parseAtmosphere(readStorage(key)) || defaultAtmosphere;
  });
  const [syncStatus, setSyncStatus] = useState(() => pendingKey && readStorage(pendingKey) ? 'local' : 'idle');
  const selection = useRef(0);

  useLayoutEffect(() => {
    document.documentElement.dataset.atmosphere = atmosphere;
    if (!loading) store(atmosphereKey, atmosphere);
  }, [atmosphere, loading]);

  useEffect(() => {
    if (!uid || !themeSyncEnabled || readStorage(pendingKey)) return;
    let active = true;
    getDocFromServer(doc(db, 'users', uid, 'preferences', 'appearance')).then(snapshot => {
      if (!active || selection.current > 0) return;
      const saved = parseAtmosphere(snapshot.data()?.atmosphere);
      if (!saved) return;
      setAtmosphere(saved);
      store(accountKey, saved);
    }).catch(() => {
      // Use the per-account local preference while offline or unavailable.
    });
    return () => { active = false; };
  }, [uid, accountKey, pendingKey]);

  async function chooseAtmosphere(value) {
    const next = parseAtmosphere(value);
    if (!next || (next === atmosphere && syncStatus !== 'local')) return;
    setAtmosphere(next);
    store(accountKey || `${atmosphereKey}.guest`, next);
    if (!uid || !themeSyncEnabled) {
      setSyncStatus('local');
      return;
    }
    const revision = ++selection.current;
    store(pendingKey, next);
    setSyncStatus('saving');
    try {
      await setDoc(doc(db, 'users', uid, 'preferences', 'appearance'), { atmosphere: next });
      if (readStorage(pendingKey) === next) store(pendingKey, null);
      if (selection.current === revision) setSyncStatus('saved');
    } catch {
      if (selection.current === revision) setSyncStatus('local');
    }
  }

  return (
    <ThemeContext.Provider value={{ atmosphere, chooseAtmosphere, syncStatus, canSync: Boolean(uid && themeSyncEnabled) }}>
      {children}
    </ThemeContext.Provider>
  );
}
