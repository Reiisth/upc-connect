"use client";

import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FilterSelectContext } from "./filter-select-context";
import { calendarDate, calendarWeeks, moveCalendarDay, moveCalendarMonth } from "./calendar-dates";
import { cn } from "@/lib/utils";

const monthName = new Intl.DateTimeFormat("en-PH", { month: "long", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-PH", { dateStyle: "full", timeZone: "UTC" });
const manilaDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Manila" });
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const iconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[#365FA6] hover:bg-[#EEF3FB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6] disabled:opacity-40";

export function DateCalendarField({ children, disabled, readOnly }: { children: ReactNode; disabled?: boolean; readOnly?: boolean }) {
  const owner = useContext(FilterSelectContext);
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const focusDay = useRef(false);
  const [calendar, setCalendar] = useState<{ day: string; selected: string; today: string; min: string; max: string; container: HTMLElement } | null>(null);

  function close(restoreFocus = true) {
    setCalendar(null);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function open() {
    const input = field.current?.querySelector("input");
    if (!input || input.matches(":disabled") || input.readOnly) return;
    const min = calendarDate(input.min), max = calendarDate(input.max);
    const today = manilaDay.format(new Date());
    const selected = calendarDate(input.value);
    const current = selected || today;
    const day = min && current < min ? min : max && current > max ? max : current;
    focusDay.current = true;
    setCalendar({ day, selected, today, min, max, container: input.closest("dialog") ?? document.body });
  }

  const isOpen = Boolean(calendar);
  useLayoutEffect(() => {
    if (!isOpen) return;
    function place() {
      const popup = panel.current, anchor = field.current;
      if (!popup || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      if (!rect.width || !rect.height || anchor.closest("[inert]")) { setCalendar(null); return; }
      const { offsetWidth: width, offsetHeight: height } = popup;
      const below = rect.bottom + 6;
      const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - height - 6);
      popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
      popup.style.top = `${top}px`;
      popup.style.visibility = "visible";
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!calendar || !focusDay.current) return;
    focusDay.current = false;
    (panel.current?.querySelector<HTMLElement>('[data-active-day]') ?? panel.current)?.focus({ preventScroll: true });
  }, [calendar]);

  useEffect(() => {
    if (!isOpen) return;
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!field.current?.contains(target) && !panel.current?.contains(target)) setCalendar(null);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    const disclosure = field.current?.closest("details");
    const onToggle = () => { if (!disclosure?.open) setCalendar(null); };
    disclosure?.addEventListener("toggle", onToggle);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
      disclosure?.removeEventListener("toggle", onToggle);
    };
  }, [isOpen]);

  function changeDate(day: string) {
    const input = field.current?.querySelector("input");
    if (!input || input.matches(":disabled") || input.readOnly) return;
    const time = input.value.split("T")[1];
    const value = day && input.type === "datetime-local" ? `${day}T${time || "00:00"}` : day;
    if (input.value !== value) {
      // Bypass React's value tracker so existing controlled inputs and parent forms receive the change.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    close();
  }

  function navigate(next: string, focus = false) {
    if (!calendar || !next) return;
    const { min, max } = calendar;
    const day = min && next < min ? min : max && next > max ? max : next;
    focusDay.current = focus;
    setCalendar({ ...calendar, day });
  }

  function handleDayKey(event: KeyboardEvent, day: string) {
    const weekday = new Date(day).getUTCDay();
    const dayMoves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday };
    const direction = event.key === "PageUp" ? -1 : event.key === "PageDown" ? 1 : 0;
    const offset = dayMoves[event.key];
    if (!direction && offset === undefined) return;
    event.preventDefault();
    navigate(direction ? moveCalendarMonth(day, direction * (event.shiftKey ? 12 : 1)) : moveCalendarDay(day, offset), true);
  }

  const allowed = (day: string) => Boolean(day && calendar && (!calendar.min || day >= calendar.min) && (!calendar.max || day <= calendar.max));
  const month = calendar?.day.slice(0, 7);
  const previous = calendar ? moveCalendarMonth(calendar.day, -1) : "";
  const next = calendar ? moveCalendarMonth(calendar.day, 1) : "";

  return <div ref={field} className="relative min-w-0"
    onKeyDown={event => {
      if (!isOpen && event.target === field.current?.querySelector("input") && event.altKey && event.key === "ArrowDown") {
        event.preventDefault();
        open();
      }
    }}
    onPointerDown={event => {
      const input = field.current?.querySelector("input");
      if (event.pointerType === "touch" && input?.type === "date" && event.target === input && !input.matches(":disabled") && !input.readOnly) {
        event.preventDefault();
        open();
      }
    }}>
    {children}
    <button ref={trigger} type="button" disabled={disabled || readOnly}
      aria-label="Open calendar" aria-haspopup="dialog" aria-expanded={isOpen} aria-controls={isOpen ? id : undefined}
      className={cn(iconButton, "absolute right-1 top-1/2 -translate-y-1/2")}
      onClick={() => isOpen ? close() : open()}><CalendarDays className="size-4" aria-hidden="true" /></button>
    {calendar && createPortal(
      <div ref={panel} id={id} role="dialog" aria-label="Choose a date" tabIndex={-1}
        data-filter-select-owner={owner} data-state="open"
        className="ui-popup-surface fixed z-[10020] max-h-[calc(100dvh-1rem)] w-72 max-w-[calc(100vw-1rem)] overflow-auto p-3 outline-none"
        style={{ visibility: "hidden" }} onChange={event => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-1">
          <button type="button" className={iconButton} aria-label="Previous month" disabled={!previous || Boolean(calendar.min && previous.slice(0, 7) < calendar.min.slice(0, 7))} onClick={() => navigate(previous)}><ChevronLeft className="size-4" /></button>
          <div className="flex min-w-0 items-center justify-center gap-2">
            <span aria-live="polite" className="truncate text-sm font-semibold text-[#203264]">{monthName.format(new Date(calendar.day))}</span>
            <input key={calendar.day.slice(0, 4)} aria-label="Calendar year" type="number" min={calendar.min ? Number(calendar.min.slice(0, 4)) : 1} max={calendar.max ? Number(calendar.max.slice(0, 4)) : 9999}
              defaultValue={Number(calendar.day.slice(0, 4))}
              className="h-8 w-16 rounded-lg border border-slate-300 bg-white px-1 text-center text-sm tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6]"
              onBlur={event => {
                const year = event.currentTarget.valueAsNumber;
                if (Number.isInteger(year) && year >= 1 && year <= 9999) navigate(moveCalendarMonth(calendar.day, (year - Number(calendar.day.slice(0, 4))) * 12));
                else event.currentTarget.value = String(Number(calendar.day.slice(0, 4)));
              }}
              onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); panel.current?.focus(); } }} />
          </div>
          <button type="button" className={iconButton} aria-label="Next month" disabled={!next || Boolean(calendar.max && next.slice(0, 7) > calendar.max.slice(0, 7))} onClick={() => navigate(next)}><ChevronRight className="size-4" /></button>
          <button type="button" className={iconButton} aria-label="Close calendar" onClick={() => close()}><X className="size-4" /></button>
        </div>
        <table role="grid" aria-label="Days of month" className="mt-2 w-full table-fixed text-center">
          <thead><tr>{weekdays.map(day => <th key={day} scope="col" className="h-7 text-[11px] font-medium text-slate-500">{day}</th>)}</tr></thead>
          <tbody>{calendarWeeks(calendar.day).map((week, row) => <tr key={row}>{week.map((day, col) => <td key={day || col} role="gridcell" aria-selected={day ? day === calendar.selected : undefined}>
            {day && <button type="button" aria-label={fullDate.format(new Date(day))} aria-current={day === calendar.today ? "date" : undefined}
              tabIndex={day === calendar.day ? 0 : -1} data-active-day={day === calendar.day || undefined}
              disabled={!allowed(day)} onClick={() => changeDate(day)} onKeyDown={event => handleDayKey(event, day)}
              className={cn("mx-auto flex h-8 w-full max-w-9 items-center justify-center rounded-lg text-xs tabular-nums hover:bg-[#EEF3FB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6] disabled:cursor-not-allowed disabled:opacity-35",
                day === calendar.selected ? "bg-[#365FA6] font-semibold text-white hover:bg-[#203264]" : day.slice(0, 7) !== month ? "text-slate-500" : "text-slate-800",
                day === calendar.today && day !== calendar.selected && "border border-[#5D94E8] font-semibold")}>{Number(day.slice(8))}</button>}
          </td>)}</tr>)}</tbody>
        </table>
        <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-xs font-semibold">
          <button type="button" disabled={!allowed(calendar.today)} className="rounded-lg px-2 py-1.5 text-[#365FA6] hover:bg-[#EEF3FB] disabled:opacity-40" onClick={() => changeDate(calendar.today)}>Today</button>
          {!field.current?.querySelector("input")?.required && <button type="button" className="rounded-lg px-2 py-1.5 text-[#365FA6] hover:bg-[#EEF3FB]" onClick={() => changeDate("")}>Clear date</button>}
        </div>
      </div>, calendar.container)}
  </div>;
}
