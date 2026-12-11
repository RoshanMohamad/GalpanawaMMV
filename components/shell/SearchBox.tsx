"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { cx } from "@/components/ui";

type Item = { href: string; title: string; sub: string; kind: string };

/** Top-bar search with live suggestions. Enter without picking a suggestion opens the full search page. */
export function SearchBox() {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const shown = q.trim().length >= 2 ? items : [];

  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(text)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { items: Item[] };
        setItems(data.items);
        setActive(-1);
      } catch {
        /* aborted or offline: keep the previous list */
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <div ref={box} className="relative hidden w-72 md:block">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (active >= 0 && shown[active]) return go(shown[active].href);
          if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(shown.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(-1, a - 1));
            } else if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Search by name, index no or NIC…"
          aria-label="Search students and staff"
          role="combobox"
          aria-expanded={open && shown.length > 0}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          className="w-full rounded-lg border border-line bg-page px-3 py-2 text-[13px] placeholder:text-muted focus:border-navy"
        />
      </form>
      {open && shown.length > 0 && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-full z-20 mt-1 max-h-96 overflow-y-auto rounded-lg border border-line bg-card shadow-lg">
          {shown.map((it, i) => (
            <li key={`${it.href}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
              <button type="button" onClick={() => go(it.href)} onMouseEnter={() => setActive(i)} className={cx("flex w-full items-start gap-2 px-3 py-2 text-left text-sm", i === active && "bg-sky-soft")}>
                <span className="mt-0.5 rounded bg-page px-1.5 text-[10px] font-semibold text-muted">{it.kind}</span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{it.title}</span>
                  <span className="block truncate text-xs text-muted">{it.sub}</span>
                </span>
              </button>
            </li>
          ))}
          <li className="border-t border-line">
            <button type="button" onClick={() => go(`/search?q=${encodeURIComponent(q.trim())}`)} className="w-full px-3 py-2 text-left text-xs font-semibold text-navy hover:bg-page">
              See all results for “{q.trim()}”
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
