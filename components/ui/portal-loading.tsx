"use client";
import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
const loadingMessages = ["Preparing your workspace...", "Loading your church information...", "Getting your pages ready...", "Thank you for your patience!"];
const waitingVerses = [
  { text: "Rest in the LORD, and wait patiently for him.", reference: "Psalm 37:7" },
  { text: "It is good that a man should both hope and quietly wait for the salvation of the Lord.", reference: "Lamentations 3:26" },
];

export function PortalEntryLoading() {
  return <PortalLoading showVerses />;
}

export function PortalLoading({ showVerses = false } = {}) {
  const messageCount = showVerses ? waitingVerses.length : loadingMessages.length;
  const [message, setMessage] = useState(-1);
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const delay = setTimeout(() => { setMessage(0); interval = setInterval(() => setMessage(value => (value + 1) % messageCount), 4000); }, 3000);
    return () => { clearTimeout(delay); if (interval) clearInterval(interval); };
  }, [messageCount]);
  const verse = showVerses ? waitingVerses[message] : undefined;
  return <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-[#EEF3FB] p-6 text-center">
    <span role="status" className="sr-only">Loading portal</span>
    <LoaderCircle aria-hidden="true" className="h-10 w-10 animate-spin text-[#365FA6] motion-reduce:animate-none" />
    <div className="min-h-6 max-w-sm text-sm text-slate-600">
      {verse ? (
        <figure>
          <blockquote><p>&ldquo;{verse.text}&rdquo;</p></blockquote>
          <figcaption className="mt-1 text-xs">{verse.reference} (KJV)</figcaption>
        </figure>
      ) : message >= 0 ? loadingMessages[message] : null}
    </div>
  </div>;
}
