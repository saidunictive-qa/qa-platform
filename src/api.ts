import { useCallback, useEffect, useRef, useState } from "react";

export type Role = "LEAD" | "OFFICER" | "ASSOCIATE";
export type Status = "NOT_STARTED" | "IN_PROGRESS" | "REVIEW" | "APPROVED" | "NA";

export const roleLabel: Record<Role, string> = { LEAD: "Lead QA", OFFICER: "QA Officer", ASSOCIATE: "QA Associate" };
export const statusLabel: Record<Status, string> = {
  NOT_STARTED: "Belum",
  IN_PROGRESS: "Proses",
  REVIEW: "Review",
  APPROVED: "Disetujui",
  NA: "Tidak perlu",
};

export type CaseType = "DETAIL" | "SIT" | "UAT";
export type CaseStatus = "NOT_RUN" | "PASS" | "FAIL" | "BLOCKED";
export type Priority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export const typeLabel: Record<CaseType, string> = { DETAIL: "Detail", SIT: "SIT", UAT: "UAT" };
export const caseStatusLabel: Record<CaseStatus, string> = { NOT_RUN: "Belum", PASS: "Pass", FAIL: "Fail", BLOCKED: "Blocked" };
export const priorityLabel: Record<Priority, string> = { CRITICAL: "Critical", HIGH: "High", MEDIUM: "Medium", LOW: "Low" };

export interface TestCase {
  id: string;
  code: string;
  module: string;
  scenario: string;
  preconditions: string;
  steps: string;
  testData: string;
  expected: string;
  actual: string;
  status: CaseStatus;
  priority: Priority;
  notes: string;
  version: number;
  bugs?: { code: string; status: BugStatus }[];
}

export type Severity = "CRITICAL" | "MAJOR" | "MINOR" | "TRIVIAL";
export type BugStatus = "OPEN" | "IN_PROGRESS" | "READY_FOR_TEST" | "CLOSED" | "REOPEN";
export type DocKind = "MANUAL_BOOK" | "TEST_PLAN" | "BA_SIT" | "BA_UAT" | "RELEASE_NOTE" | "OTHER" | "EVIDENCE";

export const severityLabel: Record<Severity, string> = { CRITICAL: "Critical", MAJOR: "Major", MINOR: "Minor", TRIVIAL: "Trivial" };
export const bugStatusLabel: Record<BugStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  READY_FOR_TEST: "Ready for Test",
  CLOSED: "Closed",
  REOPEN: "Reopen",
};
export const docKindLabel: Record<DocKind, string> = {
  MANUAL_BOOK: "Manual book",
  TEST_PLAN: "Test plan",
  BA_SIT: "BA SIT",
  BA_UAT: "BA UAT",
  RELEASE_NOTE: "Release note",
  OTHER: "Lainnya",
  EVIDENCE: "Bukti",
};

export interface Doc {
  id: string;
  kind: DocKind;
  title: string;
  version: number;
  url: string;
  fileName: string;
  size: number;
  uploadedBy: string;
  createdAt: string;
}

export interface Bug {
  id: string;
  code: string;
  title: string;
  module: string;
  environment: string;
  steps: string;
  expected: string;
  actual: string;
  severity: Severity;
  priority: Priority;
  status: BugStatus;
  assignee: string;
  evidenceUrl: string;
  testCaseId: string | null;
  testCase: { code: string; type: CaseType } | null;
  files: Doc[];
  reporter: string;
  version: number;
}

export interface AutomationLink {
  id: string;
  name: string;
  repoUrl: string;
  branch: string;
  framework: string;
  lastRunAt: string | null;
  reportUrl: string;
}

export interface Inbox {
  unread: number;
  items: { id: string; message: string; link: string; readAt: string | null; createdAt: string }[];
  reminders: { message: string; link: string }[];
}

