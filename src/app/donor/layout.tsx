import { GuardedDashboardShell } from "@/components/auth/role-guard";
import { currentDonor } from "@/data/mock";

export default function DonorLayout({ children }: { children: React.ReactNode }) {
  return (
    <GuardedDashboardShell
      role="donor"
      color="#245C45"
      demoUser={{ name: currentDonor.name, subtitle: currentDonor.organization }}
    >
      {children}
    </GuardedDashboardShell>
  );
}
