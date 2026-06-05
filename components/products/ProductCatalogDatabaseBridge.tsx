"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { getProductCatalog, saveProductCatalogState } from "@/app/actions/products";
import { useProductCatalogLoadState } from "@/components/products/ProductCatalogLoadState";
import type { QuotationRootState } from "@/store";
import {
  replaceProductCatalog,
  type GlobalSeries,
  type Product,
  type ProductSeries,
} from "@/store/slices/products";
import type { ProductCatalogPayload } from "@/lib/types";

function mapPayloadToCatalog(payload: ProductCatalogPayload): {
  products: Product[];
  globalSeries: GlobalSeries[];
} {
  const globalSeries = payload.globalSeries
    .map((series): GlobalSeries => ({
      id: series.id,
      name: series.name,
      sortOrder: series.sort_order,
      isActive: series.is_active,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const productSeriesByProduct = new Map<string, ProductSeries[]>();
  payload.productSeries.forEach(series => {
    const item: ProductSeries = {
      id: series.id,
      globalSeriesId: series.global_series_id,
      name: series.name,
      description: series.description,
      pricePerSqft: series.price_per_sqft,
      note: series.note,
    };
    productSeriesByProduct.set(series.product_id, [
      ...(productSeriesByProduct.get(series.product_id) || []),
      item,
    ]);
  });

  const products = payload.products.map((product): Product => ({
    id: product.id,
    name: product.name,
    series: productSeriesByProduct.get(product.id) || [],
    createdAt: product.created_at,
    updatedAt: product.updated_at,
  }));

  return { products, globalSeries };
}

export function ProductCatalogDatabaseBridge() {
  const dispatch = useDispatch();
  const { setStatus } = useProductCatalogLoadState();
  const products = useSelector((state: QuotationRootState) => state.products.products as Product[]);
  const globalSeries = useSelector((state: QuotationRootState) => state.products.globalSeries as GlobalSeries[]);
  const [loaded, setLoaded] = useState(false);
  const loadStartedRef = useRef(false);
  const lastSavedSignatureRef = useRef("");

  const signature = useMemo(
    () => JSON.stringify({ products, globalSeries }),
    [globalSeries, products],
  );

  useEffect(() => {
    if (loadStartedRef.current) return;
    loadStartedRef.current = true;
    setStatus("loading");

    const load = async () => {
      const result = await getProductCatalog();
      if (!result.success) {
        toast.error(result.error || "Product catalog could not be loaded.");
        setStatus("error");
        setLoaded(true);
        return;
      }

      if (result.data.products.length > 0 || result.data.globalSeries.length > 0) {
        const catalog = mapPayloadToCatalog(result.data);
        dispatch(replaceProductCatalog(catalog));
        lastSavedSignatureRef.current = JSON.stringify(catalog);
      } else {
        const seedResult = await saveProductCatalogState({ products, globalSeries });
        if (!seedResult.success) {
          toast.error(seedResult.error || "Product catalog seed could not be saved.");
        } else {
          lastSavedSignatureRef.current = signature;
        }
      }

      setStatus("ready");
      setLoaded(true);
    };

    void load();
  }, [dispatch, globalSeries, products, setStatus, signature]);

  useEffect(() => {
    if (!loaded) return;
    if (!signature || lastSavedSignatureRef.current === signature) return;

    const timeout = window.setTimeout(async () => {
      const result = await saveProductCatalogState({ products, globalSeries });
      if (!result.success) {
        toast.error(result.error || "Product catalog could not be saved.");
        return;
      }

      lastSavedSignatureRef.current = signature;
    }, 700);

    return () => window.clearTimeout(timeout);
  }, [globalSeries, loaded, products, signature]);

  return null;
}
