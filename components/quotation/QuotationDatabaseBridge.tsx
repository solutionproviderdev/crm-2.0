"use client";

import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { getLatestQuotationForLead, getLeadForQuotation, getQuotationById } from "@/app/actions/quotations";
import type { QuotationRootState } from "@/store";
import { loadSavedQuotation, setLeadId, upsertSavedQuotation } from "@/store/slices/quotation";
import type { ClientInfo, QuotationDetails, SavedQuotation } from "@/components/quotation/types";
import type {
  QuotationClientInfoSnapshot,
  QuotationDetailsSnapshot,
  QuotationItemRecord,
  QuotationVariantApplyResult,
  QuotationWithItems,
} from "@/lib/types";

interface QuotationDatabaseBridgeProps {
  leadId?: string;
  quotationId?: string;
}

function mapItem(item: QuotationItemRecord) {
  return {
    id: item.id,
    isManual: item.is_manual,
    productId: item.product_id || "",
    productName: item.product_name || "",
    specificationId: item.specification_id || "",
    seriesId: item.series_id || "",
    globalSeriesId: item.global_series_id || "",
    seriesName: item.series_name || "",
    applicationArea: item.application_area || "",
    applicationName: item.application_name || "",
    quantityType: item.quantity_type,
    quantity: item.quantity,
    unitPrice: item.unit_price,
    sqft: item.sqft,
    pricePerSqft: item.price_per_sqft,
    totalPrice: item.total_price,
    description: item.description || "",
    note: item.note || "",
  };
}

function normalizeClientInfo(value: QuotationWithItems["client_info"]): ClientInfo {
  const clientInfo = value as Partial<QuotationClientInfoSnapshot>;

  return {
    name: String(clientInfo.name || ""),
    phone: String(clientInfo.phone || ""),
    email: String(clientInfo.email || ""),
    address: String(clientInfo.address || ""),
    projectLocation: String(clientInfo.projectLocation || "Inside Dhaka"),
  };
}

function normalizeQuotationDetails(
  value: QuotationWithItems["quotation_details"],
  quotationNumber: string,
): QuotationDetails {
  const details = value as Partial<QuotationDetailsSnapshot>;

  return {
    quotationNumber,
    date: String(details.date || new Date().toISOString().split("T")[0]),
    validUntil: String(details.validUntil || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]),
    notes: String(details.notes || ""),
    terms: String(details.terms || "Payment terms: 50% advance, 50% on completion. Prices are subject to change without notice."),
  };
}

function normalizeVariantApplyResult(
  value: QuotationWithItems["variant_apply_result"],
): QuotationVariantApplyResult | undefined {
  if (!value || !("updatedCount" in value) || !("skippedItems" in value)) return undefined;

  return {
    updatedCount: Number(value.updatedCount) || 0,
    skippedItems: Array.isArray(value.skippedItems) ? value.skippedItems : [],
  };
}

export function mapDatabaseQuotationToSavedQuotation(quotation: QuotationWithItems): SavedQuotation {
  const quotationNumber = String(
    (quotation.quotation_details as Partial<QuotationDetailsSnapshot>).quotationNumber ||
    quotation.quotation_no ||
    `QT-${Date.now()}`,
  );

  return {
    id: quotationNumber,
    databaseId: quotation.id,
    leadId: quotation.lead_id,
    clientInfo: normalizeClientInfo(quotation.client_info),
    quotationDetails: normalizeQuotationDetails(quotation.quotation_details, quotationNumber),
    quotationItems: quotation.quotation_items.map(mapItem),
    transportationLocation: quotation.transportation_location,
    transportationCost: quotation.transportation_cost,
    hasDiscount: quotation.has_discount,
    discountAmount: quotation.discount_amount,
    globalSeriesId: quotation.global_series_id || undefined,
    globalSeriesName: quotation.global_series_name || undefined,
    variantGroupId: quotation.variant_group_id || undefined,
    variantName: quotation.variant_name || undefined,
    variantType: quotation.variant_type || undefined,
    createdFromQuotationId: quotation.created_from_quotation_id || undefined,
    variantApplyResult: normalizeVariantApplyResult(quotation.variant_apply_result),
    createdAt: quotation.created_at,
    updatedAt: quotation.updated_at,
  };
}

async function backfillQuotationClientInfoFromLead(
  quotation: SavedQuotation,
): Promise<SavedQuotation> {
  const needsLeadSnapshot =
    quotation.leadId &&
    (!quotation.clientInfo.name || !quotation.clientInfo.phone || !quotation.clientInfo.address);

  if (!needsLeadSnapshot) return quotation;

  const leadResult = await getLeadForQuotation(quotation.leadId);
  if (!leadResult.success) {
    toast.error(leadResult.error || "Lead could not be loaded.");
    return quotation;
  }

  return {
    ...quotation,
    clientInfo: {
      ...quotation.clientInfo,
      name: quotation.clientInfo.name || leadResult.data.name,
      phone: quotation.clientInfo.phone || leadResult.data.phone,
      address: quotation.clientInfo.address || leadResult.data.address,
    },
  };
}

export function QuotationDatabaseBridge({
  leadId,
  quotationId,
}: QuotationDatabaseBridgeProps) {
  const dispatch = useDispatch();
  const products = useSelector((state: QuotationRootState) => state.products.products);
  const loadedKeyRef = useRef<string>("");

  useEffect(() => {
    const loadQuotation = async () => {
      const loadKey = quotationId ? `quotation:${quotationId}` : leadId ? `lead:${leadId}` : "";
      if (!loadKey || loadedKeyRef.current === loadKey) return;
      loadedKeyRef.current = loadKey;

      const result = quotationId
        ? await getQuotationById(quotationId)
        : await getLatestQuotationForLead(leadId!);

      if (!result.success) {
        toast.error(result.error || "Quotation could not be loaded.");
        return;
      }

      if (!result.data) {
        if (leadId) {
          const leadResult = await getLeadForQuotation(leadId);
          if (!leadResult.success) {
            toast.error(leadResult.error || "Lead could not be loaded.");
            dispatch(setLeadId({ leadId, products }));
            return;
          }

          dispatch(setLeadId({
            leadId,
            products,
            clientName: leadResult.data.name,
            clientPhone: leadResult.data.phone,
            clientAddress: leadResult.data.address,
          }));
        }
        return;
      }

      const savedQuotation = await backfillQuotationClientInfoFromLead(
        mapDatabaseQuotationToSavedQuotation(result.data),
      );
      dispatch(upsertSavedQuotation(savedQuotation));
      dispatch(loadSavedQuotation({ id: savedQuotation.id, products }));
      toast.success(`Loaded quotation ${savedQuotation.quotationDetails.quotationNumber}.`);
    };

    void loadQuotation();
  }, [dispatch, leadId, products, quotationId]);

  return null;
}