export interface ProjectReport extends Project {
  status: string;
  generated: string;
  items: { stage: string; title: string; status: Status; pic: string; evidenceUrl: string }[];
  tests: { type: CaseType; total: number; pass: number; fail: number; blocked: number; notRun: number }[];
  failed: { code: string; type: CaseType; scenario: string; status: CaseStatus; actual: string }[];
  bugs: { code: string; title: string; severity: Severity; status: BugStatus; assignee: string }[];
  closedBugs: number;
}

export interface TeamReport {
  projects: ProjectReport[];
  people: {
    id: string;
    name: string;
    role: Role;
    projects: number;
    primary: number;
    readiness: number | null;
    openItems: number;
    overdue: number;
  }[];
}

export interface ShareLink {
  id: string;
  type: CaseType;
  canEdit: boolean;
  hasPassword: boolean;
  expiresAt: string;
  createdBy: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  officerId: string | null;
  photo: string;
  phone: string;
  locked: boolean;
  projectCount?: number;
}

export interface Thread {
  id: string;
  title: string;
  body: string;
  projectId: string | null;
  project: { id: string; name: string } | null;
  author: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  _count?: { replies: number };
  replies?: { id: string; body: string; createdAt: string; author: { id: string; name: string } }[];
}

export interface Profile {
  stats: { label: string; value: string | number }[];
  officer: string | null;
  team: { id: string; name: string }[];
  projects: TeamMember["projectList"];
}

export interface TeamMember {
  id: string;
  name: string;
  role: Role;
  officerId: string | null;
  projects: number;
  openItems: number;
  overdue: number;
  readiness: number | null;
  projectList: { id: string; name: string; readiness: number; status: "Belum siap" | "Berisiko" | "Siap rilis" }[];
  tasks: { id: string; title: string; status: Status; projectId: string; projectName: string; dueDate: string | null }[];
}

export interface Member {
  id: string;
  name: string;
  isPrimary: boolean;
}

export interface Project {
  id: string;
  name: string;
  code: string;
  targetDate: string | null;
  readiness: number;
  passRate: number | null;
  testTotal: number;
  testRun: number;
  openBugs: number;
  critical: number;
  major: number;
  members: Member[];
  pending: string[];
}

export interface Item {
  id: string;
  stage: string;
  title: string;
  weight: number;
  status: Status;
  picId: string | null;
  dueDate: string | null;
  evidenceUrl: string;
  naReason: string;
  version: number;
}

export interface ProjectDetail extends Project {
  items: Item[];
  logs: { id: string; actorName: string; action: string; createdAt: string }[];
}

export interface Task {
  id: string;
  title: string;
  status: Status | "RETEST";
  dueDate: string | null;
  projectId: string;
  projectName: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T = unknown>(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const file = body instanceof Blob;
  const res = await fetch("/api" + path, {
    method,
    headers: body ? { "Content-Type": file ? "application/octet-stream" : "application/json", ...headers } : headers,
    body: file ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Server tidak bisa dihubungi");
  return data as T;
}

// saves to one row run in order, so a quick second edit doesn't send a stale version
export function useSaver<Row extends { id: string; version: number }>(
  send: (id: string, body: object) => Promise<{ version: number }>,
  reload: () => unknown,
) {
  const [error, setError] = useState("");
  const rows = useRef(new Map<string, { queue: Promise<unknown>; version: number }>());
  const save = (row: Row, changes: object) => {
    const state = rows.current.get(row.id) ?? { queue: Promise.resolve(), version: 0 };
    rows.current.set(row.id, state);
    state.queue = state.queue.then(async () => {
      try {
        const result = await send(row.id, { ...changes, version: Math.max(row.version, state.version) });
        state.version = result.version;
        setError("");
      } catch (e) {
        setError((e as Error).message);
      }
      await reload();
    });
  };
  return { save, error };
}

export function useLoad<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const reload = useCallback(
    () =>
      api<T>(path).then(
        (result) => {
          setData(result);
          setError("");
        },
        (e: Error) => setError(e.message),
      ),
    [path],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, reload };
}
