import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Connect to your Firebase project, reusing the connection if one exists.
// The values come from .env.local, which is why that file name matters.
const app = getApps().length
  ? getApp()
  : initializeApp({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    });

// Two "handles" the rest of the app will import:
// auth = logging in and creating users, db = reading and writing data.
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// By default a failing upload is retried silently for 10 minutes, which leaves
// "Save" spinning forever. Give up after 30 seconds so the user sees an error.
storage.maxUploadRetryTime = 30_000;
storage.maxOperationRetryTime = 30_000;