import CreateQuotation from '@/components/quotation/CreateQuotation';
import { QuotationDatabaseBridge } from '@/components/quotation/QuotationDatabaseBridge';

interface QuotationsPageProps {
  searchParams: Promise<{ leadId?: string; quotationId?: string }>;
}

export default async function QuotationsPage({ searchParams }: QuotationsPageProps) {
  const params = await searchParams;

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
