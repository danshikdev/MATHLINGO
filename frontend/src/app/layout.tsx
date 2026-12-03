import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/nunito/index.css";
import "katex/dist/katex.min.css";
import "./globals.css";
import { GameProvider } from "@/components/providers";
import { Shell } from "@/components/shell/Shell";

export const metadata: Metadata = {
  title: { default: "MATHLINGO — математика әлеміне саяхат", template: "%s · MATHLINGO" },
  description: "5–7 сынып оқушыларына арналған ойын түріндегі математика платформасы.",
  icons: { icon: "/images/mascot/happy.webp" },
};

export const viewport: Viewport = { themeColor: "#6654D9", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="kk">
      <body>
        <GameProvider>
          <Shell>{children}</Shell>
        </GameProvider>
      </body>
    </html>
  );
}
