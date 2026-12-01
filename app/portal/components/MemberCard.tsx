"use client";
import { FeedbackMessage } from "@/components/ui/feedback-message";


import Image from "next/image";
import { useRef, useState } from "react";
import QRCode from "react-qr-code";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { printMemberCard } from "./print-member-card";
import { cn } from "@/lib/utils";

type MemberCardProps = {
  member: {
    id: string;
    first_name: string;
    middle_name: string | null;
    last_name: string;
    nickname: string | null;
    birth_date: string | null;
    gender: string | null;
    phone_number: string | null;
    zone: number | null;
    civil_status: string | null;
    street_address: string | null;
    barangay: string | null;
    city: string | null;
    province: string | null;
    country: string | null;
    photo_url: string | null;
    position: string | null;

    department:
    | {
      name: string;
    }
    | null;

    church_branch:
    | {
      name: string;
    }
    | null;
  };
  showBackToProfiles?: boolean;
  accountEmail?: string | null;
  inDialog?: boolean;
};

function calculateAge(birthDate: string | null) {
  if (!birthDate) return null;

  const today = new Date();
  const birth = new Date(birthDate);

  let age = today.getFullYear() - birth.getFullYear();
  const monthDifference = today.getMonth() - birth.getMonth();

  if (
    monthDifference < 0 ||
    (monthDifference === 0 && today.getDate() < birth.getDate())
  ) {
    age--;
  }

  return age;
}

