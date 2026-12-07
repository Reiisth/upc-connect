import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { CHURCH_FACEBOOK_URL } from "@/lib/facebook-links";
import { getPublicFacebookLivestreamUrl, getPublicLandingPageMessages } from "@/lib/public-site-settings";
import {
  ArrowRight, BarChart3, CalendarDays, ClipboardPen,
  Droplets, HandCoins, Megaphone, ShieldCheck, UsersRound, Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, standardCardPadding } from "@/components/ui/card";

const capabilities = [
  { title: "Member Records", description: "Keep member profiles, branch assignments, and transfer history together.", icon: UsersRound },
  { title: "Services & Attendance", description: "Schedule services, check people in with QR codes, and review attendance.", icon: CalendarDays },
  { title: "Member Care", description: "Review attendance patterns, record follow-ups, and see who needs a check-in.", icon: ClipboardPen },
  { title: "Baptisms", description: "Record and review Water and Holy Ghost baptisms.", icon: Droplets },
  { title: "Contributions", description: "Record giving and review contributions linked to services or entered separately.", icon: HandCoins },
  { title: "Dashboard & Reporting", description: "Review trends across branches and export records for church administration.", icon: BarChart3 },
];

const access = [
  { title: "Members & Families", description: "View the member profiles linked to your account and update personal information where permitted." },
  { title: "Church Teams", description: "Open the services, attendance, care, or records tools assigned to your role." },
  { title: "Church Leaders", description: "Review branch activity, manage access, and report on the areas you oversee." },
];

