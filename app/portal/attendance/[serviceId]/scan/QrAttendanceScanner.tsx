"use client";

import {
  AlertCircle,
  Camera,
  CalendarDays,
  MapPin,
  LoaderCircle,
  Pencil,
  QrCode,
  RefreshCw,
  UsersRound,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { BranchCard } from "@/components/ui/branch-card";
import { Card, CardContent, CardTitle, standardCardPadding } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Dialog } from "@/components/ui/dialog";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Select } from "@/components/ui/select";
import { Tooltip } from "@/components/ui/tooltip";

import { recordQrAttendance } from "../../actions";
import {
  formatAttendanceStatus,
  type QrAttendanceResult,
  type PresentMember,
} from "../../types";

type QrAttendanceScannerProps = {
  serviceId: string;
  initialPresent?: PresentMember[];
  serviceName?: string;
  serviceType?: string;
  serviceDate?: string;
  branchName?: string;
  weekday?: string;
  startsAt?: number;
  manualEntry?: ReactNode;
};

type ScannerState =
  | "starting"
  | "ready"
  | "processing"
  | "error"
  | "unavailable";

type ScannerControls = {
  stop: () => void;
};

const checkInTime = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", timeStyle: "short" });
const emptyPresent: PresentMember[] = [];

export default function QrAttendanceScanner({
  serviceId, initialPresent = emptyPresent, serviceName, serviceType, serviceDate, branchName, weekday, startsAt, manualEntry,
}: QrAttendanceScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerControlsRef = useRef<ScannerControls | null>(null);
  const processingRef = useRef(false);
  const cameraReadyRef = useRef(false);
  const resultTimerRef = useRef<number | null>(null);
  const submitQrValueRef = useRef<(value: string) => void>(() => {});
  const [scannerState, setScannerState] =
    useState<ScannerState>("starting");
  const [cameraMessage, setCameraMessage] = useState<string | null>(
    null,
  );
  const [result, setResult] = useState<QrAttendanceResult | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    null,
  );
  const [present, setPresent] = useState(initialPresent);
  useEffect(() => setPresent(initialPresent), [initialPresent]);
  const lastScanRef=useRef({value:"",time:0});
  const mountedRef=useRef(true);
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [cameraId, setCameraId] = useState("");
  const [activeCameraId, setActiveCameraId] = useState("");
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [mirrored, setMirrored] = useState(false);
  const cameraSelectId = useId();
  const [manualOpen, setManualOpen] = useState(false);
  const manualTitle = useId();
  const { soundEnabled, enableSound, playSound } = useScanSound();

  async function submitQrValue(value: string) {
    if (processingRef.current || manualOpen) return;

    const normalizedValue = value.trim();

    if (!normalizedValue) return;
    if(lastScanRef.current.value===normalizedValue && Date.now()-lastScanRef.current.time<4000)return;
    lastScanRef.current={value:normalizedValue,time:Date.now()};

    processingRef.current = true;
    setScannerState("processing");
    setResult(null);
    setErrorMessage(null);

    if (resultTimerRef.current !== null) {
      window.clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }

    try {
      const nextResult = await recordQrAttendance(
        serviceId,
        normalizedValue,
      );

      if(!mountedRef.current)return;
      setResult(nextResult);
      playSound(nextResult.outcome === "recorded");
      if (nextResult.outcome === "recorded") {
        const recordId = nextResult.recordId ?? nextResult.checkInTime;
        setPresent(rows => [{
          recordId, memberName: nextResult.memberName, method: "qr", checkInTime: nextResult.checkInTime,
          visitingMember: nextResult.visitingMember ?? false, homeBranchName: nextResult.homeBranchName ?? "Home branch unknown",
        }, ...rows.filter(row => row.recordId !== recordId)]);
      }
    } catch (error) {
      if(!mountedRef.current)return;
      playSound(false);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The QR attendance scan could not be completed.",
      );
    } finally {
      processingRef.current=false;
      if(!mountedRef.current)return;
      setScannerState(cameraReadyRef.current?"ready":"error");
      resultTimerRef.current = window.setTimeout(() => {
        processingRef.current = false;
        setResult(null);
        setErrorMessage(null);
        setScannerState(
          cameraReadyRef.current ? "ready" : "error",
        );
      }, 2800);
    }
  }

  submitQrValueRef.current = submitQrValue;

  useEffect(() => {
    let disposed = false;
    const video = videoRef.current;
    const mediaDevices = navigator.mediaDevices;

    cameraReadyRef.current = false;
    setScannerState("starting");
    setCameraMessage(null);

    async function refreshCameras() {
      try {
        const devices = await mediaDevices?.enumerateDevices();
        if (!disposed && devices) setCameras(devices.filter(device => device.kind === "videoinput" && device.deviceId));
      } catch {
        // The current camera can still scan if the browser cannot list devices.
      }
    }

    const stopScanner = () => {
      scannerControlsRef.current?.stop();
      scannerControlsRef.current = null;

      if (video) {
        video.pause();
        video.srcObject = null;
      }
    };

    const startCamera = async () => {
      const video = videoRef.current;

      if (!video) return;

      if (
        !window.isSecureContext &&
        !isLocalDevelopmentHost(window.location.hostname)
      ) {
        setScannerState("unavailable");
        setCameraMessage(
          "Camera access requires HTTPS. localhost is normally allowed, but a LAN IP development URL may not be treated as secure by the browser.",
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setScannerState("unavailable");
        setCameraMessage(
          "This browser does not provide camera access. Open this page in a camera-capable browser.",
        );
        return;
      }

      try {
        const { BrowserQRCodeReader } = await import(
          "@zxing/browser"
        );

        if (disposed) {
          return;
        }

        // The effect owns the single reader instance. Stopping stale
        // controls prevents retries or route transitions from leaving two
        // camera readers active at once.
        stopScanner();

        const reader = new BrowserQRCodeReader();
        const controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: cameraId ? { deviceId: { exact: cameraId } } : {
              facingMode: { ideal: window.matchMedia("(pointer: coarse)").matches ? "environment" : "user" },
            },
          },
          video,
          (scanResult) => {
            if (
              disposed ||
              processingRef.current ||
              !scanResult
            ) {
              return;
            }

            void submitQrValueRef.current(scanResult.getText());
          },
        );

        if (disposed) {
          controls.stop();
          return;
        }

        scannerControlsRef.current = controls;
        const stream = video.srcObject;
        setActiveCameraId(stream instanceof MediaStream ? stream.getVideoTracks()[0]?.getSettings().deviceId ?? "" : "");
        void refreshCameras();
        cameraReadyRef.current = true;
        setScannerState("ready");
        setCameraMessage(
          "Point the camera at a member attendance QR code.",
        );
      } catch (error) {
        if (disposed) return;

        setScannerState("error");
        setCameraMessage(getCameraErrorMessage(error));
        stopScanner();
      }
    };

    void startCamera();
    mediaDevices?.addEventListener("devicechange", refreshCameras);

    return () => {
      disposed = true;
      cameraReadyRef.current = false;
      mediaDevices?.removeEventListener("devicechange", refreshCameras);
      stopScanner();
    };
  }, [cameraAttempt, cameraId, serviceId]);

  useEffect(() => {
    mountedRef.current=true;
    return () => {
      mountedRef.current=false;
      if (resultTimerRef.current !== null) {
        window.clearTimeout(resultTimerRef.current);
      }
    };
  }, []);

  const cameraStatus = getScannerStatus(scannerState);
  const activeCamera = cameras.find(device => device.deviceId === activeCameraId);
  const welcoming = result?.outcome === "recorded";
  const scanFeedback = welcoming ? "success" : errorMessage ? "failed" : result?.outcome === "duplicate" ? "duplicate"
    : scannerState === "ready" ? "ready" : undefined;
  const history = welcoming ? present.filter(row => row.recordId !== (result.recordId ?? result.checkInTime)) : present;
  const hasHistory = history.length > 0;
  const historyViewport = useRef<HTMLDivElement>(null);
  const [historyEdges, setHistoryEdges] = useState({ above: false, below: false });

  useLayoutEffect(() => {
    const viewport = historyViewport.current;
    if (!hasHistory || !viewport) return;
    const update = () => {
      const above = viewport.scrollTop > 1;
      const below = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop > 1;
      setHistoryEdges(previous => previous.above === above && previous.below === below ? previous : { above, below });
    };
    update();
    viewport.addEventListener("scroll", update, { passive: true });
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    resize?.observe(viewport);
    if (viewport.firstElementChild) resize?.observe(viewport.firstElementChild);
    return () => {
      viewport.removeEventListener("scroll", update);
      resize?.disconnect();
    };
  }, [hasHistory]);
  return <section aria-label="Member QR scanner" className="grid gap-3 lg:h-[calc(100dvh-64px-var(--portal-page-inset,1.25rem)-var(--portal-page-inset,1.25rem))] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
    <div className="lg:col-span-2"><BranchCard context={<div className="flex min-w-0 flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <CalendarDays aria-hidden="true" className="size-7 shrink-0 text-[#365FA6] sm:size-8" />
        <div className="min-w-0">
          <h2 className="line-clamp-2 break-words font-body text-2xl font-semibold leading-tight tracking-tight text-[#203264] sm:text-3xl lg:text-4xl">{serviceName || "Attendance"}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
            {branchName && <p className="flex items-center gap-1.5"><MapPin aria-hidden="true" className="size-4 shrink-0" />{branchName}</p>}
            {serviceType && <p>{serviceType}</p>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-600 lg:ml-auto">
        {serviceDate && <p>{weekday ? `${weekday}, ${serviceDate}` : serviceDate}</p>}
        {startsAt !== undefined && <div className="flex items-center gap-2">
          <span className="font-medium">Elapsed</span>
          <ElapsedTime start={startsAt} />
        </div>}
      </div>
    </div>} /></div>
    <Card className="lg:min-h-0"><CardContent className={`space-y-3 lg:grid lg:h-full lg:min-h-0 lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:gap-3 lg:space-y-0 ${standardCardPadding}`}>
    <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <CardTitle className="flex items-center gap-2"><Camera className="size-4 text-[#365FA6]" aria-hidden="true" /><h2>Scan Member QR Code</h2></CardTitle>
      <div className="flex flex-wrap items-center gap-2">
        {!soundEnabled && <Button type="button" variant="ghost" size="sm" onClick={enableSound}>
          <Volume2 aria-hidden="true" />Enable sound
        </Button>}
        <StatusBadge variant={cameraStatus.variant}>{cameraStatus.label}</StatusBadge>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={cameraSelectId} className="sr-only">Camera source</label>
      <div className="min-w-0 flex-1">
        <Select id={cameraSelectId} value={cameraId || "automatic"}
          disabled={scannerState === "starting" || scannerState === "processing"}
          onChange={event => setCameraId(event.target.value === "automatic" ? "" : event.target.value)}>
          <option value="automatic">{activeCamera?.label ? `Automatic · ${activeCamera.label}` : "Automatic camera"}</option>
          {cameras.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>)}
          {cameraId && !cameras.some(device => device.deviceId === cameraId) && <option value={cameraId}>Unavailable camera</option>}
        </Select>
      </div>
      <Button type="button" variant={mirrored ? "secondary" : "outline"} size="sm" aria-pressed={mirrored}
        onClick={() => setMirrored(value => !value)}>Mirror preview</Button>
    </div>
    </div>
    <div className="flex w-full min-h-0 items-center justify-center lg:[container-type:size]">
    <div className="relative aspect-square w-full max-w-md overflow-hidden rounded-2xl bg-slate-950 transition-shadow motion-reduce:transition-none lg:size-[min(100cqw,100cqh,32rem)] lg:max-w-none"
      data-scanner-frame data-scan-feedback={scanFeedback}>
      <video key={cameraId} ref={videoRef} muted autoPlay playsInline className={`h-full w-full object-cover ${mirrored ? "-scale-x-100" : ""}`} aria-label="Attendance QR camera" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-[18%] rounded-xl border border-white/30">
       {["left-0 top-0 border-l-4 border-t-4 rounded-tl-xl","right-0 top-0 border-r-4 border-t-4 rounded-tr-xl","left-0 bottom-0 border-l-4 border-b-4 rounded-bl-xl","right-0 bottom-0 border-r-4 border-b-4 rounded-br-xl"].map(c=><span key={c} className={`absolute h-10 w-10 border-primary ${c}`} />)}
      </div>
      {(scannerState==="starting"||scannerState==="error"||scannerState==="unavailable")&&<div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/85 px-5 text-center text-white"><Camera className="h-10 w-10"/><p className="text-base font-semibold sm:text-lg">{scannerState==="starting"?"Starting camera...":"Camera access is required to scan Member QR codes."}</p>{cameraMessage&&<p className="text-base text-slate-200">{cameraMessage}</p>}{scannerState!=="starting"&&<Button variant="outline" className="text-slate-900" onClick={()=>setCameraAttempt(n=>n+1)}><RefreshCw/>Retry camera</Button>}</div>}
    </div>
    </div>
    {manualEntry && <Button type="button" variant="outline" size="sm" className="w-full lg:w-auto" disabled={scannerState === "processing"} onClick={() => setManualOpen(true)}>
      <Pencil aria-hidden="true" />Record attendance manually
    </Button>}
    </CardContent></Card>
    <Card className="lg:min-h-0"><CardContent className={`flex flex-col gap-3 lg:h-full lg:min-h-0 lg:overflow-hidden ${standardCardPadding}`}>
      <div aria-live="polite" aria-atomic="true" className="shrink-0 rounded-2xl border border-[#E5EEFC] bg-[#EEF3FB] p-4">
        {scannerState === "processing" ? <div role="status" className="flex items-center gap-3 py-1 text-base font-semibold text-[#203264] sm:text-lg">
          <LoaderCircle className="size-5 shrink-0 text-[#365FA6] motion-safe:animate-spin" aria-hidden="true" />
          Checking attendance…
        </div> : welcoming ? <div className="flex items-center gap-3">
          <span aria-hidden="true"><MemberAvatar name={result.memberName} status={undefined} showStatus={false} className="size-11 bg-white text-base" /></span>
          <div className="min-w-0">
            <p className="text-xl font-semibold text-[#365FA6] sm:text-2xl">Welcome!</p>
            <p className="line-clamp-2 break-words font-body text-2xl font-semibold leading-tight text-[#203264] sm:text-3xl">{result.memberName}</p>
          </div>
        </div> : result?.outcome === "duplicate"
          ? <p className="text-base font-medium text-amber-900 sm:text-lg">{result.memberName} already has attendance recorded as {formatAttendanceStatus(result.attendanceStatus)}.</p>
          : errorMessage ? <div role="alert" className="flex items-start gap-2 text-base font-semibold text-red-900 sm:text-lg"><AlertCircle className="mt-0.5 size-6 shrink-0" aria-hidden="true" />{errorMessage}</div>
          : <div>
            <p className="text-xl font-semibold text-[#203264] sm:text-2xl">Welcome!</p>
            <p className="mt-1 text-base text-slate-600 sm:text-lg">Scan your member QR code to check in.</p>
          </div>}
      </div>
      <section aria-label="Present members" className="flex min-h-0 flex-1 flex-col">
        <CardTitle className="flex items-center gap-2 border-b border-slate-200 pb-2"><UsersRound className="size-4 text-[#365FA6]" aria-hidden="true" /><h3>Present Members</h3></CardTitle>
        {hasHistory ? <div className="relative -mx-4 flex min-h-0 flex-col sm:-mx-5 lg:flex-1">
          <div ref={historyViewport} tabIndex={0} role="region" aria-label="Present member list"
            className="max-h-96 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary lg:max-h-none lg:flex-1 [&::-webkit-scrollbar]:hidden"
            style={historyEdges.below ? { maskImage: "linear-gradient(to bottom, black calc(100% - 2.75rem), transparent)" } : undefined}>
          <ul className="divide-y divide-slate-100 px-4 sm:px-5">
          {history.map(row => <li key={row.recordId} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-2 sm:gap-3">
            <span aria-hidden="true"><MemberAvatar name={row.memberName} status={undefined} showStatus={false} className="size-8 text-xs" /></span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="min-w-0 break-words text-sm font-medium text-slate-900">{row.memberName}</p>
                {row.method === "qr" && <Tooltip label="Recorded by QR scan" content="Recorded by QR scan"><QrCode className="size-3 shrink-0 text-[#365FA6]" aria-hidden="true" /></Tooltip>}
                {row.method === "manual" && <Tooltip label="Recorded manually" content="Recorded manually"><Pencil className="size-3 shrink-0 text-[#365FA6]" aria-hidden="true" /></Tooltip>}
              </div>
              {row.visitingMember && <p className="mt-0.5 text-xs font-medium text-[#365FA6]">Visiting Member · {row.homeBranchName}</p>}
              {row.visitor && <p className="mt-0.5 text-xs text-slate-600">Visitor</p>}
            </div>
            <span className="whitespace-nowrap text-right text-base font-semibold tabular-nums text-[#203264] sm:text-lg">
              <span className="sr-only">Time in </span>
              {row.checkInTime ? <time dateTime={row.checkInTime}>{checkInTime.format(new Date(row.checkInTime))}</time> : "—"}
            </span>
          </li>)}
          </ul>
          </div>
          {historyEdges.above && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-slate-300/45 to-transparent" />}
        </div> : <p className="pt-2 text-sm text-slate-500">No present members recorded yet.</p>}
      </section>
    </CardContent></Card>
    <Dialog open={manualOpen} onClose={() => setManualOpen(false)} labelledBy={manualTitle} className="max-w-3xl overflow-visible">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={manualTitle} className="text-lg font-semibold text-[#203264]">Manual Attendance Record</h2>
        <Button type="button" variant="ghost" size="icon" aria-label="Close manual attendance"
          className="!size-6 !min-h-0 !min-w-0 !rounded-full !p-0" onClick={() => setManualOpen(false)}>
          <X aria-hidden="true" className="!size-3.5" />
        </Button>
      </div>
      {manualEntry}
    </Dialog>
  </section>;
}

function useScanSound() {
  const audio = useRef<AudioContext | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);

  function enableSound() {
    try {
      if (!window.AudioContext) return;
      const context = audio.current ?? (audio.current = new AudioContext());
      void context.resume().then(() => {
        if (audio.current === context) setSoundEnabled(context.state === "running");
      }, () => {});
    } catch {
      // Scan results remain visible when browser audio is unavailable.
    }
  }

  useEffect(() => {
    window.addEventListener("pointerdown", enableSound, { once: true });
    window.addEventListener("keydown", enableSound, { once: true });
    return () => {
      window.removeEventListener("pointerdown", enableSound);
      window.removeEventListener("keydown", enableSound);
      const context = audio.current;
      audio.current = null;
      if (context && context.state !== "closed") void context.close().catch(() => {});
    };
  }, []);

  function playSound(success: boolean) {
    const context = audio.current;
    if (!context || context.state !== "running") return;
    const tones = success ? [660, 880] : [330, 220];
    try {
      tones.forEach((frequency, index) => {
        const start = context.currentTime + index * 0.11;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.12);
      });
    } catch {
      // Audio playback does not affect the result of a scan.
    }
  }
  return { soundEnabled, enableSound, playSound };
}

