"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronDown, Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { LoadError } from "@/app/load-error";
import { useLanguage } from "@/lib/i18n";
import { loadNotificationCounts, loadNotificationsFrom } from "@/lib/notifications/history";

const step = 30;

/**
 * How many notifications there are and how many are unread, counted by the database. `listKey` is the key of the
 * query behind the list ("project-notifications" or "portal-notifications"): refreshing that refreshes this too.
 */
export function useNotificationCounts(client: SupabaseClient | null, projectId: string | undefined, listKey: string, enabled = true) {
  return useQuery({
    queryKey: [listKey, projectId, "counts"],
    queryFn: () => loadNotificationCounts(client!, projectId!),
    enabled: Boolean(client && projectId) && enabled,
    refetchInterval: 60_000,
  }).data;
}

/** The notifications in `shown`, and the older ones thirty at a time. `children` draws the rows, as the screen already did. */
export function NotificationHistory<T extends { id: string }>({ client, projectId, listKey, columns, shown, children }: {
  client: SupabaseClient; projectId: string; listKey: string; columns: string; shown: T[]; children: (rows: T[]) => ReactNode;
}) {
  const { text } = useLanguage();
  const [open, setOpen] = useState(false);
  const counts = useNotificationCounts(client, projectId, listKey);
  const older = useInfiniteQuery({
    queryKey: [listKey, projectId, "older"],
    // The first part starts at the top again: many are written in the same instant, so "after the last one shown" could skip some.
    queryFn: ({ pageParam }) => loadNotificationsFrom<T>(client, projectId, columns, pageParam, pageParam ? step : shown.length + step),
    initialPageParam: 0,
    getNextPageParam: (_last: T[], pages: T[][]) => pages.flat().length,
    enabled: open,
    retry: false,
  });
  const rows = [...new Map([...shown, ...(open ? older.data?.pages.flat() ?? [] : [])].map((item) => [item.id, item])).values()];
  const failed = older.isFetchNextPageError || (older.isError && !older.data);
  const showOlder = () => {
    if (!open) setOpen(true);
    else if (older.data) void older.fetchNextPage();
    else void older.refetch();
  };
  return (
    <>
      {children(rows)}
      {failed ? <LoadError message={text("The older notifications could not be loaded.", "De oudere meldingen konden niet worden geladen.")} retry={showOlder} />
        : (counts?.total ?? 0) > rows.length ? (
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={older.isFetching} onClick={showOlder}>
            {older.isFetching ? <Loader2 className="spin" size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />} {text("Show older", "Oudere tonen")}
          </button>
        ) : null}
    </>
  );
}
