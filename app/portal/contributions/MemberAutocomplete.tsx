"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ContributionMemberOption } from "./types";

export default function MemberAutocomplete({members,value,onChange,branchId,id="contribution-member",showContext=true,name="member_id",disabled=!branchId,trailingAction,onQueryChange,resultsMessage}:{
 members:ContributionMemberOption[];value:string;onChange:(id:string)=>void;branchId?:string;id?:string;showContext?:boolean;name?:string;disabled?:boolean;trailingAction?:ReactNode;
 onQueryChange?:(query:string)=>void;
 resultsMessage?:string;
}) {
 const selected=members.find(member=>member.id===value);
 const [query,setQuery]=useState(selected?.fullName??"");
 const [open,setOpen]=useState(false);
 const [active,setActive]=useState(0);
 const input=useRef<HTMLInputElement>(null);
 const results=useRef<HTMLUListElement>(null);
 const selectedName=selected?.fullName;
 useEffect(()=>{if(selectedName){setQuery(selectedName);input.current?.setCustomValidity("");}},[selectedName]);
 const term=query.trim().toLocaleLowerCase();
 const matches=onQueryChange ? members : members.filter(member=>!term||member.fullName.toLocaleLowerCase().includes(term));
 const options=matches.slice(0,10);
 useEffect(()=>{
  const list=results.current;
  const option=list?.children[active] as HTMLElement | undefined;
  if(!open || !list || !option) return;
  if(option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
  else if(option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
   list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
  }
 },[active,open,query]);
 function select(member:ContributionMemberOption){
  setQuery(member.fullName);onChange(member.id);setOpen(false);
  input.current?.setCustomValidity("");
 }
 function context(member:ContributionMemberOption){
  return `${member.homeBranchName??"Home branch unknown"}${member.churchBranchId&&member.churchBranchId!==branchId?" · Visiting Member":""}${member.isArchived?" · Archived (historical)":""}`;
 }
 const expanded=open&&!disabled;
 return <div>
  <input type="hidden" name={name} value={value} disabled={disabled}/>
  <div className="ui-attached-search min-h-11 md:min-h-9" data-expanded={expanded}>
  <div className="ui-attached-search-surface">
  <div className="relative">
   <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
  <Input ref={input} id={id} role="combobox" aria-autocomplete="list"
   aria-expanded={expanded} aria-controls={expanded ? `${id}-options` : undefined}
   aria-activedescendant={open&&options[active]?`${id}-option-${active}`:undefined}
   aria-describedby={selected&&showContext?`${id}-context`:undefined}
   className={cn("pl-9", trailingAction && "pr-9")} value={query} placeholder="Search member names" autoComplete="off" required disabled={disabled}
   onFocus={()=>{setOpen(true);setActive(0);}}
   onBlur={()=>setOpen(false)}
   onChange={event=>{setQuery(event.target.value);onChange("");onQueryChange?.(event.target.value);setOpen(true);setActive(0);event.target.setCustomValidity(event.target.value?"Choose a Member from the suggestions.":"");}}
   onKeyDown={event=>{
    if(event.key==="ArrowDown"||event.key==="ArrowUp"){
     event.preventDefault();setOpen(true);
     setActive(index=>!open?0:Math.max(0,Math.min(options.length-1,index+(event.key==="ArrowDown"?1:-1))));
    }else if(event.key==="Enter"&&open&&options[active]){event.preventDefault();select(options[active]);}
    else if(event.key==="Escape"){event.preventDefault();setOpen(false);}
   }}/>
   {trailingAction && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailingAction}</div>}
  </div>
  {expanded&&<div className="border-t border-slate-200">
   <ul ref={results} id={`${id}-options`} role="listbox" aria-label="Matching Members" className="relative max-h-64 overflow-y-auto p-1 [scrollbar-gutter:stable]">
    {options.map((member,index)=><li key={member.id} role="presentation"><button type="button" role="option" id={`${id}-option-${index}`} tabIndex={-1} aria-selected={active===index}
     className={`block min-h-11 w-full rounded-lg px-3 py-3 text-left text-sm hover:bg-[#EEF3FB] ${active===index?"bg-[#EEF3FB]":""}`}
     onPointerDown={event=>event.preventDefault()} onMouseEnter={()=>setActive(index)} onClick={()=>select(member)}>
     <span className="block font-medium text-slate-900">{member.fullName}</span>{showContext&&<span className="block text-xs text-slate-500">{context(member)}</span>}
    </button></li>)}
   </ul>
   {!options.length&&<p role="status" className="px-3 py-3 text-sm text-slate-500">{resultsMessage ?? "No matching Members."}</p>}
   {matches.length>10&&<p className="border-t px-3 py-2 text-xs text-slate-500">Type more to narrow the results.</p>}
  </div>}
  </div>
  </div>
  {selected&&showContext&&<p id={`${id}-context`} className="mt-1 text-xs text-slate-500">{context(selected)}</p>}
 </div>;
}