function ElapsedTime({ start }: { start: number }) {
  const [now, setNow] = useState<number>();
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [start]);
  const seconds = Math.max(0, Math.floor(((now ?? start) - start) / 1_000));
  const elapsed = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
  return <span className="text-lg font-semibold tabular-nums text-[#203264]">{now === undefined ? "—" : elapsed}</span>;
}

function getCameraErrorMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return "Camera permission was denied. Allow camera access in browser settings, then retry.";
    }

    if (error.name === "NotFoundError") {
      return "No camera was found. Connect a camera, then retry.";
    }

    if (error.name === "NotReadableError") {
      return "The camera is in use or unavailable. Close other camera apps, then retry.";
    }

    if (error.name === "OverconstrainedError") {
      return "The preferred camera is unavailable. Check your device and camera permissions.";
    }
  }

  return "The camera could not be started. Check permissions and try again.";
}

function isLocalDevelopmentHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]"
  );
}

function getScannerStatus(state: ScannerState) {
  if (state === "ready") {
    return { label: "Ready to scan", variant: "success" as const };
  }

  if (state === "processing") {
    return { label: "Checking...", variant: "info" as const };
  }

  if (state === "starting") {
    return { label: "Starting camera", variant: "warning" as const };
  }

  return { label: "Camera unavailable", variant: "danger" as const };
}
