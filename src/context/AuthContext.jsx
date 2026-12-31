import { useState, useEffect } from "react";
import { onIdTokenChanged, signOut } from "firebase/auth";
import { auth, communitySessionsEnabled } from "../firebase/config.js";

import { AuthContext } from "./useAuth.js";

// AQUÍ DEFINIMOS A LOS JEFES
const ADMIN_EMAILS = [
  "logrosluisma@gmail.com",
  "sancheziguti@gmail.com",
  "diegoaminhernandez@gmail.com"
];

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [adminUid, setAdminUid] = useState(null);

  useEffect(() => {
    let version = 0;
    const unsubscribe = onIdTokenChanged(auth, async (currentUser) => {
      const request = ++version;
      setUser(currentUser);
      setLoading(false);
      if (!currentUser || !communitySessionsEnabled) {
        setAdminUid(null);
        return;
      }
      const token = await currentUser.getIdTokenResult().catch(() => null);
      if (request === version) setAdminUid(token?.claims.admin === true ? currentUser.uid : null);
    });
    return () => {
      version++;
      unsubscribe();
    };
  }, []);

  const logout = () => signOut(auth);

  const isAdmin = !!user && (communitySessionsEnabled
    ? adminUid === user.uid
    : ADMIN_EMAILS.includes(user.email));

  return (
    <AuthContext.Provider value={{ user, isAdmin, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};
