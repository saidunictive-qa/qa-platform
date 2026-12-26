import { Fragment, useState } from "react";
import { CalendarDays, Columns3, Link2, List } from "lucide-react";
import { api, type Item, type ProjectDetail, type Status, statusLabel, type User, useSaver } from "./api.ts";
import Board from "./Board.tsx";
import { shortDate } from "./ProjectCard.tsx";
import { Avatar, Drawer, ErrorText, Field, Segmented, Tag, type Tone } from "./ui.tsx";

const stageTone: Record<string, Tone> = { Awal: "lime", Persiapan: "sky", Testing: "blue", Rilis: "amber", "Serah terima": "dark" };

const columns = (Object.keys(statusLabel) as Status[]).map((key) => ({ key, label: statusLabel[key] }));

export default function Checklist({ project, user, reload }: { project: ProjectDetail; user: User; reload: () => unknown }) {
  const { save, error } = useSaver<Item>((id, body) => api(`/items/${id}`, "PATCH", body), reload);
  const [view, setView] = useState<"board" | "list">("board");
  const [openId, setOpenId] = useState("");
  const [mine, setMine] = useState(false);

  const reviewer = user.role !== "ASSOCIATE";
  const locked = (item: Item) => !reviewer && (item.status === "APPROVED" || item.status === "NA");
  const items = mine ? project.items.filter((i) => i.picId === user.id) : project.items;
  const opened = project.items.find((i) => i.id === openId);
  const today = new Date().toLocaleDateString("en-CA");

  const setStatus = (item: Item, status: Status) => {
    if (status !== "NA") return save(item, { status });
    const naReason = prompt("Alasan item ini tidak perlu:", item.naReason)?.trim();
    if (naReason) save(item, { status, naReason });
  };

  const statusSelect = (item: Item) => (
    <select
      aria-label={`Status ${item.title}`}
      className="input"
      disabled={locked(item)}
      value={item.status}
      onChange={(e) => setStatus(item, e.target.value as Status)}
    >
      {columns.map((c) => (
        <option key={c.key} value={c.key} disabled={!reviewer && (c.key === "APPROVED" || c.key === "NA")}>
          {c.label}
        </option>
      ))}
    </select>
  );

  const picSelect = (item: Item) => (
    <select
      aria-label={`PIC ${item.title}`}
      className="input"
      disabled={locked(item)}
      value={item.picId ?? ""}
      onChange={(e) => save(item, { picId: e.target.value || null })}
    >
      <option value="">Belum ada</option>
      {project.members.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );

  const dueInput = (item: Item) => {
    const value = item.dueDate?.slice(0, 10) ?? "";
    return (
      <input
        aria-label={`Tenggat ${item.title}`}
        type="date"
        className="input"
        disabled={locked(item)}
        key={value}
        defaultValue={value}
        onBlur={(e) => e.target.value !== value && save(item, { dueDate: e.target.value || null })}
      />
    );
  };

  const evidence = (item: Item) => (
    <div className="flex items-center gap-2">
      <input
        aria-label={`Link bukti ${item.title}`}
        className="input"
        placeholder="https://"
        disabled={locked(item)}
        key={item.evidenceUrl}
        defaultValue={item.evidenceUrl}
        onBlur={(e) => e.target.value !== item.evidenceUrl && save(item, { evidenceUrl: e.target.value })}
      />
      {item.evidenceUrl && (
        <a className="font-semibold text-primary" href={item.evidenceUrl} target="_blank" rel="noreferrer">
          Buka
        </a>
      )}
    </div>
  );

  const card = (item: Item) => {
    const pic = project.members.find((m) => m.id === item.picId);
    const late = item.dueDate && item.dueDate.slice(0, 10) < today && item.status !== "APPROVED" && item.status !== "NA";
    return (
      <>
        <Tag tone={stageTone[item.stage]}>{item.stage}</Tag>
        <p className="mt-2 font-bold">{item.title}</p>
        {item.status === "NA" && <p className="text-xs text-slate-500">{item.naReason}</p>}
        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-600">
          {pic ? (
            <span className="flex items-center gap-2">
              <Avatar id={pic.id} name={pic.name} small />
              {pic.name}
            </span>
          ) : (
            <span className="text-slate-400">Belum ada PIC</span>
          )}
          <span className="flex items-center gap-2">
            {item.evidenceUrl && <Link2 size={15} aria-label="Ada bukti" />}
            {item.dueDate && (
              <span className={`flex items-center gap-1 ${late ? "font-bold text-red-600" : ""}`}>
                <CalendarDays size={15} />
                {shortDate(item.dueDate)}
              </span>
            )}
          </span>
        </div>
      </>
    );
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          Hanya tugas saya
        </label>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "board", label: "Board", icon: <Columns3 size={17} /> },
            { value: "list", label: "List", icon: <List size={17} /> },
          ]}
        />
      </div>
      {!opened && <ErrorText>{error}</ErrorText>}

      {view === "board" ? (
        <>
          <p className="mb-3 text-xs text-slate-500">Geser kartu untuk mengubah status, klik untuk mengisi PIC, tenggat, dan bukti.</p>
          <Board
            columns={columns}
            items={items}
            columnOf={(i) => i.status}
            card={card}
            open={(i) => setOpenId(i.id)}
            move={setStatus}
            canMove={(i) => !locked(i)}
          />
        </>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr>
                <th>Item</th>
                <th>Status</th>
                <th>PIC</th>
                <th>Tenggat</th>
                <th>Link bukti</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <Fragment key={item.id}>
                  {item.stage !== items[index - 1]?.stage && (
                    <tr>
                      <td colSpan={5}>
                        <Tag tone={stageTone[item.stage]}>{item.stage}</Tag>
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td>
                      {item.title}
                      {item.status === "NA" && <p className="text-xs text-slate-500">{item.naReason}</p>}
                    </td>
                    <td>{statusSelect(item)}</td>
                    <td>{picSelect(item)}</td>
                    <td>{dueInput(item)}</td>
                    <td>{evidence(item)}</td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {opened && (
        <Drawer title={opened.title} onClose={() => setOpenId("")}>
          <ErrorText>{error}</ErrorText>
          <div className="grid gap-3">
            <Field label="Status">{statusSelect(opened)}</Field>
            <Field label="PIC">{picSelect(opened)}</Field>
            <Field label="Tenggat">{dueInput(opened)}</Field>
            <Field label="Link bukti">{evidence(opened)}</Field>
            {opened.status === "NA" && <p>Alasan tidak perlu: {opened.naReason}</p>}
          </div>
        </Drawer>
      )}
    </>
  );
}
