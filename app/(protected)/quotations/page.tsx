import { getQuotationDashboard } from '@/app/actions/quotations';
import CreateQuotation from '@/components/quotation/CreateQuotation';
import { QuotationDashboard } from '@/components/quotation/QuotationDashboard';
import { QuotationDatabaseBridge } from '@/components/quotation/QuotationDatabaseBridge';
import type { GetQuotationDashboardParams } from '@/lib/types';

interface QuotationsPageProps {
  searchParams: Promise<GetQuotationDashboardParams & { leadId?: string; quotationId?: string }>;
}

export default async function QuotationsPage({ searchParams }: QuotationsPageProps) {
  const params = await searchParams;

  if (!params.leadId && !params.quotationId) {
    const dashboard = await getQuotationDashboard(params);

    if (!dashboard.success) {
      return (
        <div className="min-h-screen bg-background p-6">
          <div className="mx-auto max-w-3xl rounded-xl border border-destructive/30 bg-destructive/5 p-6">
            <h1 className="text-lg font-black text-foreground">Quotations unavailable</h1>
            <p className="mt-2 text-sm font-medium text-muted-foreground">
              {dashboard.error || 'The quotation dashboard could not be loaded.'}
            </p>
          </div>
        </div>
      );
    }

    return <QuotationDashboard data={dashboard.data} />;
  }

  return (
    <>
      <QuotationDatabaseBridge
        leadId={params.leadId}
        quotationId={params.quotationId}
      />
      <CreateQuotation />
    </>
  );
}
