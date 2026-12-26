import { useState } from "react";
import { api, type Role, roleLabel, type TeamMember, type User, useLoad } from "../api.ts";
import TeamCard from "../TeamCard.tsx";
import { Avatar, ErrorText, Field, Form, Tag, Title } from "../ui.tsx";

const roles = Object.entries(roleLabel).map(([value, label]) => (
  <option key={value} value={value}>
    {label}
  </option>
));

export default function Team({ me }: { me: string }) {
  const { data, error, reload } = useLoad<User[]>("/users");
  const [saveError, setSaveError] = useState("");
  const { data: people, reload: reloadPeople } = useLoad<TeamMember[]>("/team");
  const officers = data?.filter((u) => u.role === "OFFICER" && u.active) ?? [];

  const update = async (id: string, changes: { role?: Role; active?: boolean; officerId?: string | null }) => {
    try {
      await api(`/users/${id}`, "PATCH", changes);
      setSaveError("");
    } catch (e) {
      setSaveError((e as Error).message);
    }
    await Promise.all([reload(), reloadPeople()]);
  };

  const create = async (form: FormData) => {
    await api("/users", "POST", Object.fromEntries(form));
    await Promise.all([reload(), reloadPeople()]);
  };

  return (
    <>
      <Title>Tim</Title>
      <ErrorText>{saveError || error}</ErrorText>
      <div className="card mb-4 overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Email</th>
              <th>Role</th>
              <th>Officer</th>
              <th>Jumlah proyek</th>
              <th>Akun</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((u) => (
              <tr key={u.id}>
                <td>
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <Avatar id={u.id} name={u.name} small />
                    {u.name}
                    {u.locked && <Tag>Demo, dikunci</Tag>}
                  </span>
                </td>
                <td>{u.email}</td>
                <td>
                  <select
                    aria-label={`Role ${u.name}`}
                    className="input"
                    disabled={u.id === me || u.locked}
                    value={u.role}
                    onChange={(e) => update(u.id, { role: e.target.value as Role })}
                  >
                    {roles}
                  </select>
                </td>
                <td>
                  {u.role === "ASSOCIATE" ? (
                    <select
                      aria-label={`Officer ${u.name}`}
                      className="input min-w-36"
                      value={u.officerId ?? ""}
                      onChange={(e) => update(u.id, { officerId: e.target.value || null })}
                    >
                      <option value="">Belum ada</option>
                      {officers.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    "-"
                  )}
                </td>
                <td>{u.projectCount}</td>
                <td>
                  <button className="btn-ghost" disabled={u.id === me || u.locked} onClick={() => update(u.id, { active: !u.active })}>
                    {u.active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {[...officers, { id: "", name: "" }].map((officer) => {
        const group = people?.filter((p) => p.role === "ASSOCIATE" && (p.officerId ?? "") === officer.id) ?? [];
        if (!officer.id && !group.length) return null;
        return (
          <section key={officer.id} className="mb-5">
            <h2 className="mb-3 text-xl font-semibold">{officer.id ? `Tim ${officer.name}` : "Belum punya Officer"}</h2>
            {!group.length && <p className="card">Belum ada Associate.</p>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {group.map((person) => (
                <TeamCard key={person.id} person={person} />
              ))}
            </div>
          </section>
        );
      })}
      <div className="card">
        <h2 className="mb-3 font-semibold">Tambah anggota</h2>
        <Form submit={create} label="Tambah">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama">
              <input name="name" className="input" required />
            </Field>
            <Field label="Email">
              <input name="email" type="email" className="input" required />
            </Field>
            <Field label="Password awal (min. 8 karakter)">
              <input name="password" type="password" className="input" required minLength={8} autoComplete="new-password" />
            </Field>
            <Field label="Role">
              <select name="role" className="input" defaultValue="ASSOCIATE">
                {roles}
              </select>
            </Field>
          </div>
        </Form>
      </div>
    </>
  );
}
