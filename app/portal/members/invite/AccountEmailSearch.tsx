"use client";

import { Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function AccountEmailSearch({ emails, value, onChange, disabled }: {
  emails: string[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const list = useRef<HTMLUListElement>(null);
  const term = value.trim().toLowerCase();
  const matches = term ? emails.filter(email => email.toLowerCase().includes(term)).slice(0, 8) : [];
  const expanded = open && !disabled && matches.length > 0;

  useEffect(() => {
    const panel = list.current;
    const option = panel?.children[active] as HTMLElement | undefined;
    if (!panel || !option) return;
    if (option.offsetTop < panel.scrollTop) panel.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > panel.scrollTop + panel.clientHeight) {
      panel.scrollTop = option.offsetTop + option.offsetHeight - panel.clientHeight;
    }
  }, [active, expanded]);

  function choose(email: string) {
    onChange(email);
    setOpen(false);
    setActive(-1);
  }

  return <div className="ui-attached-search min-h-11 md:min-h-9" data-expanded={expanded}>
    <div className="ui-attached-search-surface">
    <div className="relative">
    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
    <Input id="connection-email" name="email" type="email" role="combobox" aria-autocomplete="list"
      aria-expanded={expanded} aria-controls={expanded ? id : undefined}
      aria-activedescendant={expanded && active >= 0 ? `${id}-${active}` : undefined}
      className="pl-9"
      value={value} placeholder="Search or enter an email" autoComplete="off" required disabled={disabled}
      onFocus={() => setOpen(true)} onBlur={() => { setOpen(false); setActive(-1); }}
      onChange={event => { onChange(event.target.value); setOpen(true); setActive(-1); }}
      onKeyDown={event => {
        if (event.key === "Escape" && expanded) {
          event.preventDefault();
          setOpen(false);
          setActive(-1);
        } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && matches.length) {
          event.preventDefault();
          setOpen(true);
          setActive(index => index < 0
            ? event.key === "ArrowDown" ? 0 : matches.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
        } else if (event.key === "Enter" && expanded && matches[active]) {
          event.preventDefault();
          choose(matches[active]);
        }
      }} />
    </div>
    {expanded && <ul ref={list} id={id} role="listbox" aria-label="Matching account emails"
      className="relative max-h-56 overflow-y-auto border-t border-slate-200 p-1 [scrollbar-gutter:stable]">
      {matches.map((email, index) => <li key={email} id={`${id}-${index}`} role="option" aria-selected={index === active}>
        <button type="button" tabIndex={-1} onMouseDown={event => event.preventDefault()} onClick={() => choose(email)}
          className={cn("min-h-9 w-full break-all rounded-xl px-2.5 py-1.5 text-left text-sm text-[#203264] hover:bg-[#EEF3FB]/75", index === active && "bg-[#EEF3FB]/75")}>{email}</button>
      </li>)}
    </ul>}
    </div>
  </div>;
}
