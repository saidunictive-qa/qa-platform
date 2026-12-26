// captures wait here until they are saved as a bug; blobs are too big for localStorage
import type { Shape } from "./marks.tsx";
import type { Logs } from "./logs.tsx";

export interface Draft {
  id: string;
  owner: string;
  savedAt: number;
  image?: string;
  imageMarks: Shape[];
  video?: Blob;
  videoMarks: Shape[];
  logs?: Logs;
  environment: string;
  fields: { projectId: string; severity: string; title: string; steps: string; expected: string; actual: string };
  bug?: { id: string; code: string; projectId: string };
  uploaded: string[];
}

function store<T>(mode: IDBTransactionMode, run: (drafts: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((done, fail) => {
    const open = indexedDB.open("qa-drafts", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("drafts", { keyPath: "id" });
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction("drafts", mode);
      const request = run(transaction.objectStore("drafts"));
      transaction.oncomplete = () => {
        open.result.close();
        done(request.result);
      };
      transaction.onerror = () => fail(transaction.error);
    };
  });
}

export const listDrafts = async (owner: string) =>
  (await store<Draft[]>("readonly", (s) => s.getAll())).filter((d) => d.owner === owner).sort((a, b) => b.savedAt - a.savedAt);
export const putDraft = (draft: Draft) => store("readwrite", (s) => s.put(draft));
export const removeDraft = (id: string) => store("readwrite", (s) => s.delete(id));