export default function MemberCard({
  member,
  accountEmail,
  showBackToProfiles = false,
  inDialog = false,
}: MemberCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const [side, setSide] = useState<"front" | "back">("front");

  const fullName = [
    member.first_name,
    member.middle_name,
    member.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  const fullAddress = [
    member.street_address,
    member.barangay,
    member.city,
    member.province,
    member.country,
  ]
    .filter(Boolean)
    .join(", ");

  const birthDate = member.birth_date
    ? new Date(member.birth_date).toLocaleDateString("en-PH", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })
    : "—";

  const age = calculateAge(member.birth_date);

  return (
    <div className="mx-auto w-full max-w-[420px]">
      {/* FRONT / BACK SWITCH */}
      <div className={cn("mb-3 items-center gap-y-3", inDialog ? "flex flex-wrap justify-between gap-x-2" : "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]")}>
        {showBackToProfiles ? (
          <Link
            href="/portal/profile"
            className="col-span-3 inline-flex items-center justify-self-start gap-2 rounded-xl bg-white px-3 py-2 text-sm font-medium text-[#203264] shadow-sm transition hover:bg-[#EEF3FB]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Profiles
          </Link>
        ) : null}

        <div role="group" aria-label="Member card side" className={inDialog ? "ui-tab-list inline-flex" : "col-start-2 flex rounded-xl bg-white p-1 shadow-sm"}>
          <button
            type="button"
            aria-pressed={side === "front"}
            onClick={() => setSide("front")}
            className={inDialog ? "ui-tab-trigger" : `rounded-lg px-4 py-2 text-sm font-medium transition ${side === "front"
              ? "bg-[#203264] text-white"
              : "text-muted-foreground"
              }`}
          >
            Front
          </button>

          <button
            type="button"
            aria-pressed={side === "back"}
            onClick={() => setSide("back")}
            className={inDialog ? "ui-tab-trigger" : `rounded-lg px-4 py-2 text-sm font-medium transition ${side === "back"
              ? "bg-[#203264] text-white"
              : "text-muted-foreground"
              }`}
          >
            Back
          </button>
        </div>
        <Button type="button" variant="outline" size="sm" className={inDialog ? "ml-auto px-2.5" : "col-start-3 justify-self-end px-2 sm:px-3"} aria-label="Print Card" title="Print Card" disabled={printing} onClick={async () => {
          if (!cardRef.current) return;
          setPrinting(true);
          setPrintError(null);
          try { await printMemberCard(cardRef.current, fullName); }
          catch { setPrintError("Unable to prepare the card for printing. Please try again."); }
          finally { setPrinting(false); }
        }}>
          <Printer aria-hidden="true" />
          <span className={inDialog ? undefined : "hidden sm:inline"}>{printing ? "Preparing..." : "Print Card"}</span>
        </Button>
      </div>
      {printError && <FeedbackMessage>{printError}</FeedbackMessage>}
      <div className="[perspective:1200px]">
        <div
          ref={cardRef}
          data-member-card-sides
          className={inDialog ? "grid w-full" : `grid w-full transition-transform duration-500 [transform-style:preserve-3d] ${side === "back" ? "[transform:rotateY(180deg)]" : ""
            }`}
        >
          {/* FRONT */}
          <div data-member-card-side aria-hidden={side !== "front"} inert={side !== "front"}
            className={cn("col-start-1 row-start-1 min-w-0 overflow-hidden rounded-3xl border bg-white", inDialog ? "shadow-sm" : "shadow-lg [backface-visibility:hidden]", inDialog && side !== "front" && "hidden")}>
            <div className={cn("border-b bg-brand-gradient text-white", inDialog ? "px-3.5 py-2.5 sm:px-5 sm:py-3" : "px-5 py-4")}>
              <div className="flex items-center gap-3">
                <div className="rounded-full p-1">
                  <Image
                    src="/upc-logo.webp"
                    alt="UPC Batangas"
                    width={50}
                    height={50}
                    priority
                  />
                </div>

                <div>
                  <p className="font-body text-sm font-semibold sm:text-base">
                    United Pentecostal Church Batangas
                  </p>

                  <p className="text-xs text-white/70">
                    Member Identification
                  </p>
                </div>
              </div>
            </div>

            <div className={inDialog ? "p-3.5 sm:p-5" : "p-5"}>
              {/* NAME + AVATAR */}
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="break-words font-body text-xl font-semibold leading-tight text-[#203264] sm:text-2xl">
                    {fullName}
                  </h2>

                  {(!inDialog || member.nickname) && <p className="mt-1 break-words text-sm text-muted-foreground">
                    {member.nickname ? `“${member.nickname}”` : "—"}
                  </p>}
                </div>

                <div className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#EEF3FB] text-[#203264] shadow-sm", inDialog ? "size-14 sm:size-20" : "size-20")}>
                  {member.photo_url ? (
                    <Image
                      src={member.photo_url}
                      alt={fullName}
                      width={80}
                      height={80}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="font-heading text-2xl font-semibold">
                      {member.first_name?.[0]}
                      {member.last_name?.[0]}
                    </span>
                  )}
                </div>
              </div>

              {/* KEY MEMBER INFO */}
              <div className={cn("grid grid-cols-2 gap-4", inDialog ? "mt-4" : "mt-6")}>
                <InfoItem
                  label="Church Branch"
                  value={member.church_branch?.name || "—"}
                />

                <InfoItem
                  label="Department"
                  value={member.department?.name || "—"}
                />
              </div>

              {/* QR CODE */}
              <div className={cn("flex flex-col items-center rounded-2xl bg-[#EEF3FB]", inDialog ? "mt-4 p-3" : "mt-6 p-5")}>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#365FA6]">
                  Attendance QR
                </p>

                <div className="max-w-full rounded-2xl bg-white p-4 shadow-sm">
                  <QRCode value={member.id} size={180} className="h-auto max-w-full" />
                </div>

                <p className="mt-3 text-center text-xs text-muted-foreground">
                  Present this QR code to the usher for attendance.
                </p>
              </div>
            </div>
          </div>

          {/* BACK */}
          <div data-member-card-side aria-hidden={side !== "back"} inert={side !== "back"}
            className={cn("col-start-1 row-start-1 min-w-0 rounded-3xl border bg-white", inDialog ? "p-3.5 shadow-sm sm:p-5" : "p-5 shadow-lg [backface-visibility:hidden] [transform:rotateY(180deg)]", inDialog && side !== "back" && "hidden")}>
            <div className="border-b pb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#365FA6]">
                Member Details
              </p>

              <h2 className="mt-1 break-words font-body text-xl font-semibold text-[#203264]">
                {fullName}
              </h2>
            </div>

            <div className="mt-5 space-y-5">
              <section>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#365FA6]">
                  Personal
                </p>

                <div className="grid grid-cols-2 gap-4">
                  <InfoItem label="Date of Birth" value={birthDate} />

                  <InfoItem
                    label="Gender"
                    value={formatValue(member.gender)}
                  />

                  <InfoItem
                    label="Civil Status"
                    value={formatValue(member.civil_status)}
                  />

                  <InfoItem
                    label="Age"
                    value={age !== null ? `${age} years old` : "—"}
                  />

                </div>
              </section>

              <div className="border-t" />

              <section>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#365FA6]">
                  Contact
                </p>

                <div className="space-y-3">
                  <InfoItem
                    label="Phone Number"
                    value={member.phone_number || "—"}
                  />

                  {accountEmail !== undefined && <InfoItem label="Account Email" value={accountEmail || "No email available"} />}

                  <InfoItem
                    label="Address"
                    value={fullAddress || "—"}
                  />
                </div>
              </section>

              <div className="border-t" />

              <section>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#365FA6]">
                  Church
                </p>

                <div className="grid grid-cols-2 gap-4">
                  <InfoItem
                    label="Church Branch"
                    value={member.church_branch?.name || "—"}
                  />

                  <InfoItem
                    label="Department"
                    value={member.department?.name || "—"}
                  />

                  <InfoItem
                    label="Position"
                    value={member.position || "—"}
                  />
                  <InfoItem
                    label="Zone"
                    value={member.zone ? `Zone ${member.zone}` : "—"}
                  />
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoItem({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-[#203264]">
        {value}
      </p>
    </div>
  );
}

function formatValue(value: string | null) {
  if (!value) return "—";

  return value.charAt(0).toUpperCase() + value.slice(1);
}

