import { getPaymentDashboard } from "@/app/actions/payments";
import { PaymentsDashboard } from "@/components/payments/PaymentsDashboard";
import type { GetPaymentDashboardParams } from "@/lib/types";

interface PaymentsPageProps {
  searchParams: Promise<GetPaymentDashboardParams>;
}

export default async function PaymentsPage({ searchParams }: PaymentsPageProps) {
  const params = await searchParams;
  const dashboard = await getPaymentDashboard(params);

  if (!dashboard.success) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-3xl rounded-xl border border-destructive/30 bg-destructive/5 p-6">
          <h1 className="text-lg font-black text-foreground">Payments unavailable</h1>
          <p className="mt-2 text-sm font-medium text-muted-foreground">
            {dashboard.error || "The payments dashboard could not be loaded."}
          </p>
        </div>
      </div>
    );
  }

  return <PaymentsDashboard data={dashboard.data} />;
}
