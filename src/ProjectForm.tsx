import { api, type Project, roleLabel, type User, useLoad } from "./api.ts";
import { Field, Form } from "./ui.tsx";

export default function ProjectForm({ project, done }: { project?: Project; done: () => void }) {
  const { data: users } = useLoad<User[]>("/users");
  if (!users) return null;
  const active = users.filter((u) => u.active);
  const primary = project?.members.find((m) => m.isPrimary)?.id;

  const submit = async (form: FormData) => {
    await api(project ? `/projects/${project.id}` : "/projects", project ? "PUT" : "POST", {
      name: form.get("name"),
      code: form.get("code"),
      targetDate: form.get("targetDate") || null,
      picId: form.get("picId"),
      supportIds: form.getAll("supportIds"),
    });
    done();
  };

  return (
    <Form submit={submit} label="Simpan">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nama proyek">
          <input name="name" className="input" required defaultValue={project?.name} />
        </Field>
        <Field label="Kode (misal FAM)">
          <input name="code" className="input" required defaultValue={project?.code} />
        </Field>
        <Field label="Target rilis">
          <input name="targetDate" type="date" className="input" defaultValue={project?.targetDate ?? ""} />
        </Field>
        <Field label="PIC utama">
          <select name="picId" className="input" required defaultValue={primary ?? ""}>
            <option value="" disabled>
              Pilih QA
            </option>
            {active.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({roleLabel[u.role]})
              </option>
            ))}
          </select>
        </Field>
      </div>
      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1 text-xs font-medium text-slate-500">QA pendukung</legend>
        {active.map((u) => (
          <label key={u.id} className="flex items-center gap-1">
            <input
              type="checkbox"
              name="supportIds"
              value={u.id}
              defaultChecked={project?.members.some((m) => m.id === u.id && !m.isPrimary)}
            />
            {u.name}
          </label>
        ))}
      </fieldset>
    </Form>
  );
}
