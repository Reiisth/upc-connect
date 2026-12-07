"use client";

import { useCallback, useEffect, useId, useState, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "@/components/ui/intent-link";
import { ContextBackLink } from "@/components/ui/context-back-link";
import { ArrowLeft, Building2, ChevronDown, LogOut, PanelLeft } from "lucide-react";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import { PortalHeadingContext, PortalNavigationContext, type PortalHeading } from "@/components/portal-heading";
import { PortalBranchContext } from "@/components/portal-branch-context";
import { portalBranchSwitchUrl, portalRouteHeading, type PortalBranchOption } from "@/lib/portal-branch";
import type { PortalUserContext } from "@/lib/portal-user-context";
import { logoutPortal, selectPortalBranch } from "./actions";

const sidebarModes = {
  expanded: "Expanded",
  collapsed: "Collapsed",
  hover: "Expand on hover",
} as const;
type SidebarMode = keyof typeof sidebarModes;

function isSidebarMode(value: string | null): value is SidebarMode {
  return value === "expanded" || value === "collapsed" || value === "hover";
}

function LogoutMenuItem() {
  const { pending } = useFormStatus();
  return (
    <DropdownMenuItem asChild disabled={pending} onSelect={event => event.preventDefault()}>
      <button type="submit" data-destructive className="w-full text-left" disabled={pending} aria-busy={pending || undefined}>
        <LogOut aria-hidden="true" />
        {pending ? "Signing out..." : "Log out"}
      </button>
    </DropdownMenuItem>
  );
}

export default function PortalFrame({userId,identity,branches,branchId,desktopNavigation,mobileNavigation,children}:{
  userId:string;identity:PortalUserContext;branches:readonly PortalBranchOption[];branchId:string|null;
  desktopNavigation:ReactNode;mobileNavigation:ReactNode;children:ReactNode;
}) {
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>("expanded");
  const [sidebarMenuOpen, setSidebarMenuOpen] = useState(false);
  const [pending,startTransition]=useTransition();
  const [error,setError]=useState("");
  const pathname=usePathname(),router=useRouter(),id=useId();
  const memberOnly = identity.roles.length === 1 && identity.roles[0].key === "member";
  const [heading, setHeading] = useState<PortalHeading | null>(null);
  const [destination, setDestination] = useState<{ pathname: string; from: string } | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const displayedPath = destination?.from === pathname ? destination.pathname : pathname;
  const currentHeading = heading?.pathname === displayedPath ? heading : null;
  const displayedHeading = currentHeading ?? portalRouteHeading(displayedPath);
  const reportDestination = useCallback((nextPathname: string) => {
    const next = { pathname: nextPathname, from: window.location.pathname };
    if (next.pathname !== next.from) setDestination(next);
    return () => setDestination(previous => previous === next ? null : previous);
  }, []);
  const registerHeading = useCallback((next: PortalHeading) => {
    setHeading(next);
    return () => setHeading(previous => previous === next ? null : previous);
  }, []);
  const storageKey=`upc-sidebar:${userId}`;
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 0);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      setSidebarMode(isSidebarMode(stored) ? stored : "expanded");
    } catch {
      setSidebarMode("expanded");
    }
  }, [storageKey]);

  function chooseSidebarMode(value: string) {
    if (!isSidebarMode(value)) return;
    setSidebarMode(value);
    try { localStorage.setItem(storageKey, value); } catch {}
  }

  function changeBranch(value:string){
    setError("");startTransition(async()=>{
      try{
        const result=await selectPortalBranch(value);
        if(result.error){setError(result.error);return;}
        // The cookie-setting Server Action already returns the updated page.
        // Navigate again only when legacy branch/pagination parameters need
        // removing; refreshing here would run the dashboard a second time.
        const current = new URL(window.location.href);
        const next = portalBranchSwitchUrl(current.href);
        if (next !== current.pathname + current.search) {
          startTransition(() => router.replace(next,{scroll:false}));
        }
      }catch{setError("Unable to change branch. Try again.");}
    });
  }
  function renderBranchSelector(selectId: string) {
    return <Select id={selectId} aria-label="Current branch throughout the portal" value={branchId ?? "all"}
      disabled={pending || !branches.length} onChange={event => changeBranch(event.target.value)}
      title={branchId ? branches.find(branch => branch.id === branchId)?.name : "All branches"}
      className="h-9 min-h-9 w-full px-2 py-2 text-sm md:w-36 lg:w-40">
      <option value="all">All branches</option>
      {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}{branch.isActive ? "" : " (inactive)"}</option>)}
    </Select>;
  }

  return <PortalHeadingContext.Provider value={registerHeading}>
  <PortalNavigationContext.Provider value={reportDestination}>
  <PortalBranchContext.Provider value={{branchId,branches}}>
    <div className="portal-chrome min-h-screen bg-[#EEF3FB] md:flex" data-contained-activity={pathname === "/portal/administration/logs" || undefined}>
      <div className="portal-sidebar-slot sticky top-0 z-50 hidden h-dvh shrink-0 md:block" data-sidebar-mode={sidebarMode} data-menu-open={sidebarMenuOpen || undefined}>
        <aside id={`${id}-sidebar`} className="portal-sidebar portal-sidebar-glow flex h-full flex-col border-r border-slate-200 bg-white">
          <Link href="/portal" aria-label="UPC Connect home" className="portal-sidebar-home flex h-16 shrink-0 items-center gap-1.5 border-b border-slate-200 px-4">
            <Image src="/upc-logo.webp" alt="" width={56} height={56} priority className="shrink-0" />
            <span className="portal-sidebar-brand flex min-w-0 flex-col gap-0"><span className="block whitespace-nowrap font-heading text-xl font-semibold leading-none text-[#203264]">UPC CONNECT</span><span className="block text-sm leading-none text-slate-500">Unified Portal</span></span>
          </Link>
          {desktopNavigation}
          <div className="shrink-0 border-t border-slate-200 p-3">
            <DropdownMenu open={sidebarMenuOpen} onOpenChange={setSidebarMenuOpen}>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon"
                  aria-label={`Sidebar display: ${sidebarModes[sidebarMode]}`}>
                  <PanelLeft aria-hidden="true" />
                    </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-48">
                  <DropdownMenuRadioGroup value={sidebarMode} onValueChange={chooseSidebarMode}>
                  {Object.entries(sidebarModes).map(([mode, label]) =>
                    <DropdownMenuRadioItem key={mode} value={mode}>{label}</DropdownMenuRadioItem>
                  )}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </aside>
      </div>
      <div className="portal-content-column min-w-0 flex-1">
        <header data-scrolled={scrolled || undefined} className="portal-topbar portal-topbar-glow sticky top-0 z-40 border-b border-slate-200 bg-white/95 px-3 pb-2.5 backdrop-blur-md md:px-5 md:py-0">
          <div className="portal-topbar-grid grid items-center gap-x-2 gap-y-1 md:min-h-[63px] md:gap-x-3">
            <div className="contents md:flex md:min-w-0 md:items-center md:gap-2">
              <div className="col-start-1 row-start-1 justify-self-start md:contents">
                {displayedHeading.backHref && <Button asChild variant="ghost" size="icon" className="portal-topbar-back size-11 shrink-0 [&_svg]:size-[22px] md:size-9">
                  <ContextBackLink href={displayedHeading.backHref} label={displayedHeading.backLabel} aria-label={displayedHeading.backLabel}>
                    <span className="flex size-9 items-center justify-center rounded-full bg-[#EEF3FB] text-[#365FA6] md:contents md:text-inherit">
                      <ArrowLeft aria-hidden="true" />
                    </span>
                  </ContextBackLink>
                </Button>}
              </div>
              <div className="col-start-2 row-start-1 flex min-w-0 items-center justify-center gap-1 md:justify-start">
                <Link href="/portal" aria-label="UPC Connect home" className="flex size-6 shrink-0 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6] md:hidden">
                  <Image src="/upc-logo.webp" alt="" width={24} height={24} priority />
                </Link>
                <p key={`${displayedPath}:${displayedHeading.title}`} aria-hidden={currentHeading ? true : undefined} className="portal-topbar-title min-w-0 text-center font-body text-lg font-semibold leading-tight text-[#203264] [overflow-wrap:anywhere] md:text-left md:text-2xl">
                  {displayedHeading.title}
                </p>
              </div>
            </div>
            {!memberOnly && <div className="col-start-2 row-start-1 hidden w-full min-w-0 items-center gap-2 md:flex">
              <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600" htmlFor={`${id}-branch`}><Building2 className="size-3 text-[#365FA6] md:size-4" aria-hidden="true" /><span className="sr-only lg:not-sr-only">Branch</span></label>
              {renderBranchSelector(`${id}-branch`)}
            </div>}
            <DropdownMenu modal={false}><DropdownMenuTrigger asChild><button type="button" className="group col-start-3 row-start-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 justify-self-end rounded-full px-1 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6] xl:max-w-64 xl:justify-start xl:px-2 xl:hover:bg-[#EEF3FB] xl:data-[state=open]:bg-[#EEF3FB]" aria-label={`Account menu for ${identity.displayName}`}>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#365FA6] text-white transition-colors group-hover:bg-[#203264] group-data-[state=open]:bg-[#203264]">
                <svg className="size-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="7.5" r="4" />
                  <path d="M4 19a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6 1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19Z" />
                </svg>
              </span>
              <span className="hidden min-w-0 xl:block"><span className="block truncate text-sm font-semibold text-[#203264]">{identity.displayName}</span><span className="block truncate text-xs text-slate-500">{identity.roles[0]?.displayName??"Account"}{identity.roles.length>1?` +${identity.roles.length-1}`:""}</span></span><ChevronDown className="hidden h-4 w-4 shrink-0 text-slate-500 xl:block" aria-hidden="true"/>
            </button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64" onInteractOutside={event => {
                const listbox = event.target instanceof Element ? event.target.closest('[role="listbox"]') : null;
                if (listbox && listbox.id === document.getElementById(`${id}-mobile-branch`)?.getAttribute("aria-controls")) {
                  event.preventDefault();
                }
              }}>
                <DropdownMenuLabel className="break-words">{identity.displayName}</DropdownMenuLabel>
                <div className="space-y-1 px-2 pb-2 text-xs text-slate-600">{identity.roles.map(role=><p key={role.key}>{role.displayName}</p>)}</div>
                {!memberOnly && <div className="md:hidden" onKeyDown={event => {
                  if (event.key !== "Escape") event.stopPropagation();
                }}>
                  <DropdownMenuSeparator />
                  <div className="flex items-center gap-2 px-2 py-2">
                    <label htmlFor={`${id}-mobile-branch`} className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Building2 className="size-4 text-[#365FA6]" aria-hidden="true" />Branch
                    </label>
                    {renderBranchSelector(`${id}-mobile-branch`)}
                  </div>
                </div>}
                <DropdownMenuSeparator/><DropdownMenuItem asChild><Link href="/portal/account">My Account</Link></DropdownMenuItem>
                <form action={logoutPortal}><LogoutMenuItem /></form>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        </header>
        <main id="main-content" tabIndex={-1} className="portal-main relative isolate min-w-0 md:pb-0">
          {pending && <LoadingOverlay page title="Switching branch..." description="Loading information for the selected branch. Please wait." />}
          <div key={branchId??"all"} aria-busy={pending||undefined} inert={pending} className="portal-page-padding relative z-0 p-[var(--portal-page-inset)] [--portal-page-inset:0.75rem] sm:[--portal-page-inset:1rem] lg:[--portal-page-inset:1.25rem]">{children}</div>
        </main>
      </div>
      {mobileNavigation}
    </div>
  </PortalBranchContext.Provider>
  </PortalNavigationContext.Provider>
  </PortalHeadingContext.Provider>;
}
