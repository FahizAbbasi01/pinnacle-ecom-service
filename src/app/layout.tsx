import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RoleProvider } from "@/components/role-context";
import { Shell } from "@/components/shell";
import { HRProvider } from "@/components/hr-store";
import { CRMProvider } from "@/components/crm-store";
import { OfficeProvider } from "@/components/office-store";
import { RequestsProvider } from "@/components/requests-store";
import { BillingProvider } from "@/components/billing-store";
import { PayrollProvider } from "@/components/payroll-store";
import { OpsProvider } from "@/components/ops-store";
import { ButtonLoading } from "@/components/button-loading";

export const metadata: Metadata = {
  title: "Pinnacle Office",
  description: "Pinnacle Ecom Service – CRM & HRM office software",
  appleWebApp: { capable: true, title: "Pinnacle Office", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a2447",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <ButtonLoading />
        <RoleProvider>
          <OfficeProvider>
            <HRProvider>
              <CRMProvider>
                <RequestsProvider>
                  <BillingProvider>
                    <PayrollProvider>
                      <OpsProvider>
                        <Shell>{children}</Shell>
                      </OpsProvider>
                    </PayrollProvider>
                  </BillingProvider>
                </RequestsProvider>
              </CRMProvider>
            </HRProvider>
          </OfficeProvider>
        </RoleProvider>
      </body>
    </html>
  );
}
