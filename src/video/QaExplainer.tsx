import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Audio, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const VIDEO_FPS = 30;
export const VIDEO_WIDTH = 1280;
export const VIDEO_HEIGHT = 720;

export interface Chapter {
  id: string;
  start: number;
  duration: number;
  label: string;
  summary: string;
  narration: string;
  audio: string;
}

const RAW_CHAPTERS = [
  {
    id: "intro",
    duration: 519, // matches ch1.mp3 (16.68s) + 0.6s breath
    label: "1. Gambaran Umum",
    summary: "Satu platform QA terpadu untuk Web, Ekstensi Chrome v1.7.0, dan Mobile PWA.",
    narration:
      "Halo! Selamat datang di QA Platform Unictive. Satu workspace terpadu untuk web, ekstensi Chrome, dan ponsel, agar pengujian sampai perbaikan developer jadi jauh lebih cepat dan rapi.",
    audio: "/audio/ch1.mp3",
  },
  {
    id: "roles",
    duration: 480, // matches ch2.mp3 (15.41s) + 0.6s breath
    label: "2. Peran & Checklist",
    summary: "Pembagian hak akses jelas untuk Lead, Officer, Associate, Developer, dan Tamu.",
    narration:
      "Setiap anggota tim punya peran yang jelas. Associate mengerjakan checklist dan mengajukan review, Officer memvalidasi timnya, sementara Lead memantau kesiapan rilis seluruh proyek.",
    audio: "/audio/ch2.mp3",
  },
  {
    id: "bugs",
    duration: 549, // matches ch3.mp3 (17.71s) + 0.6s breath
    label: "3. Test Case & Board Bug",
    summary: "Impor/ekspor Excel SIT & UAT, Board Kanban interaktif, dan repositori dokumen versi.",
    narration:
      "Skenario Detail, SIT, dan UAT dapat diimpor langsung dari Excel. Jika ada yang gagal, tinggal buat tiket bug di Board Kanban, lalu pantau dari Open sampai Closed lengkap dengan dokumen rilisnya.",
    audio: "/audio/ch3.mp3",
  },
  {
    id: "extension",
    duration: 585, // matches ch4.mp3 (18.89s) + 0.6s breath
    label: "4. Ekstensi Chrome v1.7.0",
    summary: "Rekam 1 tab atau seluruh layar hingga 5 menit dengan toolbar coret mengambang.",
    narration:
      "Dengan ekstensi QA Capture versi 1.7, kamu bisa merekam satu tab maupun seluruh layar hingga 5 menit. Pemilih layarnya lega, toolbar coretnya mengambang dengan kotak, panah, jeda, dan suara mikrofon.",
    audio: "/audio/ch4.mp3",
  },
  {
    id: "logs",
    duration: 549, // matches ch5.mp3 (17.74s) + 0.6s breath
    label: "5. Log Dev & Share Link",
    summary: "Video dan tabel Network & Console langsung tampil di link developer tanpa perlu login.",
    narration:
      "Begitu bug dibagikan lewat link developer atau WhatsApp, video dan tabel log Network serta Console langsung tampil otomatis tanpa perlu login. Developer bisa langsung memeriksa penyebab error dengan jelas.",
    audio: "/audio/ch5.mp3",
  },
];

let cursor = 0;
export const CHAPTERS: Chapter[] = RAW_CHAPTERS.map((ch) => {
  const item = { ...ch, start: cursor };
  cursor += ch.duration;
  return item;
});

export const TOTAL_FRAMES = cursor;

const FONT = '"Urbanist Variable", ui-sans-serif, system-ui, sans-serif';
const C = {
  ink: "#2a2e33",
  primary: "#3560c4",
  primarySoft: "#e3edfd",
  lime: "#cdf27e",
  sky: "#bfdcf9",
  amber: "#ffcc1f",
  red: "#dc2626",
  emerald: "#059669",
  muted: "#64748b",
  white: "#ffffff",
};

function useEnter(delay = 0) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: { damping: 16, stiffness: 120, mass: 0.9 },
  });
  return {
    opacity: interpolate(progress, [0, 1], [0, 1]),
    y: interpolate(progress, [0, 1], [28, 0]),
    scale: interpolate(progress, [0, 1], [0.94, 1]),
    progress,
  };
}

