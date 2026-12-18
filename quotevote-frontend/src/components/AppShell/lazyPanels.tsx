"use client";

import { useEffect, useState, type ComponentType, type ReactElement } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SubmitPostSkeleton } from "@/components/SubmitPost/SubmitPostSkeleton";
import type { LazyPanel, PanelPlaceholderState } from "@/types/appShell";
import type { NotificationsInboxProps } from "@/types/notification";
import type { SubmitPostProps } from "@/types/components";

/*
 * The panels the app shell opens on request: Messages, Notifications and Create Quote.
 * Each one's code loads the first time it opens instead of with every page (#87). While it
 * loads, a placeholder fills the panel in the content's own layout, so nothing moves when
 * the content arrives. The panels themselves (sheet, dialog, scrim) stay in the shell.
 * If the code can't load, the placeholder says so; the next open tries again.
 */

/** Shown in place of a panel whose code couldn't load. */
function PanelLoadFailed({ onClose }: { onClose?: () => void }): ReactElement {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <p role="alert" className="text-sm text-muted-foreground">
        Couldn&apos;t load. Close and open again to retry.
      </p>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border px-3 py-1.5 text-sm font-semibold"
        >
          Close
        </button>
      )}
    </div>
  );
}

function ChatContentSkeleton({ failed }: PanelPlaceholderState): ReactElement {
  return (
    <div className="qv-msg" aria-busy={!failed}>
      <section className="qv-msg-list">
        {failed ? (
          <PanelLoadFailed />
        ) : (
          <>
            <div className="qv-msg-head">
              <Skeleton className="h-7 w-32" />
            </div>
            <div className="flex flex-col gap-3 p-4">
              {[0, 1, 2, 3, 4].map((row) => (
                <Skeleton key={row} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** Keeps the inbox's title and description, which name the panel for screen readers. */
function NotificationsInboxSkeleton({
  TitleAs = "h1",
  DescriptionAs = "p",
  onClose,
  failed,
}: NotificationsInboxProps & PanelPlaceholderState): ReactElement {
  return (
    <div className="qv-notif" aria-busy={!failed}>
      <div className="qv-notif-head">
        <div className="qv-notif-titlebar">
          <div className="qv-notif-titles">
            <TitleAs className="qv-notif-title">Notifications</TitleAs>
            <DescriptionAs className="qv-notif-sub">
              {failed ? "Couldn't load" : "Loading…"}
            </DescriptionAs>
          </div>
        </div>
      </div>
      {failed ? (
        <PanelLoadFailed onClose={onClose} />
      ) : (
        <div className="flex flex-col gap-3 p-4">
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      )}
    </div>
  );
}

/** On phones the composer fills the screen and holds its own close button, so keep one here. */
function SubmitPostPlaceholder({
  setOpen,
  failed,
}: SubmitPostProps & PanelPlaceholderState): ReactElement {
  return failed ? <PanelLoadFailed onClose={() => setOpen(false)} /> : <SubmitPostSkeleton />;
}

/**
 * A panel whose code loads on first open. Unlike `next/dynamic`, it doesn't suspend: once
 * the code is in (from `preload` or an earlier open), the content renders straight away.
 * Suspense would hold every reveal for up to 300 ms to avoid flicker (React 19), which made
 * the first open of Messages slower even with the code already downloaded.
 */
export function lazyPanel<P extends object>(
  load: () => Promise<ComponentType<P>>,
  Placeholder: (props: P & PanelPlaceholderState) => ReactElement
): LazyPanel<P> {
  let loaded: ComponentType<P> | null = null;
  let pending: Promise<ComponentType<P> | null> | null = null;

  const preload = (): Promise<ComponentType<P> | null> => {
    pending ??= load().then(
      (component) => (loaded = component),
      () => {
        // Offline or a failed deploy: try again on the next open.
        pending = null;
        return null;
      }
    );
    return pending;
  };

  function Panel(props: P): ReactElement {
    const [Component, setComponent] = useState<ComponentType<P> | null>(() => loaded);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      if (Component) return;
      let mounted = true;
      void preload().then((component) => {
        if (!mounted) return;
        if (component) setComponent(() => component);
        else setFailed(true);
      });
      return () => {
        mounted = false;
      };
    }, [Component]);

    return Component ? <Component {...props} /> : <Placeholder {...props} failed={failed} />;
  }

  return { Panel, preload };
}

const chat = lazyPanel<Record<string, never>>(
  () => import("@/components/Chat/ChatContent").then((module) => module.default),
  ChatContentSkeleton
);
const notifications = lazyPanel<NotificationsInboxProps>(
  () =>
    import("@/components/Notifications/NotificationsInbox").then(
      (module) => module.NotificationsInbox
    ),
  NotificationsInboxSkeleton
);
const submitPost = lazyPanel<SubmitPostProps>(
  () => import("@/components/SubmitPost/SubmitPost").then((module) => module.SubmitPost),
  SubmitPostPlaceholder
);

/** Messages: the chat list, conversations and buddies. */
export const LazyChatContent = chat.Panel;
/** Notifications: the inbox shown in the side panel. */
export const LazyNotificationsInbox = notifications.Panel;
/** Create Quote: the composer inside the dialog. */
export const LazySubmitPost = submitPost.Panel;

/**
 * Starts loading all three panels' code without showing anything. The shell calls it once a
 * signed-in page has loaded and the browser is idle, so the first open doesn't wait for the
 * download.
 */
export function preloadShellPanels(): void {
  void chat.preload();
  void notifications.preload();
  void submitPost.preload();
}
