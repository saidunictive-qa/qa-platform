import { useRef, useState } from "react";
import { Bug, Check, Eye, EyeOff, FlaskConical, ListChecks, Lock, Mail, Share2 } from "lucide-react";
import { api, roleLabel } from "../api.ts";
import { demoAccounts, demoPassword } from "../demoAccounts.ts";
import { Avatar, Field, Form } from "../ui.tsx";

const features = [
  { icon: ListChecks, title: "Kesiapan proyek", text: "Checklist rilis dan persentase tiap proyek" },
  { icon: FlaskConical, title: "Test case", text: "Detail, SIT, UAT, dan import Excel" },
  { icon: Bug, title: "Bug report", text: "Format seragam dengan bukti" },
  { icon: Share2, title: "Share link", text: "Untuk developer dan PM, tanpa akun" },
];

const Logo = () => (
  <span className="flex items-center gap-3 text-xl font-bold">
    <span className="flex size-11 items-center justify-center rounded-full bg-lime text-ink">
      <Check size={24} strokeWidth={3} />
    </span>
    QA Unictive
  </span>
);

export default function Login({ setup, done }: { setup: boolean; done: () => void }) {
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);

  const submit = async (form: FormData) => {
    await api(setup ? "/auth/setup" : "/auth/login", "POST", Object.fromEntries(form));
    done();
  };

  const fill = (address: string) => {
    email.current!.value = address;
    password.current!.value = demoPassword;
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card grid w-full max-w-5xl overflow-hidden p-2! lg:grid-cols-[1.05fr_1fr]">
        <aside className="hidden flex-col justify-between gap-10 rounded-xl bg-ink p-10 text-white lg:flex">
          <Logo />
          <div>
            <h2 className="mb-8 text-4xl leading-tight font-semibold">
              Semua pekerjaan QA <span className="text-lime">di satu tempat</span>
            </h2>
            <ul className="grid gap-5">
              {features.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex items-center gap-4">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-lime">
                    <Icon size={20} />
                  </span>
                  <div className="leading-tight">
                    <p className="font-semibold">{title}</p>
                    <p className="text-sm text-white/65">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm text-white/50">Platform internal tim QA</p>
        </aside>

        <main className="p-6 sm:p-10">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">{setup ? "Buat akun Lead QA" : "Selamat datang"}</h1>
          <p className="mb-6 text-slate-500">{setup ? "Akun pertama untuk mengelola tim" : "Masuk dengan email dan password kamu"}</p>

          <Form submit={submit} label={setup ? "Buat akun" : "Masuk"} wide>
            {setup && (
              <Field label="Nama">
                <input name="name" className="input py-3!" required />
              </Field>
            )}
            <Field label="Email">
              <span className="relative">
                <Mail size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                <input ref={email} name="email" type="email" className="input py-3! pl-10!" required autoComplete="username" />
              </span>
            </Field>
            <div className="grid gap-1">
              <label htmlFor="password" className="text-xs font-semibold text-slate-500">
                Password
              </label>
              <span className="relative">
                <Lock size={18} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                <input
                  ref={password}
                  id="password"
                  name="password"
                  type={visible ? "text" : "password"}
                  className="input py-3! pr-11! pl-10!"
                  required
                  minLength={setup ? 8 : undefined}
                  autoComplete={setup ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </div>
          </Form>

          {import.meta.env.DEV && !setup && (
            <section className="mt-8 border-t border-slate-200/70 pt-5">
              <h2 className="font-semibold">Akun demo</h2>
              <p className="mb-3 text-xs text-slate-500">Klik untuk mengisi form. Hanya tampil di mode development.</p>
              <div className="grid gap-2">
                {demoAccounts.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => fill(account.email)}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-2.5 text-left transition hover:border-ink"
                  >
                    <Avatar name={account.name} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block font-semibold">{roleLabel[account.role]}</span>
                      <span className="block truncate text-sm text-slate-600">{account.email}</span>
                      <span className="block text-xs text-slate-400">{account.access}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