const copyrightYear = new Intl.DateTimeFormat("en-PH", { year: "numeric", timeZone: "Asia/Manila" }).format(new Date());
const container = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#EEF3FB] text-slate-800">
      <header className="sticky top-0 z-30 landing-sticky-header border-b border-[#DCE7F8] bg-white/95 backdrop-blur">
        <div className={`${container} flex min-h-16 items-center justify-between gap-3`}>
          <Link href="/" className="inline-flex min-w-0 items-center gap-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Image src="/upc-logo.webp" alt="" width={42} height={42} priority className="size-10 shrink-0 object-contain" />
            <span className="whitespace-nowrap font-heading text-base font-semibold text-[#203264] sm:text-lg">UPC CONNECT</span>
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-3 sm:gap-6">
            <Link href="#features" className="hidden text-sm font-medium text-slate-700 hover:text-primary sm:inline-flex">UPC Connect</Link>
            <Button asChild size="sm"><Link href="/login">Sign in <ArrowRight aria-hidden="true" /></Link></Button>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative isolate flex min-h-[calc(100svh-4rem-1px)] flex-col justify-center overflow-hidden border-b border-[#DCE7F8] bg-[#172b56]" aria-labelledby="home-title">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 grid grid-cols-[3fr_2fr]">
            <div className="relative">
              <Image src="/upc-photo-01.jpg" alt="" fill priority sizes="60vw" className="object-cover" />
            </div>
            <div className="relative">
              <Image src="/upc-photo-02.jpg" alt="" fill sizes="40vw" className="object-cover" />
            </div>
            <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(14,31,67,0.91),rgba(19,44,91,0.78)_55%,rgba(27,64,124,0.54)),linear-gradient(0deg,rgba(14,31,67,0.42),transparent_55%)]" />
          </div>
          <Suspense fallback={<ChurchHero />}><LandingPageMessages /></Suspense>
          <div className={`${container} flex flex-wrap gap-3 pb-8 pt-5 sm:pb-10`}>
            <Suspense fallback={null}><LivestreamLink /></Suspense>
            <Button asChild variant="outline">
              <a href={CHURCH_FACEBOOK_URL} target="_blank" rel="noopener noreferrer">
                <FacebookLogo /> UPC Batangas City and Bauan
              </a>
            </Button>
          </div>
        </section>

        <section id="features" className={`${container} scroll-mt-20 py-12 sm:py-16 landing-scroll-reveal`} aria-labelledby="features-title">
          <h2 id="features-title" className="font-radio-canada text-3xl font-semibold tracking-tight text-[#203264]">UPC Connect</h2>
          <p className="mt-2 max-w-2xl text-slate-700">Access linked family profiles or use the tools assigned to your church role.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map(({ title, description, icon: Icon }) => (
              <Card key={title}>
                <CardContent className={`${standardCardPadding} flex h-full items-start gap-3`}>
                  <Icon className="mt-0.5 size-5 shrink-0 text-[#365FA6]" aria-hidden="true" />
                  <div>
                    <h3 className="font-radio-canada text-base font-semibold text-[#203264]">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <section id="access" className={`${container} scroll-mt-20 pb-12 sm:pb-16 landing-scroll-reveal`} aria-labelledby="access-title">
          <Card className="border-[#D8E6FA]">
            <CardContent className={`${standardCardPadding} sm:p-6 lg:p-8`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-5 shrink-0 text-[#365FA6]" aria-hidden="true" />
                  <h2 id="access-title" className="font-radio-canada text-2xl font-semibold text-[#203264]">Account access</h2>
                </div>
                <Button asChild variant="outline"><Link href="/login">Sign in <ArrowRight aria-hidden="true" /></Link></Button>
              </div>
              <div className="mt-5 grid gap-4 border-t border-slate-200 pt-5 md:grid-cols-3">
                {access.map(({ title, description }) => (
                  <div key={title}>
                    <h3 className="font-radio-canada font-semibold text-[#203264]">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{description}</p>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-sm text-slate-600">Need account access? Contact your church administrator.</p>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-[#DCE7F8] bg-white/80">
        <div className={`${container} flex flex-wrap items-center justify-between gap-3 py-5 text-sm text-slate-600`}>
          <p>&copy; {copyrightYear} United Pentecostal Church Batangas City and Bauan</p>
          <div className="flex flex-wrap gap-4">
            <a href={CHURCH_FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded font-medium text-[#365FA6] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <FacebookLogo /> UPC Batangas City and Bauan
            </a>
            <Link href="/privacy" className="rounded text-[#365FA6] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Privacy Policy</Link>
            <Link href="#home-title" className="rounded text-[#365FA6] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Back to top</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}


async function LivestreamLink() {
  const url = await getPublicFacebookLivestreamUrl();
  if (!url) return null;

  return <Button asChild>
    <a href={url} target="_blank" rel="noopener noreferrer"><Video aria-hidden="true" />Watch Livestream</a>
  </Button>;
}


async function LandingPageMessages() {
  const messages = await getPublicLandingPageMessages();
  return <ChurchHero {...messages} />;
}

function ChurchHero({ announcement, announcementSubject, dailyMessage, dailyReference }: {
  announcement?: string;
  announcementSubject?: string;
  dailyMessage?: string;
  dailyReference?: string;
}) {

  const heroText = "whitespace-pre-wrap break-words font-radio-canada text-4xl font-semibold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-6xl";
  return (
    <div className={`${container} grid items-start gap-6 pt-4 sm:pt-6 ${announcement ? "md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-10" : ""}`}>
      <div className="min-w-0">
        <h1 id="home-title" className="scroll-mt-20 font-radio-canada text-lg font-semibold leading-snug text-blue-100 sm:text-xl">
          United Pentecostal Church Batangas City and Bauan
        </h1>
        {dailyMessage && (
          dailyReference ? (
            <figure className="mt-3 max-w-4xl">
              <blockquote className={heroText}>{dailyMessage}</blockquote>
              <figcaption className="mt-3 break-words text-base font-semibold text-blue-100">{dailyReference}</figcaption>
            </figure>
          ) : (
            <p className={`mt-3 max-w-4xl ${heroText}`}>{dailyMessage}</p>
          )
        )}
        {!dailyMessage && !announcement && (
          <>
            <p className={`mt-3 max-w-4xl ${heroText}`}>Welcome to UPC</p>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-blue-50 sm:text-lg">
              Join us for worship in Batangas City or Bauan. Follow us on Facebook for service updates and livestreams.
            </p>
          </>
        )}
      </div>
      {announcement && (
        <section aria-labelledby="announcements-title" className="min-w-0">
          <Card className="border-[#D8E6FA]">
            <CardContent className={standardCardPadding}>
              <h2 id="announcements-title" className="flex items-center gap-2 font-radio-canada text-xl font-semibold text-[#203264]">
                <Megaphone className="size-5 shrink-0 text-[#365FA6]" aria-hidden="true" />Announcements
              </h2>
              {announcementSubject && (
                <h3 className="mt-3 break-words font-radio-canada text-lg font-semibold text-[#203264]">{announcementSubject}</h3>
              )}
              <p className={`${announcementSubject ? "mt-1" : "mt-3"} whitespace-pre-wrap break-words leading-relaxed text-slate-700`}>{announcement}</p>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}

function FacebookLogo() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d="M24 12a12 12 0 1 0-24 0 12 12 0 0 0 24 0ZM13.875 24V14.04h3.18l.48-3.72h-3.66V7.94c0-1.07.3-1.8 1.84-1.8h1.96V2.82c-.34-.05-1.5-.15-2.85-.15-2.82 0-4.75 1.72-4.75 4.88v2.77H6.89v3.72h3.185V24Z" />
    </svg>
  );
}