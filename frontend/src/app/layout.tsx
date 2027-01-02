import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Prelegal", template: "%s | Prelegal" },
  description: "Draft common legal agreements.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <body className="bg-zinc-50 text-zinc-900">{children}</body>
    </html>
  );
}
