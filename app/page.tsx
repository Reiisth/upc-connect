import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { CHURCH_FACEBOOK_URL } from "@/lib/facebook-links";
import { getPublicFacebookLivestreamUrl, getPublicLandingPageMessages } from "@/lib/public-site-settings";
import {
  ArrowRight, BarChart3, BookOpen, CalendarDays, ClipboardCheck, ClipboardPen,
  Droplets, ExternalLink, HandCoins, Megaphone, ShieldCheck, UsersRound, Video,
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

const container = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#EEF3FB] text-slate-800">
      <header className="border-b border-[#DCE7F8] bg-white/95">
        <div className={`${container} flex min-h-16 items-center justify-between gap-3`}>
          <Link href="/" className="inline-flex min-w-0 items-center gap-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Image src="/upc-logo.webp" alt="" width={42} height={42} priority className="size-10 shrink-0 object-contain" />
            <span className="whitespace-nowrap font-heading text-base font-semibold text-[#203264] sm:text-lg">UPC CONNECT</span>
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-3 sm:gap-6">
            <Link href="#features" className="hidden text-sm font-medium text-slate-700 hover:text-primary sm:inline-flex">Features</Link>
            <Link href="#access" className="hidden text-sm font-medium text-slate-700 hover:text-primary md:inline-flex">Account access</Link>
            <Button asChild size="sm"><Link href="/login">Sign in <ArrowRight aria-hidden="true" /></Link></Button>
          </nav>
        </div>
      </header>

      <main>
        <section className="border-b border-[#DCE7F8] bg-[radial-gradient(ellipse_at_top_right,#D9E8FC,transparent_62%)]" aria-labelledby="home-title">
          <div className={`${container} grid items-center gap-8 py-12 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:py-24`}>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#365FA6]">United Pentecostal Church Batangas City and Bauan</p>
              <h1 id="home-title" className="mt-3 max-w-xl font-radio-canada text-4xl font-semibold leading-[1.06] tracking-tight text-[#203264] sm:text-5xl lg:text-6xl">
                Church operations in one place
              </h1>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-700 sm:text-lg">
                UPC Connect helps our branches manage services, attendance, member care, and church records. Members and families can also access the profiles linked to their accounts.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild size="lg"><Link href="/login">Sign in to UPC Connect <ArrowRight aria-hidden="true" /></Link></Button>
                <Suspense fallback={null}><LivestreamLink /></Suspense>
                <Button asChild variant="ghost" size="lg"><Link href="#features">Explore features</Link></Button>
              </div>
            </div>

            <Card className="border-[#D8E6FA] bg-gradient-to-br from-[#EDF4FF] via-white to-white shadow-sm">
              <CardContent className={`${standardCardPadding} space-y-4 sm:p-6`}>
                <div className="flex items-center gap-3 border-b border-[#E5EEFC] pb-4">
                  <ClipboardCheck className="size-6 shrink-0 text-[#365FA6]" aria-hidden="true" />
                  <h2 className="font-radio-canada text-xl font-semibold text-[#203264]">From service to follow-up</h2>
                </div>
                <ol className="space-y-2">
                  {[
                    { title: "Schedule a service", description: "Set the branch, service type, date, and time.", icon: CalendarDays },
                    { title: "Record attendance", description: "Check people in by QR code or enter attendance manually.", icon: ClipboardCheck },
                    { title: "Review and follow up", description: "See attendance trends and record the next step for members who need care.", icon: ClipboardPen },
                  ].map(({ title, description, icon: Icon }) => (
                    <li key={title} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
                      <Icon className="mt-0.5 size-5 shrink-0 text-[#365FA6]" aria-hidden="true" />
                      <div>
                        <h3 className="font-radio-canada text-base font-semibold text-[#203264]">{title}</h3>
                        <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{description}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          </div>
        </section>

        <Suspense fallback={null}><LandingPageMessages /></Suspense>

        <section id="features" className={`${container} scroll-mt-6 py-12 sm:py-16`} aria-labelledby="features-title">
          <h2 id="features-title" className="font-radio-canada text-3xl font-semibold tracking-tight text-[#203264]">What you can do</h2>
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

        <section id="access" className={`${container} scroll-mt-6 pb-12 sm:pb-16`} aria-labelledby="access-title">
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
          <p>United Pentecostal Church Batangas City and Bauan</p>
          <div className="flex flex-wrap gap-4">
            <a href={CHURCH_FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded font-medium text-[#365FA6] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              Church Facebook Page <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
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

  return <Button asChild variant="outline" size="lg">
    <a href={url} target="_blank" rel="noopener noreferrer"><Video aria-hidden="true" />Watch Livestream</a>
  </Button>;
}


async function LandingPageMessages() {
  const messages = await getPublicLandingPageMessages();
  if (!messages || (!messages.announcement && !messages.dailyMessage)) return null;

  const { announcement, dailyMessage, dailyReference } = messages;
  return (
    <div className={`${container} grid gap-4 pt-8 ${announcement && dailyMessage ? "md:grid-cols-2" : ""}`}>
      {announcement && (
        <section aria-labelledby="announcements-title" className="min-w-0">
          <Card className="border-[#D8E6FA]">
            <CardContent className={standardCardPadding}>
              <h2 id="announcements-title" className="flex items-center gap-2 font-radio-canada text-xl font-semibold text-[#203264]">
                <Megaphone className="size-5 shrink-0 text-[#365FA6]" aria-hidden="true" />Announcements
              </h2>
              <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-slate-700">{announcement}</p>
            </CardContent>
          </Card>
        </section>
      )}
      {dailyMessage && (
        <section aria-labelledby="daily-message-title" className="min-w-0">
          <Card className="border-[#D8E6FA] bg-gradient-to-br from-[#EDF4FF] to-white">
            <CardContent className={standardCardPadding}>
              <h2 id="daily-message-title" className="flex items-center gap-2 font-radio-canada text-xl font-semibold text-[#203264]">
                <BookOpen className="size-5 shrink-0 text-[#365FA6]" aria-hidden="true" />
                {dailyReference ? "Daily Bible Verse" : "Daily Theme"}
              </h2>
              {dailyReference ? (
                <figure className="mt-3">
                  <blockquote className="whitespace-pre-wrap break-words leading-relaxed text-slate-700">{dailyMessage}</blockquote>
                  <figcaption className="mt-2 break-words text-sm font-semibold text-[#365FA6]">{dailyReference}</figcaption>
                </figure>
              ) : (
                <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed text-slate-700">{dailyMessage}</p>
              )}
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}