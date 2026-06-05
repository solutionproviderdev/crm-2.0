"use server";

import { cookies } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { CACHE_TAGS } from "@/lib/cache-tags";
import type { ActionResult, ProductCatalogPayload } from "@/lib/types";
import type { GlobalSeries, Product, ProductSeries } from "@/store/slices/products";

interface ProductCatalogStateInput {
  products: Product[];
  globalSeries: GlobalSeries[];
}

interface SupabaseSessionContext {
  supabase: ReturnType<typeof createClient>;
  userId: string;
}

async function getSessionContext(): Promise<ActionResult<SupabaseSessionContext>> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { success: false, error: "You must be logged in to manage products." };
  }

  return { success: true, data: { supabase, userId: user.id } };
}

function asMoney(value: unknown) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, amount) : 0;
}

function normalizeProductInput(product: Product): Product {
  return {
    id: String(product.id),
    name: String(product.name || "").trim(),
    series: Array.isArray(product.series) ? product.series.map(normalizeSeriesInput) : [],
    createdAt: product.createdAt || new Date().toISOString(),
    updatedAt: product.updatedAt || new Date().toISOString(),
  };
}

function normalizeSeriesInput(series: ProductSeries): ProductSeries {
  return {
    id: String(series.id),
    globalSeriesId: String(series.globalSeriesId || ""),
    name: String(series.name || "").trim(),
    description: String(series.description || ""),
    pricePerSqft: asMoney(series.pricePerSqft),
    note: String(series.note || ""),
  };
}

function normalizeGlobalSeriesInput(series: GlobalSeries): GlobalSeries {
  return {
    id: String(series.id),
    name: String(series.name || "").trim(),
    sortOrder: Number(series.sortOrder) || 0,
    isActive: Boolean(series.isActive),
  };
}

function validateCatalog(input: ProductCatalogStateInput): string | null {
  for (const series of input.globalSeries) {
    if (!series.id || !series.name.trim()) return "Every global series needs an id and name.";
  }

  const globalIds = new Set(input.globalSeries.map(series => series.id));

  for (const product of input.products) {
    if (!product.id || !product.name.trim()) return "Every product needs an id and name.";
    const productGlobalSeriesIds = new Set<string>();
    for (const series of product.series) {
      if (!series.id || !series.globalSeriesId || !series.name.trim()) {
        return "Every product series must have an id, global series, and name.";
      }
      if (!globalIds.has(series.globalSeriesId)) {
        return `Product "${product.name}" has a series linked to a missing global series.`;
      }
      if (productGlobalSeriesIds.has(series.globalSeriesId)) {
        return `Product "${product.name}" has duplicate global series rows.`;
      }
      productGlobalSeriesIds.add(series.globalSeriesId);
    }
  }

  return null;
}

function revalidateProductCatalog(productId?: string) {
  updateTag(CACHE_TAGS.PRODUCT_CATALOG);
  if (productId) updateTag(CACHE_TAGS.PRODUCT(productId));
  revalidatePath("/products");
  revalidatePath("/quotations");
}

export async function getProductCatalog(): Promise<ActionResult<ProductCatalogPayload>> {
  const session = await getSessionContext();
  if (!session.success) return session;

  const [{ data: globalSeries, error: globalError }, { data: products, error: productError }, { data: productSeries, error: seriesError }] =
    await Promise.all([
      session.data.supabase
        .from("product_global_series")
        .select("*")
        .order("sort_order", { ascending: true }),
      session.data.supabase
        .from("product_catalog_products")
        .select("*")
        .order("name", { ascending: true }),
      session.data.supabase
        .from("product_catalog_series")
        .select("*")
        .order("created_at", { ascending: true }),
    ]);

  const error = globalError || productError || seriesError;
  if (error) return { success: false, error: error.message };

  return {
    success: true,
    data: {
      globalSeries: globalSeries || [],
      products: products || [],
      productSeries: productSeries || [],
    },
  };
}

export async function saveProductCatalogState(
  input: ProductCatalogStateInput,
): Promise<ActionResult<ProductCatalogPayload>> {
  const session = await getSessionContext();
  if (!session.success) return session;

  const normalized: ProductCatalogStateInput = {
    globalSeries: input.globalSeries.map(normalizeGlobalSeriesInput),
    products: input.products.map(normalizeProductInput),
  };

  const validationError = validateCatalog(normalized);
  if (validationError) return { success: false, error: validationError };

  const supabase = session.data.supabase;
  const globalIds = normalized.globalSeries.map(series => series.id);
  const productIds = normalized.products.map(product => product.id);
  const seriesRows = normalized.products.flatMap(product =>
    product.series.map(series => ({
      id: series.id,
      product_id: product.id,
      global_series_id: series.globalSeriesId,
      name: series.name,
      description: series.description,
      price_per_sqft: series.pricePerSqft,
      note: series.note || "",
    })),
  );
  const seriesIds = seriesRows.map(series => series.id);

  if (normalized.globalSeries.length > 0) {
    const { error } = await supabase
      .from("product_global_series")
      .upsert(
        normalized.globalSeries.map(series => ({
          id: series.id,
          name: series.name,
          sort_order: series.sortOrder,
          is_active: series.isActive,
        })),
        { onConflict: "id" },
      );
    if (error) return { success: false, error: error.message };
  }

  if (normalized.products.length > 0) {
    const { error } = await supabase
      .from("product_catalog_products")
      .upsert(
        normalized.products.map(product => ({
          id: product.id,
          name: product.name,
          created_by: session.data.userId,
          created_at: product.createdAt,
          updated_at: product.updatedAt,
        })),
        { onConflict: "id" },
      );
    if (error) return { success: false, error: error.message };
  }

  if (seriesRows.length > 0) {
    const { error } = await supabase
      .from("product_catalog_series")
      .upsert(seriesRows, { onConflict: "id" });
    if (error) return { success: false, error: error.message };
  }

  if (seriesIds.length > 0) {
    const { error } = await supabase
      .from("product_catalog_series")
      .delete()
      .not("id", "in", `(${seriesIds.map(id => `"${id}"`).join(",")})`);
    if (error) return { success: false, error: error.message };
  } else {
    const { error } = await supabase
      .from("product_catalog_series")
      .delete()
      .neq("id", "");
    if (error) return { success: false, error: error.message };
  }

  if (productIds.length > 0) {
    const { error } = await supabase
      .from("product_catalog_products")
      .delete()
      .not("id", "in", `(${productIds.map(id => `"${id}"`).join(",")})`);
    if (error) return { success: false, error: error.message };
  } else {
    const { error } = await supabase
      .from("product_catalog_products")
      .delete()
      .neq("id", "");
    if (error) return { success: false, error: error.message };
  }

  if (globalIds.length > 0) {
    const { error } = await supabase
      .from("product_global_series")
      .delete()
      .not("id", "in", `(${globalIds.map(id => `"${id}"`).join(",")})`);
    if (error) return { success: false, error: error.message };
  } else {
    const { error } = await supabase
      .from("product_global_series")
      .delete()
      .neq("id", "");
    if (error) return { success: false, error: error.message };
  }

  revalidateProductCatalog();
  return getProductCatalog();
}
