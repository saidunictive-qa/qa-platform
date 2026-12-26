import { useState } from "react";
import { Camera, Check, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { api, type Profile, type Role, roleLabel, type User, useLoad } from "../api.ts";
import { Avatar, ErrorText, Field, Form, releaseTone, Tag, Title } from "../ui.tsx";

// crop to a centered square so uploads stay small
async function squareJpeg(file: File) {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("File bukan gambar yang bisa dibaca");
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
  return new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob!), "image/jpeg", 0.85));
}

const access: Record<Role, string[]> = {
  LEAD: ["Membuat proyek dan menugaskan QA", "Mengatur anggota tim dan Officer", "Melihat semua proyek dan laporan"],
  OFFICER: ["Membuka proyek sendiri dan proyek timnya", "Menyetujui item checklist", "Memantau tugas Associate di timnya"],
  ASSOCIATE: ["Membuka proyek yang di-assign", "Mengisi checklist, test case, dan bug", "Mengajukan item untuk direview"],
};

export default function ProfilePage({ user, refresh }: { user: User; refresh: () => unknown }) {
  const { data, error } = useLoad<Profile>("/profile");
  const [saved, setSaved] = useState("");
  const [photoError, setPhotoError] = useState("");

  const changePhoto = async (file?: File) => {
    try {
      await api("/profile/photo", file ? "POST" : "DELETE", file && (await squareJpeg(file)));
      setPhotoError("");
      setSaved(file ? "Foto tersimpan" : "Foto dihapus");
    } catch (e) {
      setPhotoError((e as Error).message);
    }
    await refresh();
  };

  const saveName = async (form: FormData) => {
    await api("/profile", "PATCH", { name: form.get("name"), phone: form.get("phone") });
    await refresh();
    setSaved("Data diri tersimpan");
  };

  const testWhatsapp = () =>
    api("/profile/whatsapp-test", "POST").then(
      () => setSaved("Pesan tes dikirim, cek WhatsApp"),
      (e: Error) => setSaved(e.message),
    );

  const savePassword = async (form: FormData) => {
    const newPassword = form.get("newPassword");
    if (newPassword !== form.get("confirm")) throw new Error("Konfirmasi password tidak sama");
    await api("/profile", "PATCH", { currentPassword: form.get("currentPassword"), newPassword });
    setSaved("Password diganti, perangkat lain sudah dikeluarkan");
  };

  return (
    <>
      <Title>Profil</Title>
      <ErrorText>{photoError || error}</ErrorText>
      {user.locked && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-sky px-3 py-2 font-semibold">
          <Lock size={16} />
          Akun demo dikunci. Foto, nama, dan password tidak bisa diubah.
        </p>
      )}
      {saved && (
        <p role="status" className="mb-3 rounded-xl bg-lime px-3 py-2 font-semibold">
          {saved}
        </p>
      )}

      <div className="card mb-4 flex flex-wrap items-center gap-5">
        <Avatar id={user.id} name={user.name} />
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-bold">{user.name}</p>
          <p className="break-all text-slate-500">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!user.locked && (
            <label className="btn-ghost">
              <Camera size={16} />
              {user.photo ? "Ganti foto" : "Tambah foto"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void changePhoto(file);
                }}
              />
            </label>
          )}
          {!user.locked && user.photo && (
            <button className="btn-ghost text-red-600" onClick={() => changePhoto()}>
              Hapus foto
            </button>
          )}
          <Tag tone="dark">{roleLabel[user.role]}</Tag>
          {user.role === "ASSOCIATE" && <Tag tone="sky">Officer: {data?.officer ?? "belum ada"}</Tag>}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {data?.stats.map((s) => (
          <div key={s.label} className="card">
            <p className="text-slate-600">{s.label}</p>
            <p className="text-4xl font-medium tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 text-xl font-semibold">Hak akses</h2>
          <ul className="grid gap-2">
            {access[user.role].map((text) => (
              <li key={text} className="flex items-center gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-lime">
                  <Check size={14} strokeWidth={3} />
                </span>
                {text}
              </li>
            ))}
          </ul>

          {!!data?.team.length && (
            <>
              <h2 className="mt-5 mb-3 text-xl font-semibold">Anggota tim</h2>
              <div className="flex flex-wrap gap-3">
                {data.team.map((m) => (
                  <Link key={m.id} to="/team" className="flex items-center gap-2">
                    <Avatar name={m.name} small />
                    {m.name}
                  </Link>
                ))}
              </div>
            </>
          )}

          {!!data?.projects.length && (
            <>
              <h2 className="mt-5 mb-3 text-xl font-semibold">Proyek saya</h2>
              <ul className="grid gap-2">
                {data.projects.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <Link className="font-semibold text-primary" to={`/projects/${p.id}`}>
                      {p.name}
                    </Link>
                    <Tag tone={releaseTone[p.status]}>{p.readiness}%</Tag>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <fieldset disabled={user.locked} className="grid gap-4">
          <div className="card">
            <h2 className="mb-3 text-xl font-semibold">Data diri</h2>
            <Form submit={saveName} label="Simpan">
              <Field label="Nama">
                <input key={user.name} name="name" className="input" defaultValue={user.name} required maxLength={100} />
              </Field>
              <Field label="Nomor WhatsApp untuk notifikasi (kosongkan kalau tidak mau)">
                <input key={user.phone} name="phone" type="tel" className="input" defaultValue={user.phone} placeholder="08..." />
              </Field>
            </Form>
            {user.phone && (
              <button type="button" className="btn-ghost mt-2" onClick={testWhatsapp}>
                Kirim tes WhatsApp
              </button>
            )}
          </div>
          <div className="card">
            <h2 className="mb-3 text-xl font-semibold">Ganti password</h2>
            <Form submit={savePassword} label="Ganti password">
              <Field label="Password lama">
                <input name="currentPassword" type="password" className="input" required autoComplete="current-password" />
              </Field>
              <Field label="Password baru (min. 8 karakter)">
                <input name="newPassword" type="password" className="input" required minLength={8} autoComplete="new-password" />
              </Field>
              <Field label="Ulangi password baru">
                <input name="confirm" type="password" className="input" required minLength={8} autoComplete="new-password" />
              </Field>
            </Form>
          </div>
        </fieldset>
      </div>
    </>
  );
}
