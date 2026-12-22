import { initializeApp, getApps, getApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectStorageEmulator, getStorage } from "firebase/storage";

// The values come from .env.local. Next.js copies each NEXT_PUBLIC_ value into
// the browser code, so every one must be written out in full here.
const appEnv = process.env.NEXT_PUBLIC_APP_ENV;
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const isLocal = appEnv === "local" || appEnv === "test";
if (!isLocal && appEnv !== "demo" && appEnv !== "live") {
  throw new Error("NEXT_PUBLIC_APP_ENV is missing. Copy .env.example to .env.local.");
}
if (!config.apiKey || !config.projectId) {
  throw new Error("Firebase settings are missing. Copy .env.example to .env.local.");
}
// Firebase treats project IDs starting with "demo-" as fake, so local work
// can never reach a real project, even if an emulator is not running.
if (isLocal !== config.projectId.startsWith("demo-")) {
  throw new Error(`Firebase project "${config.projectId}" does not match APP_ENV "${appEnv}".`);
}

// Reuse the connection if one exists.
const isFirstLoad = getApps().length === 0;
const app = isFirstLoad ? initializeApp(config) : getApp();

// auth = logging in and creating users, db and storage = the old Firestore and
// Storage code, which later phases replace with the API.
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

if (isLocal && isFirstLoad) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectStorageEmulator(storage, "127.0.0.1", 9199);
}

// By default a failing upload is retried silently for 10 minutes, which leaves
// "Save" spinning forever. Give up after 30 seconds so the user sees an error.
storage.maxUploadRetryTime = 30_000;
storage.maxOperationRetryTime = 30_000;
