"use server";

import { cookies } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { logLeadActivity } from "@/lib/lead-activity-logger";
import type { PermissionMap } from "@/lib/permissions";
import type {
  ActionResult,
  GetPaymentDashboardParams,
  LeadPayment,
  PaymentDashboardData,
  PaymentDashboardLead,
  PaymentDashboardRow,
  RecordPaymentInput,
  RecordPaymentResult,
  SmsTemplate,
} from "@/lib/types";
import { sendPaymentConfirmationSms } from "./sms";

interface PaymentSession {
  userId: string;
  isAdmin: boolean;
  canManagePayments: boolean;
}

interface LeadRow {
  id: string;
  cid: string | null;
  name: string;
  status: string | null;
  phones: string[] | null;
  finance: Record<string, unknown> | null;
  current_owner_id: string | null;
  cre_id: string | null;
  sales_executive_id: string | null;
  updated_at: string;
  current_owner?: { id: string; name: string; profile_picture?: string | null } | null;
  sales_executive?: { id: string; name: string; profile_picture?: string | null } | null;
  cre?: { id: string; name: string; profile_picture?: string | null } | null;
}

interface QuotationValueRow {
  id: string;
  lead_id: string;
  status: string;
  amount: number | null;
  total: number | null;
}

type PaymentRow = LeadPayment & {
  user?: { id: string; name: string; profile_picture?: string | null } | null;
};

const ELIGIBLE_QUOTATION_STATUSES = ["sent", "approved"];
const DEFAULT_PAYMENT_MESSAGE =
  "Dear {lead_name}, we received payment of ৳{payment_amount} for {company_name}. Total paid: ৳{total_paid}. Due: ৳{total_due}. Thank you.";

async function getPaymentSession(): Promise<ActionResult<PaymentSession>> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: "Unauthorized." };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("users")
    .select("type, role:roles(permissions)")
    .eq("id", user.id)
    .maybeSingle();

  if (error) return { success: false, error: error.message };

  const row = data as {
    type?: string | null;
    role?: { permissions?: PermissionMap | null } | { permissions?: PermissionMap | null }[] | null;
  } | null;
  const role = Array.isArray(row?.role) ? row.role[0] : row?.role;
  const permissions = role?.permissions || {};
  const isAdmin = row?.type === "Admin";

  return {
    success: true,
    data: {
      userId: user.id,
      isAdmin,
      canManagePayments: isAdmin || Boolean(permissions.Payments?.["Manage Payments"]),
    },
  };
}

function requirePayments(session: PaymentSession): ActionResult<null> {
  if (!session.canManagePayments) {
    return { success: false, error: "You do not have permission to manage payments." };
  }
  return { success: true, data: null };
}

async function getAllowedLeadIds(session: PaymentSession) {
  if (session.isAdmin) return null;
  const admin = createAdminClient();
  const [{ data: ownedLeads }, { data: assignedLeads }] = await Promise.all([
    admin
      .from("leads")
      .select("id")
      .or(
        [
          `current_owner_id.eq.${session.userId}`,
          `cre_id.eq.${session.userId}`,
          `sales_executive_id.eq.${session.userId}`,
        ].join(","),
      ),
    admin
      .from("lead_assignments")
      .select("lead_id")
      .eq("assigned_to", session.userId)
      .eq("is_current", true),
  ]);

  return Array.from(
    new Set([
      ...((ownedLeads || []) as { id: string }[]).map((lead) => lead.id),
      ...((assignedLeads || []) as { lead_id: string }[]).map((assignment) => assignment.lead_id),
    ]),
  );
}

function money(value: unknown) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, amount) : 0;
}

