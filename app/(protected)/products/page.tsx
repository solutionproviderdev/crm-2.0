import ProductList from '@/components/products/ProductList';
import { ProductCatalogDatabaseBridge } from '@/components/products/ProductCatalogDatabaseBridge';
import { ProductCatalogLoadStateProvider } from '@/components/products/ProductCatalogLoadState';

export default function ProductsPage() {
  return (
    <div className="h-full w-full overflow-hidden bg-background p-4 md:p-6">
      <ProductCatalogLoadStateProvider>
        <ProductCatalogDatabaseBridge />
        <ProductList />
      </ProductCatalogLoadStateProvider>
    </div>
  );
}
