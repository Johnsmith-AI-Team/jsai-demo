"use client";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
} from "react";
import { createPortal } from "react-dom";
import { Check, Search, SearchX } from "lucide-react";
import { useTranslations } from "@ai-live/i18n/react";

type Option = { value: string; label: string; disabled?: boolean };
type Anchor = HTMLSelectElement | HTMLInputElement;
const fold = (value: string) => value.normalize("NFKC").toLowerCase().trim();

function optionsOf(select: HTMLSelectElement): Option[] {
  return Array.from(select.options, (o) => ({
    value: o.value,
    label: o.label,
    disabled:
      o.disabled ||
      (o.parentElement instanceof HTMLOptGroupElement &&
        o.parentElement.disabled),
  }));
}

function ChoicePopup({
  anchor,
  id,
  options,
  selected,
  searchable,
  initial,
  typed,
  choose,
  close,
}: {
  anchor: Anchor;
  id: string;
  options: Option[];
  selected: string;
  searchable: boolean;
  initial: string;
  typed?: string;
  choose: (value: string) => void;
  close: () => void;
}) {
  const t = useTranslations("choices");
  const panel = useRef<HTMLDivElement>(null),
    list = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initial);
  const [cursor, setCursor] = useState<string | null>(
    initial ? null : selected,
  );
  const words = fold(typed ?? query)
    .split(/\s+/)
    .filter(Boolean);
  const filtered = options.filter((o) =>
    words.every((word) => fold(o.label + " " + o.value).includes(word)),
  );
  const eligible = filtered.filter((o) => !o.disabled);
  const active = eligible.find((o) => o.value === cursor) ?? eligible[0];
  const index = filtered.findIndex((o) => o === active);
  const activeId = active ? id + "-" + index : undefined;
  const external = typed !== undefined;
  const label =
    anchor.getAttribute("aria-label") ||
    anchor.labels?.[0]?.innerText.split("\n")[0] ||
    t("options");

  useLayoutEffect(() => {
    const el = panel.current!;
    el.showPopover?.();
    function place() {
      const rect = anchor.getBoundingClientRect(),
        view = window.visualViewport;
      const x = view?.offsetLeft ?? 0,
        y = view?.offsetTop ?? 0;
      const width = view?.width ?? document.documentElement.clientWidth,
        height = view?.height ?? window.innerHeight;
      const gap = 5,
        margin = 8;
      const above = rect.top - y - margin - gap,
        below = y + height - margin - rect.bottom - gap;
      const items = list.current;
      const naturalHeight =
        el.offsetHeight + (items ? items.scrollHeight - items.clientHeight : 0);
      const up = below < Math.min(naturalHeight, 344) && above > below;
      el.style.width =
        Math.min(
          width - 2 * margin,
          Math.max(rect.width, searchable ? 242 : 176),
        ) + "px";
      el.style.maxHeight =
        Math.max(0, Math.min(344, up ? above : below)) + "px";
      el.style.left =
        Math.max(
          x + margin,
          Math.min(rect.left, x + width - margin - el.offsetWidth),
        ) + "px";
      el.style.top =
        (up ? rect.top - gap - el.offsetHeight : rect.bottom + gap) + "px";
      el.dataset.side = up ? "above" : "below";
    }
    place();
    if (!external)
      (input.current ?? list.current)?.focus({ preventScroll: true });
    const observer = new ResizeObserver(place);
    for (const node of [el, anchor]) observer.observe(node);
    const visible = new IntersectionObserver(([entry]) => {
      if (entry && !entry.isIntersecting) close();
    });
    visible.observe(anchor);
    const scroll = (e: Event) => {
      if (!(e.target instanceof Node && el.contains(e.target))) place();
    };
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      visible.disconnect();
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [anchor, close, external, searchable]);

  useLayoutEffect(() => {
    const viewport = list.current;
    const option = activeId && document.getElementById(activeId);
    if (viewport && option) {
      const bounds = viewport.getBoundingClientRect();
      const row = option.getBoundingClientRect();
      if (row.top < bounds.top) viewport.scrollTop += row.top - bounds.top;
      else if (row.bottom > bounds.bottom)
        viewport.scrollTop += row.bottom - bounds.bottom;
    }
    if (external && activeId)
      anchor.setAttribute("aria-activedescendant", activeId);
    return () => {
      if (external) anchor.removeAttribute("aria-activedescendant");
    };
  }, [activeId, active?.value, anchor, external]);

  useEffect(() => {
    const outside = (e: Event) => {
      if (
        e.target instanceof Node &&
        !panel.current?.contains(e.target) &&
        e.target !== anchor
      )
        close();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
    };
  }, [anchor, close]);

  function commit(o: Option) {
    if (o.disabled || anchor.disabled) return;
    anchor.focus({ preventScroll: true });
    close();
    choose(o.value);
  }
  function navigate(e: globalThis.KeyboardEvent) {
    if (e.isComposing || e.keyCode === 229) return;
    const at = eligible.findIndex((o) => o === active);
    if (e.key === "Tab") {
      anchor.focus({ preventScroll: true });
      close();
      return;
    }
    if (e.key === "Escape") {
      anchor.focus({ preventScroll: true });
      close();
    } else if (
      e.key === "Enter" ||
      (e.key === " " && !external && !searchable)
    ) {
      if (active) commit(active);
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
      if ((external || searchable) && (e.key === "Home" || e.key === "End"))
        return;
      const next =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? eligible.length - 1
            : Math.max(
                0,
                Math.min(
                  eligible.length - 1,
                  at + (e.key === "ArrowDown" ? 1 : -1),
                ),
              );
      setCursor(eligible[next]?.value ?? null);
    } else if (
      !searchable &&
      !external &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      const next = [
        ...eligible.slice(at + 1),
        ...eligible.slice(0, at + 1),
      ].find((o) => fold(o.label).startsWith(fold(e.key)));
      if (next) setCursor(next.value);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  // Bind on the actual focus owner so Escape cannot also dismiss its parent dialog.
  useEffect(() => {
    const owner: HTMLElement = external ? anchor : panel.current!;
    owner.addEventListener("keydown", navigate);
    return () => owner.removeEventListener("keydown", navigate);
  });

  return createPortal(
    <div
      ref={panel}
      className="demo-choice-popup"
      popover="manual"
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => e.stopPropagation()}
    >
      {searchable && !external && (
        <div className="demo-choice-search">
          <Search size={15} aria-hidden="true" />
          <input
            ref={input}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-expanded="true"
            aria-label={t("search")}
            placeholder={t("search")}
            aria-controls={id}
            aria-activedescendant={activeId}
            value={query}
            onChange={(e) => {
              e.stopPropagation();
              setQuery(e.target.value);
              setCursor(null);
            }}
          />
        </div>
      )}
      <div
        ref={list}
        id={id}
        role="listbox"
        tabIndex={-1}
        aria-label={label}
        aria-activedescendant={!searchable && !external ? activeId : undefined}
        className="demo-choice-list scroll-area"
      >
        {filtered.map((o, i) => (
          <div
            key={o.value}
            id={id + "-" + i}
            role="option"
            aria-selected={o.value === selected}
            aria-disabled={!!o.disabled}
            data-active={o === active}
            onPointerMove={(e) => {
              if (!o.disabled && e.pointerType === "mouse") setCursor(o.value);
            }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => commit(o)}
          >
            <span>
              {o.label}
              {searchable &&
                !o.label.toLowerCase().includes(o.value.toLowerCase()) &&
                /^(?=.*\d)[a-z][a-z\d]*(?:-[a-z\d]+)+$/i.test(o.value) && (
                  <small>{o.value}</small>
                )}
            </span>
            {o.value === selected && <Check size={15} aria-hidden="true" />}
          </div>
        ))}
      </div>
      {!filtered.length && (
        <div className="demo-choice-empty" role="status">
          <SearchX size={18} aria-hidden="true" />
          {t("empty")}
        </div>
      )}
    </div>,
    anchor.closest("dialog[open]") ?? document.body,
  );
}

type SelectProps = ComponentPropsWithoutRef<"select"> & {
  searchable?: boolean;
};
export function DemoSelect({
  children,
  searchable,
  className = "",
  ...props
}: SelectProps) {
  const id = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const [anchor, setAnchor] = useState<HTMLSelectElement | null>(null);
  const [initial, setInitial] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const close = useCallback(() => setAnchor(null), []);
  const open = (el: HTMLSelectElement, text = "") => {
    if (el.disabled) return;
    el.focus({ preventScroll: true });
    setOptions(optionsOf(el));
    setInitial(text);
    setAnchor(el);
  };
  useEffect(() => {
    if (!anchor) return;
    const observer = new MutationObserver(() => {
      if (anchor.disabled) close();
      else setOptions(optionsOf(anchor));
    });
    observer.observe(anchor, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [anchor, close]);
  return (
    <>
      <select
        {...props}
        ref={selectRef}
        className={"demo-choice " + className}
        aria-expanded={!!anchor}
        aria-controls={anchor ? id : undefined}
        onPointerDown={(e) => {
          if (e.button === 0) e.preventDefault();
        }}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (anchor) close();
          else open(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
          if (
            [
              "Enter",
              " ",
              "ArrowDown",
              "ArrowUp",
              "F4",
              "Home",
              "End",
            ].includes(e.key)
          ) {
            e.preventDefault();
            e.stopPropagation();
            open(e.currentTarget);
          } else if (
            e.key.length === 1 &&
            !e.altKey &&
            (searchable ?? e.currentTarget.options.length >= 8)
          ) {
            e.preventDefault();
            open(e.currentTarget, e.key);
          }
        }}
      >
        {children}
      </select>
      {anchor && !props.disabled && (
        <ChoicePopup
          id={id}
          anchor={anchor}
          initial={initial}
          options={options}
          selected={String(props.value ?? anchor.value)}
          searchable={searchable ?? options.length >= 8}
          close={close}
          choose={(value) => {
            const control = selectRef.current;
            if (!control || control.disabled) return;
            const option = Array.from(control.options).find(
              (o) => o.value === value,
            );
            if (
              !option ||
              option.matches(":disabled") ||
              control.value === value
            )
              return;
            control.value = value;
            control.dispatchEvent(new Event("change", { bubbles: true }));
          }}
        />
      )}
    </>
  );
}

export function DemoSuggestions({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: string;
  options: Option[];
  change: (v: string) => void;
}) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLInputElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const [filtering, filter] = useState(false);
  return (
    <>
      <input
        className="demo-suggestions"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={!!anchor}
        aria-controls={anchor ? id : undefined}
        autoComplete="off"
        value={value}
        onClick={(e) => {
          filter(false);
          setAnchor(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (!anchor && e.key === "ArrowDown") {
            e.preventDefault();
            filter(false);
            setAnchor(e.currentTarget);
          }
        }}
        onChange={(e) => {
          filter(true);
          setAnchor(e.currentTarget);
          change(e.target.value);
        }}
      />
      {anchor && (
        <ChoicePopup
          id={id}
          anchor={anchor}
          options={options}
          selected={value}
          initial=""
          typed={filtering ? value : ""}
          searchable
          close={close}
          choose={change}
        />
      )}
    </>
  );
}
