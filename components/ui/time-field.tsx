"use client";

import { Select } from "./select";

const hours = Array.from({ length: 12 }, (_, index) => String(index + 1));
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, "0"));

export function TimeField({ id, name, value, onChange, disabled }: {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [hour24, minute] = value.split(":");
  const hour = hour24 ? String(Number(hour24) % 12 || 12) : "";
  const period = hour24 ? (Number(hour24) >= 12 ? "PM" : "AM") : "";

  function selectTime(hour: string, minute: string, period: string) {
    const hour24 = Number(hour) % 12 + (period === "PM" ? 12 : 0);
    onChange(`${String(hour24).padStart(2, "0")}:${minute}`);
  }

  return <div className="grid min-w-0 grid-cols-3 gap-1.5">
    <input type="hidden" name={name} value={value} disabled={disabled} />
    <Select id={id} title="Hour" value={hour} disabled={disabled}
      onChange={event => {
        const value = event.target.value;
        if (value) selectTime(value, minute || "00", period || "AM");
        else onChange("");
      }}>
      <option value="">Hour</option>
      {hours.map(hour => <option key={hour} value={hour}>{hour}</option>)}
    </Select>
    <Select id={`${id}-minute`} aria-label="Minute" value={minute ?? ""} disabled={disabled || !hour}
      onChange={event => selectTime(hour, event.target.value, period)}>
      <option value="" disabled>Min</option>
      {minutes.map(minute => <option key={minute} value={minute}>{minute}</option>)}
    </Select>
    <Select id={`${id}-period`} aria-label="AM or PM" value={period} disabled={disabled || !hour}
      onChange={event => selectTime(hour, minute, event.target.value)}>
      <option value="" disabled>AM/PM</option>
      <option value="AM">AM</option><option value="PM">PM</option>
    </Select>
  </div>;
}
