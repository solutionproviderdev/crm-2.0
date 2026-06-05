import { QuotationStoreProvider } from '@/components/quotation/QuotationStoreProvider';

export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return <QuotationStoreProvider>{children}</QuotationStoreProvider>;
}
