import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { CHURCH_FACEBOOK_URL } from "@/lib/facebook-links";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How United Pentecostal Church Batangas City and Bauan handles personal information in UPC Connect.",
};

const linkClass = "font-medium text-[#365FA6] underline underline-offset-4";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#EEF3FB] px-4 py-6 text-slate-700 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className={`inline-flex items-center gap-2 text-sm ${linkClass}`}>
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to UPC Connect
        </Link>
        <Card className="mt-4 border-[#D8E6FA]">
          <CardContent className="space-y-6 p-5 leading-relaxed sm:p-8">
            <header className="space-y-2 border-b border-[#DCE7F8] pb-5">
              <div className="flex items-center gap-2.5 text-[#203264]">
                <ShieldCheck className="size-6 shrink-0" aria-hidden="true" />
                <h1 className="font-radio-canada text-3xl font-semibold">Privacy Policy</h1>
              </div>
              <p>United Pentecostal Church Batangas City and Bauan manages the personal information used in UPC Connect for its church operations.</p>
            </header>

            <PolicySection title="Information we collect">
              <p>We receive information from members, families, visitors, and authorized church staff, including through historical records imported by staff.</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>Names, contact and profile details, branch assignments, and membership history.</li>
                <li>Church participation records, including service attendance, check-in times, baptisms, and follow-up notes.</li>
                <li>Contribution records, including amounts, dates, types, and payment methods where recorded.</li>
                <li>Account email addresses, linked member profiles, assigned roles, and system activity records.</li>
              </ul>
              <p>Church affiliation, baptism records, and some profile details can be sensitive. Family profiles may include children&apos;s information.</p>
            </PolicySection>

            <PolicySection title="How we use the information">
              <p>We use these records to administer accounts and membership, run services and attendance, coordinate pastoral care, keep baptism and financial records, prepare reports, and maintain the security and accountability of the system.</p>
              <p>Attendance patterns may flag a member for staff follow-up. When authorized staff generate an AI decision-support report, UPC Connect sends aggregate reporting data to Google Gemini. Staff use those reports to inform their decisions.</p>
              <p>UPC Connect uses cookies to maintain sign-in sessions and remember portal settings.</p>
            </PolicySection>

            <PolicySection title="Who can access the information">
              <p>Account holders can access member profiles linked to their account. Staff access depends on their assigned roles and branch permissions. Authorized staff may export records for their church responsibilities.</p>
              <p>Supabase provides database and authentication services, and Vercel hosts the application. We may disclose information when required by law. When you open a church Facebook or livestream link, Facebook&apos;s own privacy policy applies to your activity there.</p>
            </PolicySection>

            <PolicySection title="How long we keep records">
              <p>Retention depends on the type of record, the church purpose it serves, and applicable recordkeeping requirements. Archiving a member profile changes its status while preserving records. Contact the church for retention information about a particular record or to request its removal.</p>
            </PolicySection>

            <PolicySection title="Your privacy rights and how to reach us">
              <p>Under the Philippine Data Privacy Act, you may request access to or correction of your personal information and, where applicable, object to processing, withdraw consent, request erasure or blocking, obtain a portable copy, or seek compensation. A parent or legal guardian can contact the church about a child&apos;s records.</p>
              <p>Contact your branch administrator and ask to be connected to the church&apos;s privacy contact. You can also request contact details through the <a href={CHURCH_FACEBOOK_URL} className={linkClass}>church Facebook page</a>. Share any documents needed to verify your identity through the private channel the church provides.</p>
              <p>You may also file a complaint with the <a href="https://privacy.gov.ph/data-subject-rights/" className={linkClass}>Philippine National Privacy Commission</a>.</p>
            </PolicySection>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function PolicySection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-radio-canada text-xl font-semibold text-[#203264]">{title}</h2>
      {children}
    </section>
  );
}