function chunkArray<T>(items: T[], size = 100) {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function getFinanceNumber(finance: Record<string, unknown> | null, keys: string[]) {
  for (const key of keys) {
    const value = finance?.[key];
    if (value !== null && value !== undefined && value !== "") return money(value);
  }
  return 0;
}

function isSoldLead(lead: LeadRow, soldAmount: number) {
  const status = String(lead.status || "").trim().toLowerCase();
  return status === "sold" || status.includes("sold") || soldAmount > 0;
}

function getLeadOwner(lead: LeadRow) {
  return lead.current_owner || lead.sales_executive || lead.cre || null;
}

function toDashboardLead(lead: LeadRow): PaymentDashboardLead {
  const owner = getLeadOwner(lead);
  return {
    id: lead.id,
    cid: lead.cid,
    name: lead.name,
    status: lead.status,
    phones: Array.isArray(lead.phones) ? lead.phones : [],
    current_owner_id: lead.current_owner_id,
    cre_id: lead.cre_id,
    sales_executive_id: lead.sales_executive_id,
    owner_name: owner?.name || null,
  };
}

async function getCompanyName(admin = createAdminClient()) {
  const { data } = await admin
    .from("site_settings")
    .select("company_name")
    .eq("id", "main")
    .maybeSingle();
  return (data as { company_name?: string } | null)?.company_name || "Solution Provider";
}

function renderPaymentMessage(
  body: string,
  row: PaymentDashboardRow,
  amount: number,
  paymentMethod: string,
  paymentDate: string,
  companyName: string,
) {
  const phone = row.lead.phones[0] || "";
  const totalPaid = row.total_paid + amount;
  const totalDue = Math.max(0, row.sold_amount - totalPaid);
  return body
    .replaceAll("{lead_name}", row.lead.name || "")
    .replaceAll("{cid}", row.lead.cid || "")
    .replaceAll("{phone}", phone)
    .replaceAll("{status}", row.lead.status || "")
    .replaceAll("{owner_name}", row.lead.owner_name || "")
    .replaceAll("{company_name}", companyName)
    .replaceAll("{payment_amount}", Math.round(amount).toLocaleString())
    .replaceAll("{payment_method}", paymentMethod || "")
    .replaceAll("{payment_date}", paymentDate ? new Date(paymentDate).toLocaleDateString() : "")
    .replaceAll("{total_paid}", Math.round(totalPaid).toLocaleString())
    .replaceAll("{total_due}", Math.round(totalDue).toLocaleString())
    .replaceAll("{sold_amount}", Math.round(row.sold_amount).toLocaleString());
}

function normalizeParams(params: GetPaymentDashboardParams = {}) {
  return {
    search: String(params.search || "").trim().toLowerCase(),
    status: params.status || "all",
    ownerId: params.ownerId || "all",
    startDate: params.startDate || "",
    endDate: params.endDate || "",
    sortBy: params.sortBy || "due",
    order: params.order || "desc",
    page: Math.max(1, Number(params.page) || 1),
    pageSize: Math.min(60, Math.max(6, Number(params.pageSize) || 18)),
  };
}

async function loadEligibleRows(session: PaymentSession): Promise<ActionResult<PaymentDashboardRow[]>> {
  const admin = createAdminClient();
  const allowedLeadIds = await getAllowedLeadIds(session);
  if (allowedLeadIds && allowedLeadIds.length === 0) return { success: true, data: [] };

  const quotationRows: QuotationValueRow[] = [];
  if (allowedLeadIds) {
    for (const leadChunk of chunkArray(allowedLeadIds)) {
      const { data, error } = await admin
        .from("quotations")
        .select("id, lead_id, status, amount, total")
        .in("lead_id", leadChunk)
        .in("status", ELIGIBLE_QUOTATION_STATUSES);
      if (error) return { success: false, error: error.message };
      quotationRows.push(...((data || []) as QuotationValueRow[]));
    }
  } else {
    const { data, error } = await admin
      .from("quotations")
      .select("id, lead_id, status, amount, total")
      .in("status", ELIGIBLE_QUOTATION_STATUSES);
    if (error) return { success: false, error: error.message };
    quotationRows.push(...((data || []) as QuotationValueRow[]));
  }

  const leadIds = Array.from(new Set(quotationRows.map((quotation) => quotation.lead_id).filter(Boolean)));
  if (leadIds.length === 0) return { success: true, data: [] };

  const leadRows: LeadRow[] = [];
  const paymentRows: PaymentRow[] = [];
  const financeRows: Record<string, unknown>[] = [];

  for (const leadChunk of chunkArray(leadIds)) {
    const [leadsResult, paymentsResult, financeResult] = await Promise.all([
      admin
        .from("leads")
        .select(`
          id,
          cid,
          name,
          status,
          phones,
          finance,
          current_owner_id,
          cre_id,
          sales_executive_id,
          updated_at,
          current_owner:users!leads_current_owner_id_fkey(id, name, profile_picture),
          sales_executive:users!leads_sales_executive_id_fkey(id, name, profile_picture),
          cre:users!leads_cre_id_fkey(id, name, profile_picture)
        `)
        .in("id", leadChunk)
        .order("updated_at", { ascending: false }),
      admin
        .from("lead_payments")
        .select("*, user:users(id, name, profile_picture)")
        .in("lead_id", leadChunk)
        .order("payment_date", { ascending: false }),
      admin
        .from("lead_finance_computed")
        .select("*")
        .in("lead_id", leadChunk),
    ]);

    if (leadsResult.error) return { success: false, error: leadsResult.error.message };
    if (paymentsResult.error) return { success: false, error: paymentsResult.error.message };

    leadRows.push(...((leadsResult.data || []) as unknown as LeadRow[]));
    paymentRows.push(...((paymentsResult.data || []) as PaymentRow[]));
    if (!financeResult.error) {
      financeRows.push(...((financeResult.data || []) as Record<string, unknown>[]));
    }
  }

  const quotationsByLead = new Map<string, QuotationValueRow[]>();
  for (const quotation of quotationRows) {
    quotationsByLead.set(quotation.lead_id, [
      ...(quotationsByLead.get(quotation.lead_id) || []),
      quotation,
    ]);
  }

  const paymentsByLead = new Map<string, PaymentRow[]>();
  for (const payment of paymentRows) {
    paymentsByLead.set(payment.lead_id, [
      ...(paymentsByLead.get(payment.lead_id) || []),
      payment,
    ]);
  }

  const financeByLead = new Map<string, Record<string, unknown>>();
  for (const finance of financeRows) {
    financeByLead.set(String(finance.lead_id), finance);
  }

  const rows: PaymentDashboardRow[] = [];
  for (const lead of leadRows) {
    const quotations = quotationsByLead.get(lead.id) || [];
    if (quotations.length === 0) continue;

    const finance = financeByLead.get(lead.id) || lead.finance || {};
    const quotationTotal = quotations.reduce(
      (sum, quotation) => sum + money(quotation.total ?? quotation.amount),
      0,
    );
    const soldAmount =
      getFinanceNumber(finance, ["sold_amount", "soldAmount", "project_value", "projectValue"]) ||
      quotationTotal;

    if (!isSoldLead(lead, soldAmount)) continue;

    const payments = paymentsByLead.get(lead.id) || [];
    const totalPaid =
      getFinanceNumber(finance, ["total_payment", "totalPayment"]) ||
      payments.reduce((sum, payment) => sum + money(payment.amount), 0);
    const totalDue = Math.max(
      0,
      getFinanceNumber(finance, ["total_due", "totalDue"]) || soldAmount - totalPaid,
    );

    rows.push({
      lead: toDashboardLead(lead),
      sold_amount: soldAmount,
      quotation_total: quotationTotal,
      total_paid: totalPaid,
      total_due: totalDue,
      latest_payment: payments[0] || null,
      payment_count: payments.length,
    });
  }

  return { success: true, data: rows };
}

function filterRows(rows: PaymentDashboardRow[], params: ReturnType<typeof normalizeParams>) {
  const filtered = rows.filter((row) => {
    if (params.status === "paid" && row.total_due > 0) return false;
    if (params.status === "due" && row.total_due <= 0) return false;

    if (params.ownerId !== "all") {
      const ownerIds = [
        row.lead.current_owner_id,
        row.lead.cre_id,
        row.lead.sales_executive_id,
      ].filter(Boolean);
      if (!ownerIds.includes(params.ownerId)) return false;
    }

    if (params.search) {
      const haystack = [
        row.lead.name,
        row.lead.cid,
        row.lead.status,
        row.lead.owner_name,
        ...row.lead.phones,
      ].join(" ").toLowerCase();
      if (!haystack.includes(params.search)) return false;
    }

    if (params.startDate || params.endDate) {
      const latestDate = row.latest_payment?.payment_date;
      if (!latestDate) return false;
      const time = new Date(latestDate).getTime();
      if (params.startDate && time < new Date(params.startDate).getTime()) return false;
      if (params.endDate && time > new Date(`${params.endDate}T23:59:59`).getTime()) return false;
    }

    return true;
  });

  const direction = params.order === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    const value = (row: PaymentDashboardRow) => {
      if (params.sortBy === "paid") return row.total_paid;
      if (params.sortBy === "sold") return row.sold_amount;
      if (params.sortBy === "updated_at") {
        return new Date(row.latest_payment?.payment_date || 0).getTime();
      }
      return row.total_due;
    };
    return (value(a) - value(b)) * direction;
  });

  return filtered;
}

