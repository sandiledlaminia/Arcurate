import { useCallback, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/components/Providers";
import type { Me } from "@/domain/companies/me";
import { api, errorMessage } from "@/lib/api";

export const EVERY_MINUTE = 60_000;

// Loads data from the API, and keeps it fresh when the tab is focused again.
// Pass null to wait until the path is known. Pass pollEvery to also reload it
// on a timer, which pauses while the tab is hidden.
export function useApiQuery<T>(path: string | null, pollEvery?: number) {
  const { uid } = useSession();
  return useQuery({
    queryKey: [uid, path],
    queryFn: () => api<T>(path!),
    enabled: uid !== null && path !== null,
    refetchInterval: pollEvery,
  });
}

// Reloaded now and then because the link to the company logo expires.
export function useMe() {
  return useApiQuery<Me>("/me", 30 * EVERY_MINUTE);
}

// Replaces stored data after a save, so every screen shows the new value.
export function useSetApiData() {
  const { uid } = useSession();
  const queryClient = useQueryClient();
  return useCallback(
    <T,>(path: string, value: T | ((current: T | undefined) => T | undefined)) => {
      queryClient.setQueryData<T>([uid, path], value);
    },
    [queryClient, uid]
  );
}

// Marks loaded data as out of date. If it is on screen, it reloads now.
// "/attendance" also covers everything below it, such as "/attendance/tags".
export function useRefreshApiData() {
  const { uid } = useSession();
  const queryClient = useQueryClient();
  return useCallback(
    (path: string) => queryClient.invalidateQueries({
      predicate: ({ queryKey: [owner, loaded] }) =>
        owner === uid && typeof loaded === "string" && (loaded === path || loaded.startsWith(`${path}/`)),
    }),
    [queryClient, uid]
  );
}

// One group of settings: loads it, holds the user's edits, and saves them.
// Edits are kept apart from the loaded value, so a refresh in the background
// never overwrites what someone is typing.
//
// T is what the API gives. D is what the screen edits, when that is different
// (such as typed text for a number): "toDraft" turns one into the other.
// It saves with PUT unless "send" says otherwise. Pass null as the path when
// this person may not see the settings.
export function useSettingsForm<T, D = T>(
  path: string | null,
  options: { loadFailed: string; toDraft?: (value: T) => D; send?: (draft: D) => Promise<T> }
) {
  const query = useApiQuery<T>(path);
  const setApiData = useSetApiData();
  const [draft, setDraft] = useState<D | null>(null);

  const loaded: D | undefined =
    query.data === undefined ? undefined : options.toDraft ? options.toDraft(query.data) : (query.data as unknown as D);

  return {
    value: draft ?? loaded,
    // Once loaded, a failed background refresh must not hide the form.
    loadError: query.data === undefined && query.error ? errorMessage(query.error, options.loadFailed) : "",
    // Typing a value and then typing the old one back is not a change.
    dirty: draft !== null && JSON.stringify(draft) !== JSON.stringify(loaded),
    edit: (value: D) => setDraft(value),
    discard: () => setDraft(null),
    // Throws when saving fails, and keeps the edits so they can be corrected.
    async save() {
      if (path === null || draft === null) return;
      const saved = options.send ? await options.send(draft) : await api<T>(path, "PUT", draft);
      setApiData(path, saved);
      setDraft(null);
    },
  };
}

export type SettingsForm<D> = {
  value: D | undefined;
  loadError: string;
  dirty: boolean;
  edit: (value: D) => void;
  discard: () => void;
  save: () => Promise<void>;
};
