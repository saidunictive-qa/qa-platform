import { useState } from "react";
import { ArrowLeft, ChevronRight, MessageCircle, Plus } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, type Project, type Thread, type User, useLoad } from "../api.ts";
import { Avatar, ErrorText, Field, Form, Tag, Title } from "../ui.tsx";

const when = (value: string) => new Date(value).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

export default function Forum() {
  const { data, error } = useLoad<Thread[]>("/forum");
  const { data: projects } = useLoad<Project[]>("/projects");
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState("");
  const navigate = useNavigate();
  const threads = data?.filter((t) => !filter || (filter === "general" ? !t.projectId : t.projectId === filter));

  const create = async (form: FormData) => {
    const { projectId, ...rest } = Object.fromEntries(form);
    const { id } = await api<{ id: string }>("/forum", "POST", { ...rest, projectId: projectId || undefined });
    navigate(`/forum/${id}`);
  };

  const projectOptions = projects?.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));

  return (
    <>
      <Title
        action={
          <button className="btn" onClick={() => setCreating(!creating)}>
            {!creating && <Plus size={16} />}
            {creating ? "Batal" : "Diskusi baru"}
          </button>
        }
      >
        Forum Diskusi
      </Title>
      <ErrorText>{error}</ErrorText>

      {creating && (
        <div className="card mb-4">
          <Form submit={create} label="Kirim">
            <Field label="Judul">
              <input name="title" className="input" required maxLength={200} />
            </Field>
            <Field label="Proyek">
              <select name="projectId" className="input">
                <option value="">Umum (semua orang)</option>
                {projectOptions}
              </select>
            </Field>
            <Field label="Isi">
              <textarea name="body" className="input min-h-28" required maxLength={5000} />
            </Field>
          </Form>
        </div>
      )}

      <select aria-label="Saring diskusi" className="input mb-3 max-w-xs" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="">Semua diskusi</option>
        <option value="general">Umum</option>
        {projectOptions}
      </select>

      {threads?.length === 0 && <p className="card">Belum ada diskusi.</p>}
      <div className="grid gap-3">
        {threads?.map((t) => (
          <Link key={t.id} to={`/forum/${t.id}`} className="card group flex items-center gap-4 p-4! transition hover:-translate-y-0.5">
            <Avatar id={t.author.id} name={t.author.name} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-bold break-words">{t.title}</span>
                <Tag tone={t.project ? "sky" : "lime"}>{t.project?.name ?? "Umum"}</Tag>
              </span>
              <span className="line-clamp-1 text-slate-600">{t.body}</span>
              <span className="text-xs text-slate-400">
                {t.author.name} · aktif {when(t.updatedAt)}
              </span>
            </span>
            <span className="flex items-center gap-1 font-semibold text-slate-500">
              <MessageCircle size={16} />
              {t._count?.replies}
            </span>
            <ChevronRight size={20} className="text-slate-400 transition group-hover:translate-x-1" />
          </Link>
        ))}
      </div>
    </>
  );
}

export function ForumThread({ user }: { user: User }) {
  const { id } = useParams();
  const { data: thread, error, reload } = useLoad<Thread>(`/forum/${id}`);
  const [removeError, setRemoveError] = useState("");
  const navigate = useNavigate();

  if (!thread) return <ErrorText>{error}</ErrorText>;

  const reply = async (form: FormData) => {
    await api(`/forum/${thread.id}/replies`, "POST", { body: form.get("body") });
    await reload();
  };

  const remove = async () => {
    if (!confirm(`Hapus diskusi "${thread.title}" beserta semua balasannya?`)) return;
    try {
      await api(`/forum/${thread.id}`, "DELETE");
      navigate("/forum");
    } catch (e) {
      setRemoveError((e as Error).message);
    }
  };

  const posts = [{ id: thread.id, body: thread.body, createdAt: thread.createdAt, author: thread.author }, ...(thread.replies ?? [])];

  return (
    <>
      <Link to="/forum" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500">
        <ArrowLeft size={15} />
        Semua diskusi
      </Link>
      <Title
        action={
          (thread.author.id === user.id || user.role === "LEAD") && (
            <button className="btn-ghost text-red-600" onClick={remove}>
              Hapus
            </button>
          )
        }
      >
        {thread.title}
      </Title>
      <ErrorText>{removeError || error}</ErrorText>
      {thread.project && (
        <Link to={`/projects/${thread.project.id}`} className="mb-3 inline-block">
          <Tag tone="sky">{thread.project.name}</Tag>
        </Link>
      )}

      <div className="grid gap-3">
        {posts.map((post) => (
          <article key={post.id} className={`card flex gap-3 p-4! ${post.author.id === user.id ? "bg-primary-soft!" : ""}`}>
            <Avatar id={post.author.id} name={post.author.name} />
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                {post.author.name} <span className="text-xs font-normal text-slate-400">{when(post.createdAt)}</span>
              </p>
              <p className="break-words whitespace-pre-wrap">{post.body}</p>
            </div>
          </article>
        ))}
      </div>

      <div className="card mt-4">
        <Form submit={reply} label="Balas">
          <Field label="Balasan">
            <textarea name="body" className="input min-h-24" required maxLength={5000} />
          </Field>
        </Form>
      </div>
    </>
  );
}