function buildStats(rows: PaymentDashboardRow[]) {
  const today = new Date().toISOString().slice(0, 10);
  return {
    total_collected: rows.reduce((sum, row) => sum + row.total_paid, 0),
    pending_due: rows.reduce((sum, row) => sum + row.total_due, 0),
    paid_today: rows.reduce((sum, row) => {
      const latest = row.latest_payment;
      return latest?.payment_date?.slice(0, 10) === today ? sum + latest.amount : sum;
    }, 0),
    eligible_projects: rows.length,
  };
}

function collectOwners(rows: PaymentDashboardRow[]): PaymentDashboardData["filters"]["owners"] {
  const owners = new Map<string, PaymentDashboardData["filters"]["owners"][number]>();
  for (const row of rows) {
    const ids = [row.lead.current_owner_id, row.lead.sales_executive_id, row.lead.cre_id].filter(
      Boolean,
    ) as string[];
    for (const id of ids) {
      if (!owners.has(id)) {
        owners.set(id, {
          id,
          name: row.lead.owner_name || "Assigned user",
          profile_picture: null,
        });
      }
    }
  }
  return Array.from(owners.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getPaymentDashboard(
  params: GetPaymentDashboardParams = {},
): Promise<ActionResult<PaymentDashboardData>> {
  const session = await getPaymentSession();
  if (!session.success) return session;
  const allowed = requirePayments(session.data);
  if (!allowed.success) return allowed;

  const rowsResult = await loadEligibleRows(session.data);
  if (!rowsResult.success) return rowsResult;

  const normalized = normalizeParams(params);
  const filteredRows = filterRows(rowsResult.data, normalized);
  const from = (normalized.page - 1) * normalized.pageSize;
  const pagedRows = filteredRows.slice(from, from + normalized.pageSize);

  const admin = createAdminClient();
  const [{ data: templates }, companyName] = await Promise.all([
    admin
    .from("sms_templates")
    .select("*")
    .eq("is_active", true)
    .in("purpose", ["payment_confirmation", "custom"])
      .order("name", { ascending: true }),
    getCompanyName(admin),
  ]);

  return {
    success: true,
    data: {
      rows: pagedRows,
      stats: buildStats(filteredRows),
      templates: (templates || []) as SmsTemplate[],
      filters: {
        owners: collectOwners(rowsResult.data),
        is_admin: session.data.isAdmin,
      },
      company_name: companyName,
      page: normalized.page,
      page_size: normalized.pageSize,
      total_pages: Math.max(1, Math.ceil(filteredRows.length / normalized.pageSize)),
    },
  };
}

export async function searchPaymentEligibleLeads(
  query: string,
): Promise<ActionResult<PaymentDashboardRow[]>> {
  const session = await getPaymentSession();
  if (!session.success) return session;
  const allowed = requirePayments(session.data);
  if (!allowed.success) return allowed;

  const rowsResult = await loadEligibleRows(session.data);
  if (!rowsResult.success) return rowsResult;
  const params = normalizeParams({ search: query, pageSize: 20 });
  return { success: true, data: filterRows(rowsResult.data, params).slice(0, 20) };
}

export async function recordPayment(
  input: RecordPaymentInput,
): Promise<ActionResult<RecordPaymentResult>> {
  const session = await getPaymentSession();
  if (!session.success) return session;
  const allowed = requirePayments(session.data);
  if (!allowed.success) return allowed;

  if (!input.lead_id) return { success: false, error: "Select a lead or project." };
  const amount = money(input.amount);
  if (amount <= 0) return { success: false, error: "Payment amount must be greater than zero." };
  if (!input.payment_method?.trim()) return { success: false, error: "Payment method is required." };
  if (!input.payment_date) return { success: false, error: "Payment date is required." };

  const eligibleRows = await loadEligibleRows(session.data);
  if (!eligibleRows.success) return eligibleRows;
  const row = eligibleRows.data.find((item) => item.lead.id === input.lead_id);
  if (!row) {
    return {
      success: false,
      error: "This lead is not eligible for payment or is not accessible to you.",
    };
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("lead_payments")
    .insert({
      lead_id: input.lead_id,
      recorded_by: session.data.userId,
      amount,
      payment_method: input.payment_method.trim(),
      payment_date: new Date(input.payment_date).toISOString(),
      payment_status: input.payment_status || "Paid",
      payment_note: input.payment_note || null,
    })
    .select("*, user:users(id, name, profile_picture)")
    .single();

  if (error) return { success: false, error: error.message };
  const payment = data as LeadPayment;

  logLeadActivity({
    leadId: input.lead_id,
    actorId: session.data.userId,
    action: "lead.payment_recorded",
    metadata: {
      payment_id: payment.id,
      amount,
      method: input.payment_method,
      status: input.payment_status || "Paid",
    },
  });

  let sms: RecordPaymentResult["sms"] = null;
  let smsError: string | null = null;

  if (input.send_confirmation) {
    const phone = input.confirmation_phone || row.lead.phones[0] || "";
    const body = (input.confirmation_message || "").trim();
    if (!phone) {
      smsError = "Lead has no phone number for confirmation SMS.";
    } else if (!body) {
      smsError = "Confirmation SMS message is empty.";
    } else {
      const smsResult = await sendPaymentConfirmationSms({
        purpose: "payment_confirmation",
        lead_id: input.lead_id,
        payment_id: payment.id,
        template_id: input.sms_template_id || null,
        recipient_name: row.lead.name,
        recipient_phone: phone,
        message_body: body,
      });

      if (smsResult.success) {
        sms = smsResult.data;
        logLeadActivity({
          leadId: input.lead_id,
          actorId: session.data.userId,
          action: "lead.sms_sent",
          metadata: {
            sms_message_id: smsResult.data.message_id,
            payment_id: payment.id,
            template_id: input.sms_template_id || null,
            recipient_phone: smsResult.data.recipient_phone,
            message_body: body,
            provider_message_id: smsResult.data.provider_message_id,
          },
        });
      } else {
        smsError = smsResult.error;
      }
    }
  }

  updateTag(CACHE_TAGS.PAYMENTS);
  updateTag(CACHE_TAGS.LEAD_DETAILS(input.lead_id));
  updateTag(CACHE_TAGS.LEAD_ACTIVITY(input.lead_id));
  revalidatePath("/payments");
  revalidatePath(`/leads/${input.lead_id}`);
  revalidatePath("/reports");

  return {
    success: true,
    data: {
      payment,
      sms,
      sms_error: smsError,
    },
  };
}

export async function renderDefaultPaymentConfirmation(input: {
  lead_id: string;
  amount: number;
  payment_method: string;
  payment_date: string;
  template_body?: string;
}): Promise<ActionResult<string>> {
  const session = await getPaymentSession();
  if (!session.success) return session;
  const allowed = requirePayments(session.data);
  if (!allowed.success) return allowed;

  const rowsResult = await loadEligibleRows(session.data);
  if (!rowsResult.success) return rowsResult;
  const row = rowsResult.data.find((item) => item.lead.id === input.lead_id);
  if (!row) return { success: false, error: "Lead is not eligible for payment." };

  const companyName = await getCompanyName();
  return {
    success: true,
    data: renderPaymentMessage(
      input.template_body || DEFAULT_PAYMENT_MESSAGE,
      row,
      money(input.amount),
      input.payment_method,
      input.payment_date,
      companyName,
    ),
  };
}
