import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import "./globals.css";

const siteUrl = "https://www.upc-connect.org";
const title = "UPC Connect";
const description = "Church announcements, daily messages, and online access for United Pentecostal Church Batangas City and Bauan.";
const shareImage = {
  url: "/upc-connect-share.jpg",
  width: 1200,
  height: 630,
  alt: "UPC Connect — United Pentecostal Church Batangas City and Bauan",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: title,
    title,
    description,
    images: [shareImage],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [shareImage],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#203264",
};

const prompt = localFont({
  src: [
    { path: "../public/fonts/prompt/Prompt-Regular.woff2", weight: "400", style: "normal" },
    { path: "../public/fonts/prompt/Prompt-Medium.woff2", weight: "500", style: "normal" },
    { path: "../public/fonts/prompt/Prompt-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "../public/fonts/prompt/Prompt-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-prompt",
  display: "swap",
});

const radioCanada = localFont({
  src: "../public/fonts/radio-canada/RadioCanada-Variable.woff2",
  weight: "300 700",
  style: "normal",
  variable: "--font-radio-canada",
  display: "swap",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${prompt.variable} ${radioCanada.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
