import { useEffect, useState } from "react";
import { BarChart3, Bell, Camera, Check, ClipboardCheck, FolderKanban, LayoutGrid, LogOut, Plus, Search, UserRound, Users } from "lucide-react";
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { api, type Project, roleLabel, type User, useLoad } from "./api.ts";
import Capture from "./pages/Capture.tsx";
import Dashboard from "./pages/Dashboard.tsx";
import Forum, { ForumThread } from "./pages/Forum.tsx";
import Login from "./pages/Login.tsx";
import MyTeam from "./pages/MyTeam.tsx";
import Profile from "./pages/Profile.tsx";
import Notifications, { useUnread } from "./pages/Notifications.tsx";
import ProjectDetail from "./pages/ProjectDetail.tsx";
import ProjectReport from "./pages/ProjectReport.tsx";
import Projects from "./pages/Projects.tsx";
import Reports from "./pages/Reports.tsx";
import Tasks from "./pages/Tasks.tsx";
import Team from "./pages/Team.tsx";
import VideoGuide from "./pages/VideoGuide.tsx";
import HelpFab from "./HelpFab.tsx";
import { OfflineIndicator, PWAInstallButton } from "./PWA.tsx";
import { Avatar, ErrorText, Photos } from "./ui.tsx";

export default function App() {
  const { data, error, reload } = useLoad<{ user: User | null; needsSetup: boolean }>("/auth/me");
  if (!data) return <ErrorText>{error}</ErrorText>;
  const { user, needsSetup } = data;
  if (!user) return <Login setup={needsSetup} done={reload} />;
  return <Shell user={user} refresh={reload} />;
}

function ProjectSearch({ projects }: { projects: Project[] }) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const term = query.trim().toLowerCase();
  const found = term ? projects.filter((p) => `${p.name} ${p.code}`.toLowerCase().includes(term)).slice(0, 6) : [];
  const go = (id: string) => {
    setQuery("");
    navigate(`/projects/${id}`);
  };
  return (
    <form
      role="search"
      className="relative flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (found[0]) go(found[0].id);
      }}
    >
      <Search size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
      <input
        aria-label="Cari proyek"
        placeholder="Cari proyek"
        className="input border-transparent! bg-transparent! pl-10!"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {term && (
        <div className="card absolute inset-x-0 top-full z-20 mt-2 bg-white! p-2!">
          {found.map((p) => (
            <button key={p.id} type="button" onClick={() => go(p.id)} className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-slate-100">
              {p.name} <span className="text-xs text-slate-400">{p.code}</span>
            </button>
          ))}
          {!found.length && <p className="px-3 py-2 text-slate-500">Tidak ditemukan</p>}
        </div>
      )}
    </form>
  );
}

// critical bugs first, then lowest readiness
const mostUrgent = (projects: Project[]) =>
  projects
    .filter((p) => p.critical > 0 || p.major > 0 || p.readiness < 100)
    .sort((a, b) => b.critical - a.critical || b.major - a.major || a.readiness - b.readiness)[0];

