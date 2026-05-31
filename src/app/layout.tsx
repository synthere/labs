import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

export const runtime = "nodejs";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "SynthereLabs",
  description:
    "SynthereLabs · AI 自主运转的多组织互联系统平台 · Multi-org platform where AI runs autonomously",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} nex-font-root`}>
      <body className="font-sans antialiased text-nb-text">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
