"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLanguage } from "@/lib/i18n";

export type SectionNavItem = {
  id: string;
  label: string;
  /** A number or short value shown next to the name: open items, a total. */
  count?: number | string;
  icon?: ReactNode;
  /** Used less often: behind "More" on a wide screen. The menu of a phone lists everything. */
  more?: boolean;
  selected: boolean;
  onSelect: () => void;
};

const wideQuery = "(min-width: 1024px)";

function useWideScreen() {
  return useSyncExternalStore(
    (listener) => {
      const query = window.matchMedia(wideQuery);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => window.matchMedia(wideQuery).matches,
    () => false,
  );
}

/**
 * How a screen moves between its own sections. Two or three sections are a segmented
 * control that is always in view. More than that is an underlined bar on a wide screen when
 * they fit on one line, and on a phone (or when they do not fit) a single bar that names where you are
 * and opens a list of every section, with its count, when tapped. Nothing scrolls sideways.
 */
export function SectionNav({
  label,
  items,
  className = "",
  wrap = false,
}: {
  /** Names the group for assistive technology and the menu. */
  label: string;
  items: SectionNavItem[];
  className?: string;
  /** On a wide screen: a second row of tabs when they do not fit on one, instead of the menu. */
  wrap?: boolean;
}) {
  const { text } = useLanguage();
  const wide = useWideScreen();
  const [all, setAll] = useState(false);
  if (items.length <= 3) return <SegmentedNav label={label} items={items} className={className} />;
  if (wide && wrap) {
    const shown = all ? items : items.filter((item) => !item.more || item.selected);
    const bar = <UnderlineNav label={label} items={shown} className={`section-nav--wrap ${className}`.trim()} icons />;
    return items.some((item) => item.more) ? (
      <div className="section-nav-with-more">
        {bar}
        <button className="ui-button ui-button--secondary ui-button--md section-nav-more" type="button" aria-expanded={all} onClick={() => setAll(!all)}><ChevronDown size={16} aria-hidden="true" /> {all ? text("Less", "Minder") : text("More", "Meer")}</button>
      </div>
    ) : bar;
  }
  if (wide) return <FittingNav label={label} items={items} className={className} />;
  return <MenuNav label={label} items={items} className={className} />;
}

/** What an icon and the space after it take in the bar. */
const barIconWidth = 24;

/** The bar when every section fits on one line in the current language and window, otherwise the menu. */
function FittingNav({ label, items, className }: { label: string; items: SectionNavItem[]; className: string }) {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [room, setRoom] = useState(Infinity);
  const [needed, setNeeded] = useState({ key: "", width: 0 });
  const key = items.map((item) => `${item.label}${String(item.count ?? "").replace(/./g, "0")}`).join("|");

  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => {
      // A bar that has just been replaced by the menu measures zero, which would bring the bar back, and so on without end.
      if (!node.isConnected) return;
      setRoom(node.clientWidth);
      if (!node.matches(".section-nav--bar") || !node.lastElementChild) return;
      const drawnIcons = node.querySelectorAll("button > svg").length;
      // The width of the words alone, whichever of the two bars is drawn.
      const width = Math.ceil(node.lastElementChild.getBoundingClientRect().right - node.firstElementChild!.getBoundingClientRect().left) - drawnIcons * barIconWidth;
      setNeeded((current) => current.key === key && current.width === width ? current : { key, width });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    // The labels are wider or narrower once the app face has loaded.
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [key, node]);

  const icons = needed.key === key && needed.width + items.filter((item) => item.icon).length * barIconWidth <= room;
  return needed.key !== key || needed.width <= room
    ? <UnderlineNav label={label} items={items} className={className} navRef={setNode} icons={icons} />
    : <MenuNav label={label} items={items} className={className} navRef={setNode} />;
}

function Count({ value }: { value?: number | string }) {
  return value === undefined ? null : <span className="section-nav__count">{value}</span>;
}

function SegmentedNav({ label, items, className }: { label: string; items: SectionNavItem[]; className: string }) {
  return (
    <div className={`section-nav section-nav--segmented ${className}`.trim()} role="tablist" aria-label={label}>
      {items.map((item) => (
        <button type="button" role="tab" aria-selected={item.selected} className={item.selected ? "active" : ""} onClick={item.onSelect} key={item.id}>
          {item.icon}
          <span className="section-nav__label">{item.label}</span>
          <Count value={item.count} />
        </button>
      ))}
    </div>
  );
}

type NavRef = (node: HTMLElement | null) => void;

function UnderlineNav({ label, items, className, navRef, icons }: { label: string; items: SectionNavItem[]; className: string; navRef?: NavRef; icons: boolean }) {
  return (
    <div ref={navRef} className={`section-nav section-nav--bar ${className}`.trim()} role="tablist" aria-label={label}>
      {items.map((item) => (
        <button type="button" role="tab" aria-selected={item.selected} className={item.selected ? "active" : ""} onClick={item.onSelect} key={item.id}>
          {/* The words go first: the icons are drawn only when everything still fits on one line. */}
          {icons ? item.icon : null}
          <span className="section-nav__label">{item.label}</span>
          <Count value={item.count} />
        </button>
      ))}
    </div>
  );
}

function MenuNav({ label, items, className, navRef }: { label: string; items: SectionNavItem[]; className: string; navRef?: NavRef }) {
  const { text } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  useEffect(() => { navRef?.(rootRef.current); }, [navRef]);
  const current = items.find((item) => item.selected) ?? items[0];

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); close(); return; }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const options = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>("[role='tab']") ?? []);
      const index = options.indexOf(document.activeElement as HTMLButtonElement);
      if (index < 0) return;
      event.preventDefault();
      options[(index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length]?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    // The list opens on the section the person is in.
    rootRef.current?.querySelector<HTMLButtonElement>("[role='tab'][aria-selected='true']")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [close, open]);

  if (!current) return null;
  return (
    <div className={`section-nav section-nav--menu ${open ? "is-open" : ""} ${className}`.trim()} ref={rootRef}>
      <button
        ref={triggerRef}
        className="section-nav__trigger"
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${current.label}`}
        onClick={() => setOpen((value) => !value)}
      >
        {current.icon ? <span className="section-nav__icon" aria-hidden="true">{current.icon}</span> : null}
        <span className="section-nav__current">
          <small>{label}</small>
          <strong>{current.label}</strong>
        </span>
        <Count value={current.count} />
        <ChevronDown className="section-nav__chevron" size={18} aria-hidden="true" />
      </button>
      {open ? <div className="section-nav__scrim" aria-hidden="true" /> : null}
      <div className="section-nav__panel" id={listId} hidden={!open}>
        <div className="section-nav__panel-head">
          <strong>{label}</strong>
          <button type="button" className="section-nav__close" aria-label={text("Close", "Sluiten")} onClick={() => close()}><X size={18} /></button>
        </div>
        <div role="tablist" aria-label={label} aria-orientation="vertical" className="section-nav__list">
          {items.map((item) => (
            <button
              type="button"
              role="tab"
              aria-selected={item.selected}
              className={item.selected ? "active" : ""}
              onClick={() => { item.onSelect(); close(); }}
              key={item.id}
            >
              {item.icon ? <span className="section-nav__icon" aria-hidden="true">{item.icon}</span> : null}
              <span className="section-nav__label">{item.label}</span>
              <Count value={item.count} />
              {item.selected ? <Check className="section-nav__check" size={18} aria-hidden="true" /> : <span className="section-nav__check" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
