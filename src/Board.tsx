import { type ReactNode, useState } from "react";

interface Props<T, K extends string> {
  columns: { key: K; label: string }[];
  items: T[];
  columnOf: (item: T) => K;
  card: (item: T) => ReactNode;
  open: (item: T) => void;
  move?: (item: T, to: K) => void;
  canMove?: (item: T) => boolean;
  highlight?: (item: T) => boolean;
}

export default function Board<T extends { id: string }, K extends string>(props: Props<T, K>) {
  const { columns, items, columnOf, card, open, move, canMove, highlight } = props;
  const [over, setOver] = useState<K>();

  return (
    <div className="grid auto-cols-[minmax(200px,1fr)] grid-flow-col gap-4 overflow-x-auto pb-2">
      {columns.map((column) => {
        const rows = items.filter((item) => columnOf(item) === column.key);
        return (
          <section
            key={column.key}
            aria-label={column.label}
            className={`rounded-2xl p-1 transition ${over === column.key ? "bg-primary-soft" : ""}`}
            onDragOver={(e) => {
              if (!move) return;
              e.preventDefault();
              setOver(column.key);
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(undefined)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(undefined);
              const item = items.find((i) => i.id === e.dataTransfer.getData("text/plain"));
              if (item && columnOf(item) !== column.key) move?.(item, column.key);
            }}
          >
            <h3 className="mb-3 flex items-center gap-3 px-1 text-lg font-medium">
              {column.label}
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-ink text-xs text-white">
                {rows.length}
              </span>
            </h3>
            <div className="grid gap-3">
              {rows.map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  draggable={!!move && (canMove?.(item) ?? true)}
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", item.id)}
                  onClick={() => open(item)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    open(item);
                  }}
                  className={`card cursor-pointer p-4! text-left transition hover:-translate-y-0.5 focus:outline-2 focus:outline-primary ${highlight?.(item) ? "bg-sky!" : ""}`}
                >
                  {card(item)}
                </div>
              ))}
              {!rows.length && (
                <p className="rounded-2xl border border-dashed border-slate-300 py-6 text-center text-xs text-slate-400">Kosong</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
