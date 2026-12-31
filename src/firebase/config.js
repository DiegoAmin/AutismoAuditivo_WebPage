// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from "firebase/auth";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_API_KEY,
  authDomain: import.meta.env.VITE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_APP_ID
};

// Initialize Firebase
export const useEmulators = __FIREBASE_ENV__ === "emulator";
const app = initializeApp(useEmulators
  ? { projectId: "demo-musique", apiKey: "demo-musique", appId: "demo-musique", authDomain: "localhost" }
  : firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const themeSyncEnabled = useEmulators || import.meta.env.VITE_FIREBASE_THEME_SYNC === "true";
export const communitySessionsEnabled = useEmulators || import.meta.env.VITE_COMMUNITY_SESSIONS === "true";
export const spotifyDiscoveryEnabled = useEmulators || import.meta.env.VITE_SPOTIFY_DISCOVERY_ENABLED === "true";
export const personalEnabled = useEmulators || import.meta.env.VITE_PERSONAL === "true";

if (useEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
