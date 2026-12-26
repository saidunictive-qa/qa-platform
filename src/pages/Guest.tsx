import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type CaseType, type TestCase, typeLabel, useSaver } from "../api.ts";
import CaseTable, { CaseStats } from "../CaseTable.tsx";
import { ErrorText, Field, Form } from "../ui.tsx";

interface Shared {
  project: string;
  type: CaseType;
  canEdit: boolean;
  cases: TestCase[];
}

const token = location.hash.slice(1);

export default function Guest() {
  const [data, setData] = useState<Shared>();
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState("");
  const [name, setName] = useState(sessionStorage.getItem("guestName") ?? "");

  const headers = useCallback(
    (): Record<string, string> => ({
      "x-share-token": token,
      ...(password ? { "x-share-password": encodeURIComponent(password) } : {}),
    }),
    [password],
  );

  const reload = useCallback(async () => {
    try {
      setData(await api<Shared>("/share", "GET", undefined, headers()));
      setLocked(false);
      setError("");
    } catch (e) {
      const status = (e as ApiError).status;
      setLocked(status === 401 || status === 429);
      if (status === 404) setData(undefined);
      setError(password || status !== 401 ? (e as Error).message : "");
    }
  }, [headers, password]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const { save, error: saveError } = useSaver<TestCase>(
    (id, body) => api(`/share/cases/${id}`, "PATCH", { ...body, guestName: name.trim() }, headers()),
    reload,
  );

  if (!data)
    return (
      <div className="mx-auto mt-24 max-w-sm p-4">
        <ErrorText>{error}</ErrorText>
        {locked && (
          <div className="card">
            <Form submit={async (form) => setPassword(String(form.get("password")))} label="Buka">
              <Field label="Password link">
                <input name="password" type="password" className="input" required />
              </Field>
            </Form>
          </div>
        )}
      </div>
    );

  const editable = data.canEdit && name.trim().length > 0;

  return (
    <div className="mx-auto max-w-7xl p-4">
      <h1 className="text-2xl font-bold">
        {data.project} · {typeLabel[data.type]}
      </h1>
      <CaseStats cases={data.cases} />

      {data.canEdit && (
        <div className="card mb-3 max-w-sm">
          <Field label="Namamu (dicatat di riwayat, isi dulu untuk mengubah)">
            <input
              className="input"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                sessionStorage.setItem("guestName", e.target.value);
              }}
            />
          </Field>
        </div>
      )}

      <ErrorText>{saveError || error}</ErrorText>
      <CaseTable cases={data.cases} mode={editable ? "result" : "view"} save={save} />
    </div>
  );
}
