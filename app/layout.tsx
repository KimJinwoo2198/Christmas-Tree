import type { Metadata } from "next";
import { Mountains_of_Christmas, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const mountainsOfChristmas = Mountains_of_Christmas({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-christmas",
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Merry Christmas 🎄",
  description: "A beautiful Christmas wish for you.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${mountainsOfChristmas.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
