import type { Metadata } from "next";
import "./globals.css";
import { RoleProvider } from "@/components/role-context";
import { Shell } from "@/components/shell";
import { HRProvider } from "@/components/hr-store";

export const metadata: Metadata = {
  title: "Pinnacle Office",
  description: "Pinnacle Ecom Services – CRM & HRM office software",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <RoleProvider>
          <HRProvider>
            <Shell>{children}</Shell>
          </HRProvider>
        </RoleProvider>
      </body>
    </html>
  );
}
