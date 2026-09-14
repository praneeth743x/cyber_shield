import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CyberShield",
  description: "Real-Time Web Threat Detection & Automated Cybercrime Reporting Platform"
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, sans-serif", background: "#0f172a", color: "#f8fafc" }}>
        {children}
      </body>
    </html>
  );
}
