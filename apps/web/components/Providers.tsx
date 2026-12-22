"use client";

// Shares two things with every screen: who is signed in, and a store of data
// already loaded from the API.

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { onAuthStateChanged } from "firebase/auth";
import { ApiError } from "@/lib/api";
import { auth } from "@/lib/firebase";

type Session = { ready: boolean; uid: string | null; email: string };

const SessionContext = createContext<Session>({ ready: false, uid: null, email: "" });

export function useSession() {
  return useContext(SessionContext);
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Data refreshes when a screen opens or the browser tab is focused.
        staleTime: 5_000,
        // Retry faults such as a dropped connection, not refusals.
        retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status < 500),
      },
    },
  });
}

export default function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  const [session, setSession] = useState<Session>({ ready: false, uid: null, email: "" });

  useEffect(() => {
    let previousUid: string | null = null;
    return onAuthStateChanged(auth, (user) => {
      const uid = user?.uid ?? null;
      // Never show one person's data to the next person to sign in.
      if (previousUid !== null && previousUid !== uid) queryClient.clear();
      previousUid = uid;
      setSession({ ready: true, uid, email: user?.email ?? "" });
    });
  }, [queryClient]);

  return (
    <SessionContext.Provider value={session}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </SessionContext.Provider>
  );
}
