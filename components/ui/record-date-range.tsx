"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useListState } from "@/lib/use-list-state";
import { analyticsToday, resolveAnalyticsDateRange, validAnalyticsDate } from "@/lib/analytics/date-range";
import { Button } from "./button";
import { FeedbackMessage } from "./feedback-message";
import { FormField } from "./form-field";
import { Input } from "./input";
import { Select } from "./select";

/** Inclusive calendar dates for lists whose records already contain date-only values. */
export function useRecordDateRange(key: string, onApply?: () => void) {
  const [range, setRange] = useListState(key, { from: "", to: "" });
  const [from, setFrom] = useState(range.from), [to, setTo] = useState(range.to);
  const [preset, setPreset] = useState("all"), [error, setError] = useState("");
  const id = useId();
  useEffect(() => { setFrom(range.from); setTo(range.to); setPreset(range.from || range.to ? "custom" : "all"); }, [range.from, range.to]);
  function choose(value: string) {
    setPreset(value); setError("");
    if (value === "custom") return;
    if (value === "all") { setFrom(""); setTo(""); return; }
    const today = analyticsToday(new Date());
    setTo(today);
    if (value === "past_year") { setFrom(resolveAnalyticsDateRange({ preset: value }, today).from); return; }
    setFrom(value === "month" ? `${today.slice(0, 7)}-01` : value === "year" ? `${today.slice(0, 4)}-01-01` : new Date(Date.parse(`${today}T00:00:00Z`) - (Number(value) - 1) * 86400000).toISOString().slice(0, 10));
  }
  function apply(event: FormEvent) {
    event.preventDefault();
    if ((from && !validAnalyticsDate(from)) || (to && !validAnalyticsDate(to)) || (from && to && from > to)) { setError("Choose valid dates, with From on or before To."); return; }
    setError(""); setRange({ from, to }); onApply?.();
  }
  function clear() { setRange({ from: "", to: "" }); setFrom(""); setTo(""); setPreset("all"); setError(""); }
  const controls = <form onSubmit={apply} noValidate aria-label="Service date range" className="grid gap-3">
    <FormField label="Period" htmlFor={`${id}-period`}><Select id={`${id}-period`} value={preset} onChange={event => choose(event.target.value)}>
      <option value="all">All dates</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="month">This month</option><option value="year">Year to date</option><option value="past_year">Past Year</option><option value="custom">Custom range</option>
    </Select></FormField>
    <FormField label="From" htmlFor={`${id}-from`}><Input id={`${id}-from`} type="date" value={from} max={to || undefined} onChange={event => { setFrom(event.target.value); setPreset("custom"); }} /></FormField>
    <FormField label="To" htmlFor={`${id}-to`}><Input id={`${id}-to`} type="date" value={to} min={from || undefined} onChange={event => { setTo(event.target.value); setPreset("custom"); }} /></FormField>
    {error && <FeedbackMessage>{error}</FeedbackMessage>}
    <Button type="submit">Apply range</Button>
  </form>;
  return { range, controls, clear, active: Boolean(range.from || range.to) };
}
