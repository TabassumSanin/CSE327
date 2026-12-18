import { GuardedDashboardShell } from "@/components/auth/role-guard";
import { currentAdmin } from "@/data/mock";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <GuardedDashboardShell
      role="admin"
      color="#245C45"
      demoUser={{ name: currentAdmin.name, subtitle: currentAdmin.role }}
    >
      {children}
    </GuardedDashboardShell>
  );
}
