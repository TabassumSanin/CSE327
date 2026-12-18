import { GuardedDashboardShell } from "@/components/auth/role-guard";
import { currentRecipient } from "@/data/mock";

export default function RecipientLayout({ children }: { children: React.ReactNode }) {
  return (
    <GuardedDashboardShell
      role="recipient"
      color="#2F6B5A"
      demoUser={{ name: currentRecipient.name, subtitle: currentRecipient.organization }}
    >
      {children}
    </GuardedDashboardShell>
  );
}
