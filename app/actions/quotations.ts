"use server";

import { cookies } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { CACHE_TAGS } from "@/lib/cache-tags";
import type {
  ActionResult,
  GetQuotationDashboardParams,
  LeadQuotationSummary,
  QuotationDashboardData,
  QuotationDashboardRow,
  QuotationClientInfoSnapshot,
  QuotationDetailsSnapshot,
  QuotationItemRecord,
  QuotationRecord,
  QuotationSkippedItemReason,
  QuotationVariantApplyResult,
  QuotationWithItems,
  SaveQuotationInput,
  SaveQuotationItemInput,
  UpdateQuotationStatusInput,
} from "@/lib/types";

interface SaveQuotationVariantsInput {
  base: SaveQuotationInput;
  variants: SaveQuotationInput[];
}

export interface QuotationLeadSnapshot {
  id: string;
  cid: string;
  name: string;
  phone: string;
  address: string;
  source: string;
  status: string;
}

interface SupabaseSessionContext {
  supabase: ReturnType<typeof createClient>;
  userId: string;
}

type QuotationSummaryRow = QuotationRecord & {
  quotation_items?: { id: string }[];
};

type QuotationDashboardQueryRow = QuotationSummaryRow & {
  lead?: QuotationDashboardRow["lead"];
};

interface DashboardFilterQuery {
  eq(column: string, value: string | boolean | null): DashboardFilterQuery;
  gte(column: string, value: string): DashboardFilterQuery;
  lte(column: string, value: string): DashboardFilterQuery;
  is(column: string, value: null): DashboardFilterQuery;
  or(filters: string): DashboardFilterQuery;
}

const QUOTATION_HEADER_SELECT = `
  *,
  lead:leads(id, cid, name),
  created_by_user:users!quotations_created_by_fkey(id, name, profile_picture)
`;

const QUOTATION_SUMMARY_SELECT = `
  *,
  quotation_items(id),
  created_by_user:users!quotations_created_by_fkey(id, name, profile_picture)
`;

const QUOTATION_DASHBOARD_SELECT = `
  *,
  quotation_items(id),
  lead:leads(id, cid, name, status, current_owner_id, cre_id, sales_executive_id),
  created_by_user:users!quotations_created_by_fkey(id, name, profile_picture)
`;

const QUOTATION_STATUSES = [
  "draft",
  "sent",
  "revised",
  "approved",
  "rejected",
  "expired",
] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function asMoney(value: unknown) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, amount) : 0;
}

function asNullableMoney(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  return asMoney(value);
}

function getDefaultQuotationDetails(quotationNumber: string): QuotationDetailsSnapshot {
  const now = new Date();
  const validUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  return {
    quotationNumber,
    date: now.toISOString().split("T")[0],
    validUntil: validUntil.toISOString().split("T")[0],
    notes: "",
    terms: "Payment terms: 50% advance, 50% on completion. Prices are subject to change without notice.",
  };
}

function getDefaultClientInfo(): QuotationClientInfoSnapshot {
  return {
    name: "",
    phone: "",
    email: "",
    address: "",
    projectLocation: "Inside Dhaka",
  };
}

function normalizeQuotationDetails(
  value: unknown,
  quotationNumber: string,
): QuotationDetailsSnapshot {
  const fallback = getDefaultQuotationDetails(quotationNumber);
  if (!isPlainObject(value)) return fallback;

  return {
    quotationNumber: String(value.quotationNumber || quotationNumber),
    date: String(value.date || fallback.date),
    validUntil: String(value.validUntil || fallback.validUntil),
    notes: String(value.notes || ""),
    terms: String(value.terms || fallback.terms),
  };
}

function normalizeClientInfo(value: unknown): QuotationClientInfoSnapshot {
  const fallback = getDefaultClientInfo();
  if (!isPlainObject(value)) return fallback;

  return {
    name: String(value.name || ""),
    phone: String(value.phone || ""),
    email: String(value.email || ""),
    address: String(value.address || ""),
    projectLocation: String(value.projectLocation || fallback.projectLocation),
  };
}