function FrameShell({
  step,
  title,
  subtitle,
  children,
}: {
  step: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const head = useEnter(0);
  const fadeOut = interpolate(frame, [Math.max(1, durationInFrames - 18), durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const bgStyle: CSSProperties = {
    background: "linear-gradient(155deg, #eef4e9 0%, #e6ecf5 55%, #e3edfd 100%)",
    fontFamily: FONT,
    color: C.ink,
    padding: "44px 64px 96px",
    display: "flex",
    flexDirection: "column",
    opacity: fadeOut,
  };

  return (
    <AbsoluteFill style={bgStyle}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 24,
          opacity: head.opacity,
          transform: `translateY(${head.y * 0.6}px)`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 999,
              background: C.ink,
              color: C.lime,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 22,
            }}
          >
            ✓
          </div>
          <span style={{ fontWeight: 700, fontSize: 20 }}>QA Platform Unictive</span>
        </div>
        <div
          style={{
            background: C.ink,
            color: C.lime,
            borderRadius: 999,
            padding: "6px 16px",
            fontWeight: 700,
            fontSize: 15,
            letterSpacing: "0.02em",
          }}
        >
          {step}
        </div>
      </div>

      <div
        style={{
          marginBottom: 28,
          opacity: head.opacity,
          transform: `translateY(${head.y}px)`,
        }}
      >
        <h1 style={{ margin: 0, fontSize: 44, fontWeight: 800, lineHeight: 1.12, letterSpacing: "-0.02em" }}>{title}</h1>
        <p style={{ margin: "10px 0 0", fontSize: 21, color: "#475569", fontWeight: 500 }}>{subtitle}</p>
      </div>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>{children}</div>
    </AbsoluteFill>
  );
}

function IntroScene() {
  const frame = useCurrentFrame();
  const c1 = useEnter(18);
  const c2 = useEnter(32);
  const c3 = useEnter(46);
  const pulse = Math.sin(frame / 14) * 4;

  const pillars = [
    { anim: c1, tag: "WEB", title: "Workspace QA", desc: "Dashboard, Checklist rilis, Test Case Excel, Board Bug, Forum & Laporan", accent: C.primarySoft },
    { anim: c2, tag: "EXT v1.7", title: "Ekstensi Chrome", desc: "Rekam 1 tab / seluruh layar, coret live, plus tangkap Network & Console", accent: C.lime },
    { anim: c3, tag: "PWA", title: "Mobile & Share", desc: "Impor video HP, link developer tanpa login & kirim ringkas ke WhatsApp", accent: C.sky },
  ];

  return (
    <FrameShell
      step="01 / 05"
      title="QA Platform Unictive"
      subtitle="Ekosistem pengujian web & mobile untuk mempercepat QA hingga perbaikan developer."
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 26 }}>
        {pillars.map((p, i) => (
          <div
            key={p.title}
            style={{
              background: "rgba(255,255,255,0.88)",
              borderRadius: 24,
              padding: 30,
              border: "2px solid #ffffff",
              boxShadow: "0 18px 40px -24px rgba(42,46,51,0.28)",
              opacity: p.anim.opacity,
              transform: `translateY(${p.anim.y + (i === 1 ? pulse : -pulse * 0.5)}px) scale(${p.anim.scale})`,
            }}
          >
            <div
              style={{
                display: "inline-block",
                background: p.accent,
                color: C.ink,
                fontWeight: 800,
                fontSize: 13,
                padding: "6px 14px",
                borderRadius: 999,
                marginBottom: 18,
              }}
            >
              {p.tag}
            </div>
            <div style={{ fontSize: 28, fontWeight: 800, marginBottom: 12 }}>{p.title}</div>
            <div style={{ fontSize: 18, color: "#475569", lineHeight: 1.5 }}>{p.desc}</div>
          </div>
        ))}
      </div>
    </FrameShell>
  );
}

