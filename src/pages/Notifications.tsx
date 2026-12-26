import { useEffect, useState } from "react";
import { AlarmClock, Bell, Bug, CheckCheck, ChevronRight, ClipboardCheck, MessagesSquare } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { api, type Inbox, useLoad } from "../api.ts";
import { ErrorText, Segmented, Title } from "../ui.tsx";

const changed = "notifications-changed";

export function useUnread() {
  const [unread, setUnread] = useState(0);
  const { pathname } = useLocation();
  useEffect(() => {
    // a failed poll keeps the last count
    const check = () => api<Inbox>("/notifications").then((inbox) => setUnread(inbox.unread), () => {});
    void check();
    const timer = setInterval(check, 60_000);
    window.addEventListener(changed, check);
    return () => {
      clearInterval(timer);
      window.removeEventListener(changed, check);
    };
  }, [pathname]);
  return unread;
}

const iconFor = (message: string, link: string) => {
  if (link.startsWith("/forum")) return MessagesSquare;
  if (/-BUG-|^Bug /.test(message)) return Bug;
  if (/review|disetujui|dikembalikan|PIC/.test(message)) return ClipboardCheck;
  return Bell;
};

function ago(value: string) {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} jam lalu`;
  return new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

const row = "group flex items-center gap-3 rounded-2xl border p-3 transition hover:-translate-y-0.5";
const glow = "border-blue bg-white shadow-[0_0_16px_rgba(86,128,224,0.45)] hover:shadow-[0_0_26px_rgba(86,128,224,0.65)]";
const arrow = "shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-ink";

export default function Notifications() {
  const { data, error, reload } = useLoad<Inbox>("/notifications");
  const [readError, setReadError] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const items = data?.items.filter((n) => filter === "all" || !n.readAt);

  const read = async (id?: string) => {
    try {
      await api("/notifications/read", "POST", id ? { id } : {});
      setReadError("");
    } catch (e) {
      setReadError((e as Error).message);
    }
    window.dispatchEvent(new Event(changed));
    await reload();
  };

  return (
    <>
      <Title
        action={
          !!data?.unread && (
            <button className="btn-ghost" onClick={() => read()}>
              <CheckCheck size={16} />
              Tandai semua dibaca
            </button>
          )
        }
      >
        Notifikasi
      </Title>
      <ErrorText>{readError || error}</ErrorText>

      {!!data?.reminders.length && (
        <section className="mb-5">
          <h2 className="mb-2 font-semibold">Pengingat aktif ({data.reminders.length})</h2>
          <div className="grid gap-2">
            {data.reminders.map((r, i) => {
              const late = r.message.includes("lewat tenggat");
              return (
                <Link key={i} to={r.link} className={`${row} hover:shadow-md ${late ? "border-red-200 bg-red-50" : "border-amber/50 bg-amber/10"}`}>
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${late ? "bg-red-600 text-white" : "bg-amber"}`}>
                    <AlarmClock size={18} />
                  </span>
                  <span className="min-w-0 flex-1 font-semibold break-words">{r.message}</span>
                  <ChevronRight size={20} className={arrow} />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <div className="mb-3">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Semua" },
            { value: "unread", label: `Belum dibaca (${data?.unread ?? 0})` },
          ]}
        />
      </div>
      {items?.length === 0 && <p className="card">{filter === "all" ? "Belum ada notifikasi." : "Semua sudah dibaca."}</p>}
      <div className="grid gap-2">
        {items?.map((n) => {
          const Icon = iconFor(n.message, n.link);
          const unread = !n.readAt;
          return (
            <Link
              key={n.id}
              to={n.link}
              onClick={() => unread && read(n.id)}
              className={`${row} ${unread ? glow : "border-slate-200/70 bg-white/30 text-slate-500 hover:shadow-md"}`}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${unread ? "bg-blue text-white" : "bg-slate-200/70"}`}
              >
                <Icon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block break-words ${unread ? "font-bold" : ""}`}>{n.message}</span>
                <span className="text-xs text-slate-400">
                  {ago(n.createdAt)}
                </span>
              </span>
              {unread && (
                <span
                  role="img"
                  aria-label="Belum dibaca"
                  className="size-2.5 shrink-0 animate-pulse rounded-full bg-blue shadow-[0_0_10px_4px_rgba(86,128,224,0.6)]"
                />
              )}
              <ChevronRight size={20} className={arrow} />
            </Link>
          );
        })}
      </div>
    </>
  );
}