function normalizeVariantApplyResult(value: unknown): QuotationVariantApplyResult | null {
  if (!isPlainObject(value)) return null;
  const skippedItems = Array.isArray(value.skippedItems)
    ? value.skippedItems
        .filter(isPlainObject)
        .map(item => {
          const reason: QuotationSkippedItemReason =
            item.reason === "missing-product" || item.reason === "target-series-unavailable"
            ? item.reason
            : "manual-unmatched";
          return {
            id: String(item.id || ""),
            label: String(item.label || ""),
            reason,
          };
        })
    : [];

  return {
    updatedCount: Number(value.updatedCount) || 0,
    skippedItems,
  };
}

function normalizeQuotationRow(row: unknown): QuotationRecord {
  const quotation = row as QuotationRecord;
  const quotationNo = quotation.quotation_no || `QT-${Date.now()}`;

  return {
    ...quotation,
    amount: quotation.amount === null ? null : asMoney(quotation.amount),
    status: quotation.status || "draft",
    quotation_details: normalizeQuotationDetails(quotation.quotation_details, quotationNo),
    client_info: normalizeClientInfo(quotation.client_info),
    transportation_location: quotation.transportation_location || "inside",
    transportation_cost: asNullableMoney(quotation.transportation_cost),
    has_discount: Boolean(quotation.has_discount),
    discount_amount: asMoney(quotation.discount_amount),
    subtotal: asMoney(quotation.subtotal),
    total: asMoney(quotation.total),
    variant_apply_result: normalizeVariantApplyResult(quotation.variant_apply_result),
  };
}

function normalizeItemRow(row: unknown): QuotationItemRecord {
  const item = row as QuotationItemRecord;

  return {
    ...item,
    sort_order: Number(item.sort_order) || 0,
    is_manual: Boolean(item.is_manual),
    product_name: item.product_name || "",
    series_name: item.series_name || "",
    application_area: item.application_area || "",
    application_name: item.application_name || "",
    quantity_type: item.quantity_type || "SQFT",
    quantity: asMoney(item.quantity),
    unit_price: asMoney(item.unit_price),
    sqft: asMoney(item.sqft),
    price_per_sqft: asMoney(item.price_per_sqft),
    total_price: asMoney(item.total_price),
    description: item.description || "",
    note: item.note || "",
  };
}

function mapSummary(row: QuotationSummaryRow): LeadQuotationSummary {
  const quotation = normalizeQuotationRow(row);

  return {
    id: quotation.id,
    lead_id: quotation.lead_id,
    quotation_no: quotation.quotation_no,
    status: quotation.status,
    amount: quotation.amount,
    subtotal: quotation.subtotal,
    total: quotation.total,
    variant_group_id: quotation.variant_group_id,
    variant_name: quotation.variant_name,
    variant_type: quotation.variant_type,
    sent_at: quotation.sent_at,
    approved_at: quotation.approved_at,
    created_by: quotation.created_by,
    created_at: quotation.created_at,
    updated_at: quotation.updated_at,
    created_by_user: quotation.created_by_user,
    item_count: row.quotation_items?.length ?? 0,
  };
}

function mapDashboardRow(row: QuotationDashboardQueryRow): QuotationDashboardRow {
  return {
    ...mapSummary(row),
    lead: row.lead ?? null,
  };
}

async function getSessionContext(): Promise<ActionResult<SupabaseSessionContext>> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { success: false, error: "You must be logged in to manage quotations." };
  }

  return { success: true, data: { supabase, userId: user.id } };
}

