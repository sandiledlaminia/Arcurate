import { useCallback, useState, type FormEvent } from "react";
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

// A settings form: loads a value, holds the user's edits, and saves them.
// Edits are kept apart from the loaded value, so a refresh in the background
// never overwrites what someone is typing.
// It saves with PUT unless "send" says otherwise.
export function useSettingsForm<T>(
  path: string,
  options: { saved: string; loadFailed: string; saveFailed: string; send?: (value: T) => Promise<T> }
) {
  const query = useApiQuery<T>(path);
  const setApiData = useSetApiData();
  const [draft, setDraft] = useState<T | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function edit(value: T) {
    setDraft(value);
    setMessage("");
  }

  async function save(event: FormEvent, value: T) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      setApiData(path, await (options.send ? options.send(value) : api<T>(path, "PUT", value)));
      setDraft(null);
      setMessage(options.saved);
    } catch (err) {
      setError(errorMessage(err, options.saveFailed));
    } finally {
      setSaving(false);
    }
  }

  return {
    value: draft ?? query.data,
    loading: query.isPending,
    // Once loaded, a failed background refresh must not hide the form.
    loadError: query.data === undefined && query.error ? errorMessage(query.error, options.loadFailed) : "",
    edit,
    save,
    saving,
    error,
    message,
  };
}
