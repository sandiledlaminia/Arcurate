import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import EnvironmentLabel from "@/components/EnvironmentLabel";
import Providers from "@/components/Providers";
import { APP_NAME } from "@/lib/config";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const plusJakartaSans = Plus_Jakarta_Sans({
  weight: "800",
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: `${APP_NAME} payroll and HR for Eswatini businesses`,
};

// Runs before the page is drawn, so there is no flash of the wrong theme.
// Dark is the default until the user picks otherwise.
const themeScript = `
(function () {
  try {
    var saved = localStorage.getItem("ebox-theme");
    document.documentElement.setAttribute("data-theme", saved === "light" ? "light" : "dark");
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "dark");
  }
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakartaSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <Providers>{children}</Providers>
        <EnvironmentLabel />
      </body>
    </html>
  );
}