function normalizeDashboardParams(params: GetQuotationDashboardParams = {}) {
  const page = Number.isFinite(Number(params.page)) ? Math.max(1, Number(params.page)) : 1;
  const pageSize = Number.isFinite(Number(params.pageSize))
    ? Math.min(48, Math.max(6, Number(params.pageSize)))
    : 12;
  const status = QUOTATION_STATUSES.includes(params.status as typeof QUOTATION_STATUSES[number])
    ? params.status
    : "all";
  const variantType =
    params.variantType === "base" ||
    params.variantType === "series" ||
    params.variantType === "standard"
      ? params.variantType
      : "all";
  const sortBy =
    params.sortBy === "created_at" ||
    params.sortBy === "total" ||
    params.sortBy === "quotation_no"
      ? params.sortBy
      : "updated_at";
  const order = params.order === "asc" ? "asc" : "desc";

  return {
    search: params.search?.trim() || "",
    status,
    creatorId: params.creatorId?.trim() || "all",
    startDate: params.startDate?.trim() || "",
    endDate: params.endDate?.trim() || "",
    variantType,
    sortBy,
    order,
    page,
    pageSize,
  };
}

function safePostgrestSearch(value: string) {
  return value.replace(/[%_,(){}"]/g, " ").trim();
}

async function getCurrentUserIsAdmin(session: SupabaseSessionContext) {
  const { data } = await session.supabase
    .from("users")
    .select("type")
    .eq("id", session.userId)
    .maybeSingle();

  return data?.type === "Admin";
}

async function getScopedLeadIds(session: SupabaseSessionContext) {
  const [{ data: ownedLeads }, { data: assignedLeads }] = await Promise.all([
    session.supabase
      .from("leads")
      .select("id")
      .or(
        [
          `current_owner_id.eq.${session.userId}`,
          `cre_id.eq.${session.userId}`,
          `sales_executive_id.eq.${session.userId}`,
        ].join(","),
      ),
    session.supabase
      .from("lead_assignments")
      .select("lead_id")
      .eq("assigned_to", session.userId)
      .eq("is_current", true),
  ]);

  return Array.from(
    new Set([
      ...((ownedLeads || []) as { id: string }[]).map(lead => lead.id),
      ...((assignedLeads || []) as { lead_id: string }[]).map(assignment => assignment.lead_id),
    ]),
  );
}

async function getSearchLeadIds(
  session: SupabaseSessionContext,
  search: string,
  allowedLeadIds: string[] | null,
) {
  const safeSearch = safePostgrestSearch(search);
  if (!safeSearch || safeSearch.length < 2) return [];

  let query = session.supabase
    .from("leads")
    .select("id")
    .or(`name.ilike.%${safeSearch}%,cid.ilike.%${safeSearch}%`)
    .limit(100);

  if (allowedLeadIds && allowedLeadIds.length === 0) return [];
  if (allowedLeadIds && allowedLeadIds.length > 0) {
    query = query.in("id", allowedLeadIds);
  }

  const { data } = await query;
  return ((data || []) as { id: string }[]).map(lead => lead.id);
}

function applyDashboardFilters<T>(
  query: T,
  params: ReturnType<typeof normalizeDashboardParams>,
  userId: string,
  isAdmin: boolean,
  allowedLeadIds: string[],
  searchLeadIds: string[],
) {
  let next = query as unknown as DashboardFilterQuery;

  if (!isAdmin) {
    if (allowedLeadIds.length > 0) {
      next = next.or(`created_by.eq.${userId},lead_id.in.(${allowedLeadIds.join(",")})`);
    } else {
      next = next.eq("created_by", userId);
    }
  }

  if (params.status && params.status !== "all") next = next.eq("status", params.status);
  if (isAdmin && params.creatorId && params.creatorId !== "all") next = next.eq("created_by", params.creatorId);
  if (params.startDate) next = next.gte("updated_at", `${params.startDate}T00:00:00.000Z`);
  if (params.endDate) next = next.lte("updated_at", `${params.endDate}T23:59:59.999Z`);
  if (params.variantType === "standard") next = next.is("variant_type", null);
  if (params.variantType === "base" || params.variantType === "series") {
    next = next.eq("variant_type", params.variantType);
  }
  if (params.search) {
    const safeSearch = safePostgrestSearch(params.search);
    const searchFilters = [`quotation_no.ilike.%${safeSearch}%`];
    if (searchLeadIds.length > 0) searchFilters.push(`lead_id.in.(${searchLeadIds.join(",")})`);
    next = next.or(searchFilters.join(","));
  }

  return next as unknown as T;
}

function buildHeaderPayload(input: SaveQuotationInput, userId?: string) {
  return {
    lead_id: input.lead_id,
    client_id: input.client_id ?? null,
    quotation_no: input.quotation_no,
    amount: asMoney(input.total),
    status: input.status ?? "draft",
    sent_at: input.sent_at ?? null,
    approved_at: input.approved_at ?? null,
    quotation_details: input.quotation_details,
    client_info: input.client_info,
    transportation_location: input.transportation_location,
    transportation_cost: asNullableMoney(input.transportation_cost),
    has_discount: input.has_discount,
    discount_amount: asMoney(input.discount_amount),
    subtotal: asMoney(input.subtotal),
    total: asMoney(input.total),
    global_series_id: input.global_series_id ?? null,
    global_series_name: input.global_series_name ?? null,
    variant_group_id: input.variant_group_id ?? null,
    variant_name: input.variant_name ?? null,
    variant_type: input.variant_type ?? null,
    created_from_quotation_id: input.created_from_quotation_id ?? null,
    variant_apply_result: input.variant_apply_result ?? null,
    ...(userId ? { created_by: userId } : {}),
  };
}

function buildItemPayload(quotationId: string, item: SaveQuotationItemInput, index: number) {
  return {
    quotation_id: quotationId,
    sort_order: Number(item.sort_order ?? index),
    is_manual: Boolean(item.is_manual),
    product_id: item.product_id || null,
    product_name: item.product_name || "",
    series_id: item.series_id || null,
    global_series_id: item.global_series_id || null,
    series_name: item.series_name || "",
    specification_id: item.specification_id || null,
    application_area: item.application_area || "",
    application_name: item.application_name || "",
    quantity_type: item.quantity_type || "SQFT",
    quantity: asMoney(item.quantity),
    unit_price: asMoney(item.unit_price),
    sqft: asMoney(item.sqft),
    price_per_sqft: asMoney(item.price_per_sqft),
    total_price: asMoney(item.total_price),
    description: item.description || "",
    note: item.note || "",
  };
}

function revalidateQuotationData(leadId?: string | null, quotationId?: string | null) {
  updateTag(CACHE_TAGS.QUOTATIONS);
  if (leadId) {
    updateTag(CACHE_TAGS.LEAD_QUOTATIONS(leadId));
    updateTag(CACHE_TAGS.LEAD_DETAILS(leadId));
    updateTag(CACHE_TAGS.LEADS);
    updateTag(CACHE_TAGS.LEAD_STATUS_COUNTS);
    revalidatePath(`/leads/${leadId}`);
    revalidatePath("/leads");
    revalidatePath("/pipeline/leads");
    revalidatePath("/pipeline/clients");
  }
  if (quotationId) updateTag(CACHE_TAGS.QUOTATION(quotationId));
  revalidatePath("/quotations");
}

async function syncLeadToQuotationSentStatus(
  supabase: SupabaseSessionContext["supabase"],
  leadId: string,
) {
  const { data: status } = await supabase
    .from("pipeline_statuses")
    .select("id, stage_id")
    .eq("name", "Quotation Sent")
    .maybeSingle();

  const payload: {
    status: string;
    current_status_id?: string | null;
    current_stage_id?: string | null;
  } = { status: "Quotation Sent" };

  if (status?.id) payload.current_status_id = status.id;
  if (status?.stage_id) payload.current_stage_id = status.stage_id;

  return supabase
    .from("leads")
    .update(payload)
    .eq("id", leadId);
}

function formatLeadAddress(address: unknown) {
  if (typeof address === "string") return address;
  if (!isPlainObject(address)) return "";
  return [
    address.address,
    address.area,
    address.district,
    address.division,
  ]
    .map(value => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean)
    .join(", ");
}

export async function getQuotationDashboard(
  params: GetQuotationDashboardParams = {},
): Promise<ActionResult<QuotationDashboardData>> {
  const session = await getSessionContext();
  if (!session.success) return session;

  const normalized = normalizeDashboardParams(params);
  const isAdmin = await getCurrentUserIsAdmin(session.data);
  const allowedLeadIds = isAdmin ? [] : await getScopedLeadIds(session.data);
  const searchLeadIds = await getSearchLeadIds(
    session.data,
    normalized.search,
    isAdmin ? null : allowedLeadIds,
  );
  const from = (normalized.page - 1) * normalized.pageSize;
  const to = from + normalized.pageSize - 1;

  const scopedQuery = applyDashboardFilters(
    session.data.supabase
      .from("quotations")
      .select(QUOTATION_DASHBOARD_SELECT, { count: "exact" }),
    normalized,
    session.data.userId,
    isAdmin,
    allowedLeadIds,
    searchLeadIds,
  )
    .order(normalized.sortBy, { ascending: normalized.order === "asc" })
    .range(from, to);

  const statsQuery = applyDashboardFilters(
    session.data.supabase
      .from("quotations")
      .select("id, status, amount, total, created_by", { count: "exact" }),
    normalized,
    session.data.userId,
    isAdmin,
    allowedLeadIds,
    searchLeadIds,
  );

  const [{ data, error, count }, { data: statsRows, error: statsError }] =
    await Promise.all([scopedQuery, statsQuery]);

  if (error) return { success: false, error: error.message };
  if (statsError) return { success: false, error: statsError.message };

  const normalizedStatsRows = (statsRows || []) as Pick<
    QuotationRecord,
    "id" | "status" | "amount" | "total" | "created_by"
  >[];
  const totalQuotedValue = normalizedStatsRows.reduce(
    (sum, quotation) => sum + (Number(quotation.total ?? quotation.amount) || 0),
    0,
  );
  const approvedValue = normalizedStatsRows
    .filter(quotation => quotation.status === "approved")
    .reduce((sum, quotation) => sum + (Number(quotation.total ?? quotation.amount) || 0), 0);
  const creatorIds = Array.from(
    new Set(normalizedStatsRows.map(row => row.created_by).filter(Boolean) as string[]),
  );
  const creators =
    creatorIds.length > 0
      ? await session.data.supabase
          .from("users")
          .select("id, name, profile_picture")
          .in("id", creatorIds)
          .order("name", { ascending: true })
      : { data: [] };

  return {
    success: true,
    data: {
      quotations: ((data || []) as unknown as QuotationDashboardQueryRow[]).map(mapDashboardRow),
      stats: {
        total_count: count ?? normalizedStatsRows.length,
        total_quoted_value: totalQuotedValue,
        draft_count: normalizedStatsRows.filter(quotation => quotation.status === "draft").length,
        sent_or_approved_count: normalizedStatsRows.filter(
          quotation => quotation.status === "sent" || quotation.status === "approved",
        ).length,
        approved_value: approvedValue,
      },
      filters: {
        statuses: [...QUOTATION_STATUSES],
        creators: (creators.data || []) as QuotationDashboardData["filters"]["creators"],
        is_admin: isAdmin,
      },
      page: normalized.page,
      page_size: normalized.pageSize,
      total_pages: Math.max(1, Math.ceil((count ?? 0) / normalized.pageSize)),
    },
  };
}

export async function getQuotationsByLeadId(
  leadId: string,
): Promise<ActionResult<LeadQuotationSummary[]>> {
  if (!leadId) return { success: false, error: "Lead id is required." };

  const session = await getSessionContext();
  if (!session.success) return session;

  const { data, error } = await session.data.supabase
    .from("quotations")
    .select(QUOTATION_SUMMARY_SELECT)
    .eq("lead_id", leadId)
    .order("updated_at", { ascending: false });

  if (error) return { success: false, error: error.message };

  return {
    success: true,
    data: ((data || []) as unknown as QuotationSummaryRow[]).map(mapSummary),
  };
}

export async function getQuotationById(
  id: string,
): Promise<ActionResult<QuotationWithItems>> {
  if (!id) return { success: false, error: "Quotation id is required." };

  const session = await getSessionContext();
  if (!session.success) return session;

  const [{ data: quotation, error: quotationError }, { data: items, error: itemsError }] =
    await Promise.all([
      session.data.supabase
        .from("quotations")
        .select(QUOTATION_HEADER_SELECT)
        .eq("id", id)
        .single(),
      session.data.supabase
        .from("quotation_items")
        .select("*")
        .eq("quotation_id", id)
        .order("sort_order", { ascending: true }),
    ]);

  const error = quotationError || itemsError;
  if (error) return { success: false, error: error.message };
  if (!quotation) return { success: false, error: "Quotation not found." };

  return {
    success: true,
    data: {
      ...normalizeQuotationRow(quotation),
      quotation_items: ((items || []) as unknown[]).map(normalizeItemRow),
    },
  };
}

export async function loadLatestQuotationForLead(
  leadId: string,
): Promise<ActionResult<QuotationWithItems | null>> {
  if (!leadId) return { success: false, error: "Lead id is required." };

  const session = await getSessionContext();
  if (!session.success) return session;

  const { data, error } = await session.data.supabase
    .from("quotations")
    .select("id")
    .eq("lead_id", leadId)
    .order("updated_at", { ascending: false })
    .limit(1);

  if (error) return { success: false, error: error.message };
  const latest = data?.[0];
  if (!latest?.id) return { success: true, data: null };

  return getQuotationById(latest.id);
}

export async function getLatestQuotationForLead(
  leadId: string,
): Promise<ActionResult<QuotationWithItems | null>> {
  return loadLatestQuotationForLead(leadId);
}

export async function getLeadForQuotation(
  leadId: string,
): Promise<ActionResult<QuotationLeadSnapshot>> {
  if (!leadId) return { success: false, error: "Lead id is required." };

  const session = await getSessionContext();
  if (!session.success) return session;

  const { data: lead, error } = await session.data.supabase
    .from("leads")
    .select("id, cid, name, phones, address, source, status")
    .eq("id", leadId)
    .single();

  if (error) return { success: false, error: error.message };
  if (!lead) return { success: false, error: "Lead not found." };

  return {
    success: true,
    data: {
      id: lead.id,
      cid: lead.cid || "",
      name: lead.name || "",
      phone: Array.isArray(lead.phones) ? String(lead.phones[0] || "") : "",
      address: formatLeadAddress(lead.address),
      source: lead.source || "",
      status: lead.status || "",
    },
  };
}

export async function createQuotationForLead(
  leadId: string,
): Promise<ActionResult<QuotationWithItems>> {
  if (!leadId) return { success: false, error: "Lead id is required." };

  const session = await getSessionContext();
  if (!session.success) return session;

  const { data: lead, error: leadError } = await session.data.supabase
    .from("leads")
    .select("id, name, phones, address")
    .eq("id", leadId)
    .single();

  if (leadError) return { success: false, error: leadError.message };
  if (!lead) return { success: false, error: "Lead not found." };

  const quotationNo = `QT-${Date.now()}`;
  const clientInfo: QuotationClientInfoSnapshot = {
    ...getDefaultClientInfo(),
    name: lead.name || "",
    phone: Array.isArray(lead.phones) ? String(lead.phones[0] || "") : "",
    address: formatLeadAddress(lead.address),
  };

  const input: SaveQuotationInput = {
    lead_id: leadId,
    quotation_no: quotationNo,
    status: "draft",
    quotation_details: getDefaultQuotationDetails(quotationNo),
    client_info: clientInfo,
    transportation_location: "inside",
    transportation_cost: null,
    has_discount: false,
    discount_amount: 0,
    subtotal: 0,
    total: 0,
    items: [],
  };

  return saveQuotationDraft(input);
}

export async function saveQuotationDraft(
  input: SaveQuotationInput,
): Promise<ActionResult<QuotationWithItems>> {
  if (!input.lead_id) return { success: false, error: "Lead id is required." };
  if (!input.quotation_no?.trim()) {
    return { success: false, error: "Quotation number is required." };
  }

  const session = await getSessionContext();
  if (!session.success) return session;

  const supabase = session.data.supabase;
  const headerPayload = input.id
    ? buildHeaderPayload(input)
    : buildHeaderPayload(input, session.data.userId);

  const headerMutation = input.id
    ? supabase
        .from("quotations")
        .update(headerPayload)
        .eq("id", input.id)
        .select("id, lead_id")
        .single()
    : supabase
        .from("quotations")
        .insert(headerPayload)
        .select("id, lead_id")
        .single();

  const { data: quotation, error: quotationError } = await headerMutation;
  if (quotationError) return { success: false, error: quotationError.message };
  if (!quotation?.id) return { success: false, error: "Quotation save failed." };

  const { error: deleteItemsError } = await supabase
    .from("quotation_items")
    .delete()
    .eq("quotation_id", quotation.id);

  if (deleteItemsError) return { success: false, error: deleteItemsError.message };

  const itemPayload = input.items.map((item, index) =>
    buildItemPayload(quotation.id, item, index),
  );

  if (itemPayload.length > 0) {
    const { error: insertItemsError } = await supabase
      .from("quotation_items")
      .insert(itemPayload);

    if (insertItemsError) return { success: false, error: insertItemsError.message };
  }

  revalidateQuotationData(quotation.lead_id, quotation.id);
  return getQuotationById(quotation.id);
}

export async function deleteQuotation(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  if (!id) return { success: false, error: "Quotation id is required." };

  const session = await getSessionContext();
  if (!session.success) return session;

  const { data: existing, error: existingError } = await session.data.supabase
    .from("quotations")
    .select("id, lead_id")
    .eq("id", id)
    .single();

  if (existingError) return { success: false, error: existingError.message };
  if (!existing) return { success: false, error: "Quotation not found." };

  const { error } = await session.data.supabase
    .from("quotations")
    .delete()
    .eq("id", id);

  if (error) return { success: false, error: error.message };

  revalidateQuotationData(existing.lead_id, id);
  return { success: true, data: { id } };
}

export async function updateQuotationStatus(
  input: UpdateQuotationStatusInput,
): Promise<ActionResult<QuotationRecord>> {
  if (!input.id) return { success: false, error: "Quotation id is required." };

  const session = await getSessionContext();
  if (!session.success) return session;

  const now = new Date().toISOString();
  const updatePayload: Partial<QuotationRecord> = {
    status: input.status,
    sent_at: input.sent_at ?? (input.status === "sent" ? now : undefined) ?? null,
    approved_at: input.approved_at ?? (input.status === "approved" ? now : undefined) ?? null,
  };

  if (input.status !== "sent" && input.sent_at === undefined) delete updatePayload.sent_at;
  if (input.status !== "approved" && input.approved_at === undefined) delete updatePayload.approved_at;

  const { data, error } = await session.data.supabase
    .from("quotations")
    .update(updatePayload)
    .eq("id", input.id)
    .select(QUOTATION_HEADER_SELECT)
    .single();

  if (error) return { success: false, error: error.message };
  if (!data) return { success: false, error: "Quotation not found." };

  const quotation = normalizeQuotationRow(data);

  if (input.status === "sent" && quotation.lead_id) {
    const { error: reviseError } = await session.data.supabase
      .from("quotations")
      .update({ status: "revised" })
      .eq("lead_id", quotation.lead_id)
      .eq("status", "sent")
      .neq("id", quotation.id);

    if (reviseError) return { success: false, error: reviseError.message };

    const { error: leadStatusError } = await syncLeadToQuotationSentStatus(
      session.data.supabase,
      quotation.lead_id,
    );

    if (leadStatusError) return { success: false, error: leadStatusError.message };
  }

  revalidateQuotationData(quotation.lead_id, quotation.id);

  return { success: true, data: quotation };
}

export async function markQuotationSent(
  id: string,
): Promise<ActionResult<QuotationRecord>> {
  return updateQuotationStatus({
    id,
    status: "sent",
    sent_at: new Date().toISOString(),
  });
}

export async function duplicateQuotation(
  id: string,
): Promise<ActionResult<QuotationWithItems>> {
  const existingResult = await getQuotationById(id);
  if (!existingResult.success) return existingResult;

  const existing = existingResult.data;
  const quotationNo = `${existing.quotation_no || "QT"}-COPY-${Date.now()}`;
  const quotationDetails = normalizeQuotationDetails(
    existing.quotation_details,
    quotationNo,
  );

  const input: SaveQuotationInput = {
    lead_id: existing.lead_id,
    client_id: existing.client_id,
    quotation_no: quotationNo,
    status: "draft",
    sent_at: null,
    approved_at: null,
    quotation_details: {
      ...quotationDetails,
      quotationNumber: quotationNo,
      date: new Date().toISOString().split("T")[0],
    },
    client_info: normalizeClientInfo(existing.client_info),
    transportation_location: existing.transportation_location,
    transportation_cost: existing.transportation_cost,
    has_discount: existing.has_discount,
    discount_amount: existing.discount_amount,
    subtotal: existing.subtotal,
    total: existing.total,
    global_series_id: existing.global_series_id,
    global_series_name: existing.global_series_name,
    created_from_quotation_id: existing.id,
    items: existing.quotation_items.map((item, index) => ({
      sort_order: index,
      is_manual: item.is_manual,
      product_id: item.product_id,
      product_name: item.product_name,
      series_id: item.series_id,
      global_series_id: item.global_series_id,
      series_name: item.series_name,
      specification_id: item.specification_id,
      application_area: item.application_area,
      application_name: item.application_name,
      quantity_type: item.quantity_type,
      quantity: item.quantity,
      unit_price: item.unit_price,
      sqft: item.sqft,
      price_per_sqft: item.price_per_sqft,
      total_price: item.total_price,
      description: item.description,
      note: item.note,
    })),
  };

  return saveQuotationDraft(input);
}

export async function createQuotationVariants(
  input: SaveQuotationVariantsInput,
): Promise<ActionResult<QuotationWithItems[]>> {
  const variantGroupId =
    input.base.variant_group_id || `quotation-variants-${Date.now()}`;

  const baseResult = await saveQuotationDraft({
    ...input.base,
    variant_group_id: variantGroupId,
    variant_type: "base",
    variant_name: input.base.variant_name || "Base",
  });

  if (!baseResult.success) return baseResult;

  const saved: QuotationWithItems[] = [baseResult.data];
  for (const variant of input.variants) {
    const variantResult = await saveQuotationDraft({
      ...variant,
      lead_id: input.base.lead_id,
      variant_group_id: variantGroupId,
      variant_type: "series",
      created_from_quotation_id: baseResult.data.id,
    });

    if (!variantResult.success) return variantResult;
    saved.push(variantResult.data);
  }

  revalidateQuotationData(input.base.lead_id, baseResult.data.id);
  return { success: true, data: saved };
}
