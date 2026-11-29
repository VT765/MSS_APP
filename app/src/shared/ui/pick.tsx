// Fast choosing for the report: a field that opens a searchable list, and chip
// lists that stay short (most-used first, search when the list is long).
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { Sheet } from "./ui";

/** Looks like an input; tap → searchable list. Typing something not in the list is allowed. */
export function PickField({
  value,
  onChange,
  options,
  placeholder,
  title,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder: string;
  title: string;
  label?: string; // accessible name
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label ?? title}
        aria-haspopup="dialog"
        className="input flex items-center justify-between gap-2 text-left"
      >
        <span className={`min-w-0 truncate ${value ? "text-ink" : "text-faint"}`}>{value || placeholder}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
      </button>
      {open && (
        <PickSheet
          title={title}
          options={options}
          selected={value}
          onClose={() => setOpen(false)}
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

/** Bottom sheet with a search box and the list; also used to add ready-made remarks */
export function PickSheet({
  title,
  options,
  selected,
  onPick,
  onClose,
  allowCustom = true,
  clearable = true,
}: {
  title: string;
  options: string[];
  selected?: string;
  onPick: (v: string) => void;
  onClose: () => void;
  allowCustom?: boolean;
  clearable?: boolean;
}) {
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // focus the search only when the list is long; on short lists the keyboard just gets in the way
    if (options.length > 8) setTimeout(() => input.current?.focus(), 250);
  }, [options.length]);
  const s = q.trim().toLowerCase();
  const shown = useMemo(() => (s ? options.filter((o) => o.toLowerCase().includes(s)) : options), [options, s]);
  const exact = options.some((o) => o.toLowerCase() === s);

  return (
    <Sheet open onClose={onClose} title={title}>
      {options.length > 6 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input
            ref={input}
            type="search"
            className="input pl-9 [&::-webkit-search-cancel-button]:hidden"
            placeholder={allowCustom ? "Search or type a new one" : "Search"}
            aria-label="Search the list"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && q.trim()) onPick(shown.length === 1 ? shown[0] : q.trim());
            }}
          />
        </div>
      )}
      <div className="-mx-4 divide-y divide-ink-line border-y border-ink-line" role="listbox" aria-label={title}>
        {allowCustom && s && !exact && (
          <button
            type="button"
            onClick={() => onPick(q.trim())}
            className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-accent active:bg-brand-tint"
          >
            <Plus className="h-4 w-4" aria-hidden /> Use “{q.trim()}”
          </button>
        )}
        {shown.map((o) => {
          const on = o === selected;
          return (
            <button
              type="button"
              key={o}
              role="option"
              aria-selected={on}
              onClick={() => onPick(o)}
              className={`flex min-h-[52px] w-full items-center justify-between gap-3 px-4 text-left text-[15px] active:bg-brand-tint ${on ? "bg-brand-tint font-semibold text-ink" : "text-ink"}`}
            >
              <span>{o}</span>
              {on && <Check className="h-5 w-5 shrink-0 text-accent" aria-hidden />}
            </button>
          );
        })}
        {shown.length === 0 && !allowCustom && <p className="px-4 py-4 text-sm text-ink-muted">Nothing matches.</p>}
      </div>
      {clearable && selected && (
        <button type="button" onClick={() => onPick("")} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-danger">
          <X className="h-4 w-4" aria-hidden /> Clear
        </button>
      )}
    </Sheet>
  );
}

/**
 * Multi-select chips that stay quick on a phone: the first few (most used) show,
 * the rest behind "More"; a search box appears when the list is long.
 * Anything already chosen always stays visible.
 */
export function ChipPicker({ options, value, onChange, first = 10 }: { options: string[]; value: string[]; onChange: (v: string[]) => void; first?: number }) {
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const long = options.length > first;
  const list = s ? options.filter((o) => o.toLowerCase().includes(s)) : all || !long ? options : [...new Set([...options.slice(0, first), ...value])];
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);

  return (
    <div className="space-y-2">
      {long && (all || s) && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input
            type="search"
            className="input min-h-[44px] py-2 pl-9 text-sm [&::-webkit-search-cancel-button]:hidden"
            placeholder="Search this list"
            aria-label="Search this list"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {list.map((o) => {
          const on = value.includes(o);
          return (
            <button key={o} type="button" aria-pressed={on} onClick={() => toggle(o)} className={`chip ${on ? "chip-on" : "chip-off"}`}>
              {on && <Check className="h-4 w-4" aria-hidden />}
              {o}
            </button>
          );
        })}
        {long && !s && (
          <button type="button" onClick={() => setAll(!all)} className="chip border-dashed border-ink-line bg-transparent text-accent">
            {all ? "Fewer" : `More (${options.length - first})`}
          </button>
        )}
        {s && list.length === 0 && <p className="text-sm text-ink-muted">Nothing matches. Use “Other” below to type it.</p>}
      </div>
    </div>
  );
}