function RolesScene() {
  const frame = useCurrentFrame();
  const barPct = interpolate(frame, [40, 260], [18, 92], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const roles = [
    { name: "QA Lead", bg: C.ink, fg: C.white, desc: "Kelola tim, buat proyek, pantau semua laporan & readiness." },
    { name: "QA Officer", bg: C.primary, fg: C.white, desc: "Supervisi Associate, review & setujui item checklist." },
    { name: "QA Associate", bg: C.lime, fg: C.ink, desc: "Isi checklist, test case, rekam bug & ajukan review." },
    { name: "Dev & Tamu", bg: C.sky, fg: C.ink, desc: "Akses instan via Share Link tanpa perlu akun login." },
  ];

  return (
    <FrameShell
      step="02 / 05"
      title="Peran Tim & Checklist Kesiapan Rilis"
      subtitle="Hak akses terpisah agar proses review rapi dan transparan."
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 20, marginBottom: 28 }}>
        {roles.map((r, i) => {
          const anim = useEnter(14 + i * 12);
          return (
            <div
              key={r.name}
              style={{
                background: r.bg,
                color: r.fg,
                borderRadius: 22,
                padding: 24,
                opacity: anim.opacity,
                transform: `translateY(${anim.y}px) scale(${anim.scale})`,
                boxShadow: "0 14px 28px -18px rgba(42,46,51,0.35)",
              }}
            >
              <div style={{ fontSize: 22, fontWeight: 800, marginBottom: 10 }}>{r.name}</div>
              <div style={{ fontSize: 16, lineHeight: 1.45, opacity: 0.92 }}>{r.desc}</div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          background: "rgba(255,255,255,0.92)",
          borderRadius: 22,
          padding: 28,
          border: "2px solid #ffffff",
          boxShadow: "0 16px 34px -22px rgba(42,46,51,0.28)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <span style={{ fontSize: 20, fontWeight: 700 }}>Alur Checklist: Not Started → In Progress → Review → Approved</span>
          <span style={{ fontSize: 28, fontWeight: 800, color: C.primary }}>{Math.round(barPct)}%</span>
        </div>
        <div style={{ height: 22, borderRadius: 999, background: "#e2e8f0", overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              width: `${barPct}%`,
              borderRadius: 999,
              background: `linear-gradient(90deg, ${C.primary}, ${C.emerald})`,
            }}
          />
        </div>
        <div style={{ marginTop: 14, display: "flex", gap: 18, fontSize: 16, color: "#475569", fontWeight: 600 }}>
          <span>• Self-approval dicegah otomatis</span>
          <span>• Alasan wajib untuk status N/A</span>
          <span>• Notifikasi langsung di aplikasi</span>
        </div>
      </div>
    </FrameShell>
  );
}

function BugsScene() {
  const frame = useCurrentFrame();
  const cols = ["OPEN", "IN PROGRESS", "READY TEST", "CLOSED"];
  const activeCol = Math.min(3, Math.floor(interpolate(frame, [45, 340], [0, 3.99], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));
  const cardX = interpolate(frame, [45, 330], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const easedStage = Math.round(cardX * 3);

  return (
    <FrameShell
      step="03 / 05"
      title="Test Case Excel & Board Bug Kanban"
      subtitle="Traceability penuh dari skenario FAIL langsung menjadi tiket bug siap ditindaklanjuti."
    >
      <div style={{ display: "flex", gap: 18, marginBottom: 22 }}>
        {["DETAIL", "SIT", "UAT", "Excel Import/Export", "Dokumen Versi", "Repo Automation"].map((chip, i) => {
          const anim = useEnter(6 + i * 7);
          return (
            <div
              key={chip}
              style={{
                background: i < 3 ? C.ink : C.white,
                color: i < 3 ? C.lime : C.ink,
                padding: "9px 16px",
                borderRadius: 999,
                fontSize: 15,
                fontWeight: 700,
                opacity: anim.opacity,
                transform: `translateY(${anim.y * 0.4}px)`,
                border: "1px solid #cbd5e1",
              }}
            >
              {chip}
            </div>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 20 }}>
        {cols.map((col, idx) => (
          <div
            key={col}
            style={{
              background: "rgba(255,255,255,0.78)",
              borderRadius: 20,
              padding: 18,
              minHeight: 270,
              border: idx === activeCol ? `2px solid ${C.primary}` : "2px solid #ffffff",
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 800, color: "#475569", marginBottom: 14, display: "flex", justifyContent: "space-between" }}>
              <span>{col}</span>
              <span>{idx === easedStage ? 1 : idx === 0 && easedStage > 0 ? 1 : 0}</span>
            </div>

            {idx === 0 && (
              <div style={{ background: C.white, borderRadius: 14, padding: 14, marginBottom: 12, boxShadow: "0 6px 18px -12px rgba(0,0,0,0.22)" }}>
                <span style={{ background: "#fef3c7", color: "#b45309", fontSize: 11, fontWeight: 800, padding: "3px 8px", borderRadius: 6 }}>MAJOR</span>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 8 }}>[Checkout] Diskon voucher tidak reset</div>
              </div>
            )}

            {idx === easedStage && (
              <div
                style={{
                  background: C.ink,
                  color: C.white,
                  borderRadius: 14,
                  padding: 16,
                  boxShadow: "0 14px 28px -12px rgba(42,46,51,0.45)",
                  transform: `scale(${1 + Math.sin(frame / 10) * 0.015})`,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ background: C.red, color: C.white, fontSize: 11, fontWeight: 800, padding: "3px 8px", borderRadius: 6 }}>CRITICAL</span>
                  <span style={{ color: C.lime, fontSize: 12, fontWeight: 700 }}>BUG-104</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 16, marginTop: 10 }}>[Location] API 500 saat simpan koordinat</div>
                <div style={{ fontSize: 12, color: "#cbd5e1", marginTop: 10 }}>Video + screenshot + log.json terlampir</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </FrameShell>
  );
}

function ExtensionScene() {
  const frame = useCurrentFrame();
  const rectDraw = interpolate(frame, [90, 180], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const arrowDraw = interpolate(frame, [160, 240], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const isResized = frame > 130;

  return (
    <FrameShell
      step="04 / 05"
      title="Ekstensi Chrome QA Capture v1.7.0"
      subtitle="Pemilih layar penuh lega (820×660), auto-shrink (400×220), dan toolbar coret mengambang."
    >
      <div style={{ display: "grid", gridTemplateColumns: "1.45fr 1fr", gap: 26, alignItems: "stretch" }}>
        {/* Mock tested browser tab with live annotations */}
        <div
          style={{
            position: "relative",
            background: C.white,
            borderRadius: 22,
            border: "2px solid #cbd5e1",
            overflow: "hidden",
            minHeight: 330,
            boxShadow: "0 20px 42px -24px rgba(42,46,51,0.3)",
          }}
        >
          <div style={{ background: "#f1f5f9", padding: "12px 18px", display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid #e2e8f0" }}>
            <span style={{ width: 12, height: 12, borderRadius: 99, background: "#f87171" }} />
            <span style={{ width: 12, height: 12, borderRadius: 99, background: "#fbbf24" }} />
            <span style={{ width: 12, height: 12, borderRadius: 99, background: "#34d399" }} />
            <span style={{ marginLeft: 12, fontSize: 13, color: "#64748b", fontFamily: "monospace" }}>https://app-target.contoh.id/location</span>
          </div>

          <div style={{ padding: 28, position: "relative" }}>
            <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 14 }}>Form Pengiriman Lokasi</div>
            <div style={{ height: 38, width: "68%", background: "#f1f5f9", borderRadius: 10, marginBottom: 12 }} />
            <div style={{ height: 38, width: "48%", background: "#fee2e2", borderRadius: 10, marginBottom: 18, border: "1px solid #fca5a5", display: "flex", alignItems: "center", paddingLeft: 14, color: "#b91c1c", fontWeight: 700, fontSize: 14 }}>
              Gagal memuat titik koordinat (500)
            </div>
            <div style={{ display: "inline-block", background: C.primary, color: C.white, padding: "10px 22px", borderRadius: 10, fontWeight: 700, fontSize: 15 }}>
              Simpan Perubahan
            </div>

            {/* Animated red box */}
            <div
              style={{
                position: "absolute",
                left: 20,
                top: 112,
                width: 340 * rectDraw,
                height: 54,
                border: `4px solid ${C.red}`,
                borderRadius: 12,
                opacity: rectDraw > 0.05 ? 1 : 0,
              }}
            />

            {/* Animated arrow */}
            <svg width="200" height="80" style={{ position: "absolute", left: 370, top: 82, overflow: "visible", opacity: arrowDraw > 0.05 ? 1 : 0 }}>
              <line x1={120} y1={10} x2={120 - 110 * arrowDraw} y2={10 + 48 * arrowDraw} stroke={C.red} strokeWidth={5} strokeLinecap="round" />
            </svg>
          </div>

          {/* Floating draggable QA toolbar */}
          <div
            style={{
              position: "absolute",
              right: 20,
              bottom: 20,
              background: C.ink,
              color: C.white,
              borderRadius: 16,
              padding: "10px 14px",
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 13,
              fontWeight: 700,
              boxShadow: "0 12px 28px rgba(0,0,0,0.35)",
            }}
          >
            <span style={{ color: "#94a3b8" }}>⋮⋮</span>
            <span style={{ background: C.red, padding: "3px 8px", borderRadius: 6, fontSize: 11 }}>REC</span>
            <span>Kotak</span>
            <span>Panah</span>
            <span>Coret</span>
            <span style={{ color: C.lime }}>Log</span>
            <span>Jeda</span>
            <span style={{ background: "#475569", padding: "4px 8px", borderRadius: 6 }}>Stop</span>
          </div>
        </div>

        {/* Right: Feature callouts */}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 16 }}>
          <div style={{ background: "rgba(255,255,255,0.92)", borderRadius: 20, padding: 22, border: "2px solid #ffffff" }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.primary, marginBottom: 6 }}>WINDOW PICKER</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{isResized ? "Auto-Shrink 400×220" : "Lega 820×660"}</div>
            <div style={{ fontSize: 16, color: "#475569", marginTop: 6 }}>
              {isResized
                ? "Setelah klik Share, jendela mengecil & fokus kembali ke tab yang diuji."
                : "Pilihan Entire Screen, Window, dan Chrome Tab tidak lagi terpotong."}
            </div>
          </div>

          <div style={{ background: C.lime, borderRadius: 20, padding: 22 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.ink, marginBottom: 6 }}>AUDIO & DURASI</div>
            <div style={{ fontSize: 21, fontWeight: 800 }}>Mic + Audio Tab • Max 5 menit</div>
            <div style={{ fontSize: 16, color: "#1f2937", marginTop: 6 }}>Bisa dijeda & dilanjutkan; suara dan coretan tetap tersimpan di video.</div>
          </div>

          <div style={{ background: C.ink, color: C.white, borderRadius: 20, padding: 22 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: C.lime, marginBottom: 6 }}>SMART INJECT</div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>Auto-Hook Tab Lama</div>
            <div style={{ fontSize: 15, color: "#cbd5e1", marginTop: 6 }}>Otomatis merekam log bahkan pada tab yang terbuka sebelum reload ekstensi.</div>
          </div>
        </div>
      </div>
    </FrameShell>
  );
}

function LogsScene() {
  const frame = useCurrentFrame();
  const rows = [
    { name: "session-check", method: "GET", status: 200, domain: "api.contoh.id", ms: 48, left: 4, w: 12 },
    { name: "location-log", method: "OPTIONS", status: 204, domain: "api.contoh.id", ms: 62, left: 20, w: 14 },
    { name: "location-log", method: "POST", status: 500, domain: "api.contoh.id", ms: 194, left: 36, w: 38, err: true },
    { name: "error-report", method: "POST", status: 200, domain: "api.contoh.id", ms: 76, left: 78, w: 18 },
  ];

  return (
    <FrameShell
      step="05 / 05"
      title="Log Network & Console + Share Link Developer"
      subtitle="Otomatis tampil di Detail Bug & Share Link tanpa login — siap kirim ringkas ke WhatsApp."
    >
      <div
        style={{
          background: C.white,
          borderRadius: 22,
          overflow: "hidden",
          border: "2px solid #cbd5e1",
          boxShadow: "0 20px 44px -24px rgba(42,46,51,0.3)",
          marginBottom: 22,
        }}
      >
        <div style={{ background: "#f8fafc", padding: "12px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ background: C.ink, color: C.white, padding: "6px 14px", borderRadius: 8, fontWeight: 700, fontSize: 14 }}>Network (4)</span>
          <span style={{ background: C.red, color: C.white, padding: "4px 10px", borderRadius: 6, fontWeight: 800, fontSize: 12 }}>1 err</span>
          <span style={{ background: "#e2e8f0", color: C.ink, padding: "6px 14px", borderRadius: 8, fontWeight: 700, fontSize: 14 }}>Console (2)</span>
          <span style={{ marginLeft: "auto", fontSize: 13, color: "#64748b", fontWeight: 600 }}>All • Fetch/XHR • WS • JS • CSS • Media</span>
        </div>

        <div style={{ padding: "8px 20px 18px" }}>
          {rows.map((r, i) => {
            const anim = useEnter(18 + i * 16);
            return (
              <div
                key={`${r.name}-${i}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1.4fr 0.7fr 0.6fr 1.2fr 0.6fr 1.3fr",
                  alignItems: "center",
                  padding: "14px 12px",
                  borderBottom: "1px solid #f1f5f9",
                  background: r.err ? "#fef2f2" : "transparent",
                  borderRadius: 10,
                  fontSize: 15,
                  opacity: anim.opacity,
                  transform: `translateY(${anim.y * 0.4}px)`,
                }}
              >
                <span style={{ fontWeight: 700 }}>{r.name}</span>
                <span style={{ fontFamily: "monospace", fontSize: 14 }}>{r.method}</span>
                <span style={{ fontFamily: "monospace", fontWeight: 800, color: r.err ? C.red : C.emerald }}>{r.status}</span>
                <span style={{ color: "#64748b", fontSize: 14 }}>{r.domain}</span>
                <span style={{ fontFamily: "monospace", fontSize: 14 }}>{r.ms} ms</span>
                <div style={{ height: 12, background: "#f1f5f9", borderRadius: 6, position: "relative", overflow: "hidden" }}>
                  <div
                    style={{
                      position: "absolute",
                      top: 2,
                      bottom: 2,
                      left: `${r.left}%`,
                      width: `${r.w * interpolate(frame, [20 + i * 16, 70 + i * 16], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}%`,
                      borderRadius: 4,
                      background: r.err ? C.red : "#64748b",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <div style={{ background: C.ink, color: C.white, borderRadius: 18, padding: "18px 24px", fontSize: 17 }}>
          <strong style={{ color: C.lime }}>Share Link 7 Hari:</strong> Developer cukup klik <span style={{ fontFamily: "monospace" }}>/share/bug#token</span> — tanpa akun & aman dari log server.
        </div>
        <div style={{ background: C.lime, color: C.ink, borderRadius: 18, padding: "18px 24px", fontSize: 17 }}>
          <strong>Tanpa Token WA Server:</strong> Kirim langsung lewat <strong>wa.me</strong> / Web Share API di HP — bebas konfigurasi pihak ketiga.
        </div>
      </div>
    </FrameShell>
  );
}

function CaptionBar() {
  const frame = useCurrentFrame();
  const chapter = CHAPTERS.find((c) => frame >= c.start && frame < c.start + c.duration) ?? CHAPTERS[CHAPTERS.length - 1];
  const totalPct = Math.min(100, (frame / TOTAL_FRAMES) * 100);

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(42,46,51,0.94)",
        color: C.white,
        padding: "16px 64px 20px",
        fontFamily: FONT,
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 500, lineHeight: 1.38, textAlign: "center" }}>{chapter.narration}</div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 5, background: "rgba(255,255,255,0.18)" }}>
        <div style={{ height: "100%", width: `${totalPct}%`, background: C.lime }} />
      </div>
    </div>
  );
}

export function QaExplainerVideo({ muted = false }: { muted?: boolean }) {
  const scenes = [IntroScene, RolesScene, BugsScene, ExtensionScene, LogsScene];
  return (
    <AbsoluteFill>
      {CHAPTERS.map((ch, idx) => {
        const Scene = scenes[idx];
        return (
          <Sequence key={ch.id} from={ch.start} durationInFrames={ch.duration}>
            <Scene />
            {!muted && <Audio src={ch.audio} />}
          </Sequence>
        );
      })}
      <CaptionBar />
    </AbsoluteFill>
  );
}
