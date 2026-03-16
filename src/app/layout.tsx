import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CrowdWise | Predictive Control Center",
  description: "AI-Powered Crowd Management and Predictive Early Warning System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased min-h-screen bg-background text-foreground selection:bg-accent/30 selection:text-accent">
        {/* Decorative background glow for that premium feel */}
        <div className="fixed top-0 left-[-10%] w-[40%] h-[40%] bg-primary/20 rounded-full blur-[120px] pointer-events-none -z-10" />
        <div className="fixed bottom-[-10%] right-[-10%] w-[30%] h-[40%] bg-accent/10 rounded-full blur-[120px] pointer-events-none -z-10" />
        
        {children}
      </body>
    </html>
  );
}