function Shell({ user, refresh }: { user: User; refresh: () => unknown }) {
  const lead = user.role === "LEAD";
  const { pathname } = useLocation();
  const { data: projects = [], reload } = useLoad<Project[]>("/projects");
  const unread = useUnread();
  const { data: photos = [], reload: reloadPhotos } = useLoad<{ id: string; name: string; photo: string; byName: boolean }[]>("/people");
  useEffect(() => {
    void reloadPhotos();
  }, [pathname, user.photo, reloadPhotos]);
  useEffect(() => {
    void reload();
  }, [pathname, reload]);

  const logout = async () => {
    await api("/auth/logout", "POST");
    location.assign("/");
  };

  const groups = [
    {
      title: "Menu",
      items: [
        { to: "/", label: "Dashboard", icon: LayoutGrid },
        { to: "/projects", label: "Proyek", icon: FolderKanban },
        { to: "/tasks", label: "Tugas Saya", icon: ClipboardCheck },
        { to: "/capture", label: "Capture Bug", icon: Camera },
        { to: "/profile", label: "Profil", icon: UserRound },
      ],
    },
    ...(lead
      ? [
          {
            title: "Kelola",
            items: [
              { to: "/reports", label: "Laporan", icon: BarChart3 },
              { to: "/team", label: "Tim", icon: Users },
            ],
          },
        ]
      : []),
    ...(user.role === "OFFICER" ? [{ title: "Kelola", items: [{ to: "/team", label: "Tim Saya", icon: Users }] }] : []),
  ];

  const members = new Map<string, { name: string; count: number }>();
  for (const project of projects)
    for (const m of project.members) members.set(m.id, { name: m.name, count: (members.get(m.id)?.count ?? 0) + 1 });
  const urgent = mostUrgent(projects);

  return (
    <Photos.Provider value={photos}>
      <div className="mx-auto flex max-w-[1500px] flex-col gap-4 p-4 md:flex-row md:items-start">
        <div className="flex shrink-0 flex-col gap-3 md:sticky md:top-4 md:max-h-[calc(100dvh-2rem)] md:w-60 md:overflow-y-auto print:hidden">
          <aside className="card p-3! md:p-4!">
            <Link to="/" className="mb-3 flex items-center gap-3 text-xl font-bold md:mb-5">
              <span className="flex size-10 items-center justify-center rounded-full bg-ink text-lime">
                <Check size={22} strokeWidth={3} />
              </span>
              QA Unictive
            </Link>
            <div className="mb-3 flex flex-wrap gap-1 md:mb-0 md:block">
              {groups.map((group) => (
                <nav key={group.title} aria-label={group.title} className="flex flex-wrap gap-1 md:mb-4 md:block">
                  <p className="mb-1 hidden px-3 text-xs font-semibold text-slate-400 md:block">{group.title}</p>
                  {group.items.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === "/"}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2 whitespace-nowrap transition ${isActive ? "bg-white font-bold shadow-sm" : "hover:bg-white/70"}`
                      }
                    >
                      <Icon size={19} />
                      {label}
                    </NavLink>
                  ))}
                </nav>
              ))}
            </div>

            {members.size > 0 && (
              <div className="mb-4 hidden lg:block">
                <p className="mb-2 px-1 text-xs font-semibold text-slate-400">Anggota</p>
                {[...members].slice(0, 3).map(([id, m]) => (
                  <div key={id} className="flex items-center gap-3 px-1 py-1">
                    <Avatar id={id} name={m.name} small />
                    <div className="leading-tight">
                      <p className="font-medium">{m.name}</p>
                      <p className="text-xs text-slate-400">{m.count} proyek</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-3 border-t border-slate-200/70 pt-3">
              <Link to="/profile" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl hover:bg-white">
                <Avatar id={user.id} name={user.name} />
                <span className="min-w-0 leading-tight">
                  <span className="block truncate font-semibold">{user.name}</span>
                  <span className="block text-xs text-slate-500">{roleLabel[user.role]}</span>
                </span>
              </Link>
              <button className="cursor-pointer rounded-lg p-2 hover:bg-white" aria-label="Keluar" title="Keluar" onClick={logout}>
                <LogOut size={18} />
              </button>
            </div>
          </aside>

          {urgent && (
            <div className="hidden rounded-2xl bg-ink p-5 text-white lg:block">
              <p className="mb-1 text-lg font-semibold">Perlu perhatian</p>
              <p className="mb-4 text-sm text-white/75">
                {urgent.name}: {urgent.critical ? `${urgent.critical} bug Critical, ` : ""}
                {urgent.major ? `${urgent.major} bug Major, ` : ""}kesiapan {urgent.readiness}%.
              </p>
              <Link to={`/projects/${urgent.id}`} className="block rounded-xl bg-white py-2.5 text-center font-semibold text-ink">
                Buka proyek
              </Link>
            </div>
          )}
        </div>

        <main className="min-w-0 flex-1">
          <div className="mb-4 flex gap-3 print:hidden">
            <div className="card flex flex-1 items-center gap-2 p-1.5!">
              <ProjectSearch projects={projects} />
              <Link to="/notifications" className="relative rounded-xl p-2.5 hover:bg-white" aria-label={`Notifikasi, ${unread} belum dibaca`}>
                <Bell size={20} />
                {unread > 0 && (
                  <span className="absolute top-0 right-0 rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">{unread}</span>
                )}
              </Link>
            </div>
            <PWAInstallButton compact />
            {lead && (
              <Link to="/projects?new=1" className="btn">
                <Plus size={18} />
                <span className="hidden sm:inline">Proyek baru</span>
              </Link>
            )}
          </div>
          <OfflineIndicator />

          <Routes>
            <Route path="/" element={<Dashboard user={user} />} />
            <Route path="/projects" element={<Projects lead={lead} />} />
            <Route path="/projects/:id" element={<ProjectDetail user={user} />} />
            <Route path="/projects/:id/report" element={<ProjectReport />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/capture" element={<Capture key={user.id} user={user} />} />
            <Route path="/forum" element={<Forum />} />
            <Route path="/forum/:id" element={<ForumThread user={user} />} />
            <Route path="/guide" element={<VideoGuide lead={lead} />} />
            <Route path="/profile" element={<Profile user={user} refresh={refresh} />} />
            <Route path="/notifications" element={<Notifications />} />
            {lead && <Route path="/reports" element={<Reports />} />}
            {lead && <Route path="/team" element={<Team me={user.id} />} />}
            {user.role === "OFFICER" && <Route path="/team" element={<MyTeam />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <HelpFab lead={lead} />
    </Photos.Provider>
  );
}
