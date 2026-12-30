import { appPath } from "@agent-native/core/client/api-path";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconLock } from "@tabler/icons-react";
import { useState, type ReactNode } from "react";

import { Dialog, DialogDescription, DialogPopup, DialogTitle } from "@/components/ui/base-ui";
import { getTelegramInitData } from "@/lib/telegram";

interface AccessStatus {
  required: boolean;
  verified: boolean;
  channels: { username: string; url: string }[];
}

async function accessApi<T>(path: "status" | "verify", method: "GET" | "POST"): Promise<T> {
  const response = await fetch(appPath(`/api/access/${path}`), {
    method,
    headers: { "x-telegram-init-data": getTelegramInitData() },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error ?? "Something went wrong. Try again.");
  }
  return data as T;
}

export function JoinGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [missing, setMissing] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  const status = useQuery({
    queryKey: ["access-status"],
    queryFn: () => accessApi<AccessStatus>("status", "GET"),
    retry: false,
  });

  const verify = useMutation({
    mutationFn: () => accessApi<{ verified: boolean; missing: string[] }>("verify", "POST"),
    onSuccess: (result) => {
      setMissing(result.missing);
      if (result.verified) {
        setMessage("");
        queryClient.setQueryData<AccessStatus>(["access-status"], (current) =>
          current ? { ...current, verified: true } : current,
        );
      } else {
        setMessage("Join the channels below, then verify again.");
      }
    },
    onError: (error: Error) => setMessage(error.message),
  });

  if (status.isPending) return null;
  if (status.isError && !getTelegramInitData()) return <>{children}</>;

  const open = status.isError || (!!status.data?.required && !status.data.verified);
  return (
    <>
      {children}
      <Dialog open={open}>
        <DialogPopup className="join-gate-card" backdropClassName="join-gate-backdrop" showClose={false}>
          <span className="join-gate-icon"><IconLock size={26} /></span>
          <DialogTitle>Join to continue</DialogTitle>
          {status.isError ? (
            <>
              <DialogDescription>Could not check your channel membership. Please try again.</DialogDescription>
              <button className="camp-submit" onClick={() => void status.refetch()} disabled={status.isFetching}>
                {status.isFetching ? "Checking…" : "Try again"}
              </button>
            </>
          ) : (
            <>
              <DialogDescription>Join the required channels to unlock Mesobe Earn, then verify your membership.</DialogDescription>
              <ul className="join-gate-list">
                {status.data?.channels.map((channel) => (
                  <li key={channel.username}>
                    <a
                      className="task-start"
                      href={channel.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => {
                        const webApp = window.Telegram?.WebApp;
                        if (webApp?.openTelegramLink) {
                          event.preventDefault();
                          webApp.openTelegramLink(channel.url);
                        }
                      }}
                    >
                      Join @{channel.username}
                    </a>
                    {missing.includes(channel.username) && <span className="join-gate-missing">Not joined yet</span>}
                  </li>
                ))}
              </ul>
              {message && <p className="join-gate-message" aria-live="polite">{message}</p>}
              <button className="camp-submit" onClick={() => verify.mutate()} disabled={verify.isPending}>
                {verify.isPending ? "Checking…" : "Verify membership"}
              </button>
            </>
          )}
        </DialogPopup>
      </Dialog>
    </>
  );
}
