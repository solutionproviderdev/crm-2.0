"use server";

import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { CACHE_TAGS } from "@/lib/cache-tags";
import type { PermissionMap } from "@/lib/permissions";
import { logLeadActivity } from "@/lib/lead-activity-logger";
import type {
  ActionResult,
  SendBulkSmsResult,
  SendLeadSmsInput,
  SendSmsInput,
  SendSmsResult,
  SmsLabel,
  SmsMessageLog,
  SmsMessageType,
  SmsProvider,
  SmsProviderPublic,
  SmsSettingsData,
  SmsTemplate,
  SmsUtilityData,
  SmsUtilityLead,
  UpsertSmsProviderInput,
  UpsertSmsTemplateInput,
} from "@/lib/types";

interface SessionContext {
  userId: string;
  isAdmin: boolean;
  canManageSms: boolean;
  canUseUtilitySms: boolean;
  canManagePayments: boolean;
}

interface ProviderSendResult {
  success: boolean;
  providerMessageId: string | null;
  response: Record<string, unknown>;
  errorCode: string | null;
  errorMessage: string | null;
}

interface SmsProviderAdapter {
  sendText(input: {
    provider: SmsProvider;
    apiKey: string;
    recipientPhone: string;
    messageBody: string;
    messageType: SmsMessageType;
    label: SmsLabel;
  }): Promise<ProviderSendResult>;
  getBalance(provider: SmsProvider, apiKey: string): Promise<ActionResult<string>>;
  getPrice(provider: SmsProvider, apiKey: string): Promise<ActionResult<string>>;
  normalizeError(codeOrMessage: string): string;
}

const MRAM_ERROR_MESSAGES: Record<string, string> = {
  "1002": "Sender ID or masking was not found.",
  "1003": "API key was not found.",
  "1004": "The provider marked this SMS as spam.",
  "1005": "Provider internal error.",
  "1006": "Provider internal error.",
  "1007": "SMS balance is insufficient.",
  "1008": "Message body is empty.",
  "1009": "Message type is missing.",
  "1010": "Invalid provider username or password.",
  "1011": "Invalid provider user ID.",
  "1012": "Invalid phone number.",
  "1013": "Provider API limit reached.",
  "1014": "No matching SMS template.",
  "1015": "SMS content validation failed.",
  "1016": "Current IP address is not allowed by provider.",
  "1019": "SMS purpose is missing.",
};

function getEncryptionKey() {
  const secret = process.env.SMS_CREDENTIAL_ENCRYPTION_KEY;
  if (!secret?.trim()) {
    throw new Error("SMS_CREDENTIAL_ENCRYPTION_KEY is not configured.");
  }
  return createHash("sha256").update(secret).digest();
}

function encryptSecret(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decryptSecret(value: string) {
  const [version, iv, tag, encrypted] = value.split(":");
  if (version !== "v1" || !iv || !tag || !encrypted) {
    throw new Error("SMS provider credential format is invalid.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function maskApiKey(encryptedKey: string) {
  try {
    const key = decryptSecret(encryptedKey);
    if (key.length <= 8) return "••••••••";
    return `${key.slice(0, 6)}••••••••${key.slice(-4)}`;
  } catch {
    return "••••••••";
  }
}

function toPublicProvider(provider: SmsProvider): SmsProviderPublic {
  return {
    id: provider.id,
    provider_key: provider.provider_key,
    name: provider.name,
    sender_id: provider.sender_id,
    default_label: provider.default_label,
    is_active: provider.is_active,
    last_tested_at: provider.last_tested_at,
    created_by: provider.created_by,
    created_at: provider.created_at,
    updated_at: provider.updated_at,
    masked_api_key: maskApiKey(provider.api_key_encrypted),
  };
}

async function getSessionContext(): Promise<ActionResult<SessionContext>> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { success: false, error: "Unauthorized." };

  const admin = createAdminClient();
  const { data: profile, error } = await admin
    .from("users")
    .select("type, role:roles(permissions)")
    .eq("id", user.id)
    .maybeSingle();

  if (error) return { success: false, error: error.message };

  const profileRow = profile as {
    type?: string | null;
    role?: { permissions?: PermissionMap | null } | { permissions?: PermissionMap | null }[] | null;
  } | null;
  const role = Array.isArray(profileRow?.role) ? profileRow.role[0] : profileRow?.role;
  const permissions = role?.permissions || {};
  const isAdmin = profileRow?.type === "Admin";
  const canManageSms =
    isAdmin || Boolean(permissions.Settings?.["Text Message Integrations"]);
  const canUseUtilitySms =
    isAdmin || Boolean(permissions.Utility?.["Text Messages"]);
  const canManagePayments =
    isAdmin || Boolean(permissions.Payments?.["Manage Payments"]);

  return {
    success: true,
    data: {
      userId: user.id,
      isAdmin,
      canManageSms,
      canUseUtilitySms,
      canManagePayments,
    },
  };
}

function requireSmsAdmin(session: SessionContext): ActionResult<null> {
  if (!session.canManageSms) {
    return {
      success: false,
      error: "You do not have permission to manage text message integrations.",
    };
  }
  return { success: true, data: null };
}

function requireUtilitySms(session: SessionContext): ActionResult<null> {
  if (!session.canUseUtilitySms) {
    return {
      success: false,
      error: "You do not have permission to use text message utilities.",
    };
  }
  return { success: true, data: null };
}

function requirePaymentSms(session: SessionContext): ActionResult<null> {
  if (!session.canManagePayments && !session.canUseUtilitySms) {
    return {
      success: false,
      error: "You do not have permission to send payment confirmation messages.",
    };
  }
  return { success: true, data: null };
}

function normalizePhoneBD(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("01")) return `88${digits}`;
  if (digits.length === 13 && digits.startsWith("8801")) return digits;
  if (digits.length === 14 && digits.startsWith("08801")) return digits.slice(1);
  return null;
}

function detectMessageType(message: string): SmsMessageType {
  return /[^\u0000-\u007F]/.test(message) ? "unicode" : "text";
}

function parseMramResponse(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  if (!trimmed) return { raw: "" };
  try {
    const parsed = JSON.parse(trimmed);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : { raw: trimmed };
  } catch {
    return { raw: trimmed };
  }
}

function extractProviderMessageId(response: Record<string, unknown>) {
  const candidates = [
    response.SMS_ID,
    response.sms_id,
    response.id,
    response.message_id,
    response.sid,
  ];
  const value = candidates.find(candidate => candidate !== undefined && candidate !== null);
  return value === undefined ? null : String(value);
}

function extractMramErrorCode(response: Record<string, unknown>) {
  const values = [
    response.error,
    response.error_code,
    response.code,
    response.status,
    response.raw,
  ].map(value => String(value ?? ""));

  for (const value of values) {
    const match = value.match(/\b10\d{2}\b/);
    if (match) return match[0];
  }
  return null;
}

const mramSmsAdapter: SmsProviderAdapter = {
  async sendText(input) {
    const params = new URLSearchParams({
      api_key: input.apiKey,
      type: input.messageType,
      contacts: input.recipientPhone,
      senderid: input.provider.sender_id,
      msg: input.messageBody,
      label: input.label,
    });

    try {
      const response = await fetch(`https://msg.mram.com.bd/smsapi?${params.toString()}`, {
        method: "POST",
      });
      const raw = await response.text();
      const payload = {
        ...parseMramResponse(raw),
        http_status: response.status,
      };
      const errorCode = response.ok ? extractMramErrorCode(payload) : String(response.status);
      const providerMessageId = errorCode ? null : extractProviderMessageId(payload);
      const success = response.ok && !errorCode;

      return {
        success,
        providerMessageId,
        response: payload,
        errorCode,
        errorMessage: errorCode ? this.normalizeError(errorCode) : null,
      };
    } catch (error) {
      return {
        success: false,
        providerMessageId: null,
        response: { error: error instanceof Error ? error.message : "Network error" },
        errorCode: "NETWORK_ERROR",
        errorMessage: "Could not reach the SMS provider.",
      };
    }
  },

  async getBalance(_provider, apiKey) {
    try {
      const response = await fetch(`https://msg.mram.com.bd/miscapi/${encodeURIComponent(apiKey)}/getBalance`, {
        method: "GET",
      });
      const text = await response.text();
      if (!response.ok) return { success: false, error: `Balance check failed (${response.status}).` };
      return { success: true, data: text.trim() };
    } catch {
      return { success: false, error: "Could not reach the SMS provider." };
    }
  },

  async getPrice(_provider, apiKey) {
    try {
      const response = await fetch(`https://msg.mram.com.bd/miscapi/${encodeURIComponent(apiKey)}/getPrice`, {
        method: "GET",
      });
      const text = await response.text();
      if (!response.ok) return { success: false, error: `Price check failed (${response.status}).` };
      return { success: true, data: text.trim() };
    } catch {
      return { success: false, error: "Could not reach the SMS provider." };
    }
  },

  normalizeError(codeOrMessage) {
    return MRAM_ERROR_MESSAGES[codeOrMessage] || codeOrMessage || "SMS provider rejected the message.";
  },
};

function getAdapter(providerKey: string): SmsProviderAdapter {
  if (providerKey === "mram") return mramSmsAdapter;
  throw new Error(`Unsupported SMS provider: ${providerKey}`);
}

function revalidateSmsSettings() {
  updateTag(CACHE_TAGS.SMS_PROVIDERS);
  updateTag(CACHE_TAGS.SMS_MESSAGES);
  revalidatePath("/settings/text-message-integrations");
}

function revalidateSmsUtility() {
  updateTag(CACHE_TAGS.SMS_MESSAGES);
  updateTag(CACHE_TAGS.SMS_TEMPLATES);
  updateTag(CACHE_TAGS.SMS_UTILITY);
  revalidatePath("/utility/text-messages");
}

export async function getSmsSettingsData(): Promise<ActionResult<SmsSettingsData>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireSmsAdmin(session.data);
  if (!allowed.success) return allowed;

  const admin = createAdminClient();
  const { data: providers, error: providersError } = await admin
    .from("sms_providers")
    .select("*")
    .order("created_at", { ascending: false });

  if (providersError) return { success: false, error: providersError.message };

  return {
    success: true,
    data: {
      providers: ((providers || []) as SmsProvider[]).map(toPublicProvider),
      recent_messages: [],
    },
  };
}

export async function upsertSmsProvider(
  input: UpsertSmsProviderInput,
): Promise<ActionResult<SmsProviderPublic>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireSmsAdmin(session.data);
  if (!allowed.success) return allowed;

  const name = input.name.trim();
  const senderId = input.sender_id.trim();
  const apiKey = input.api_key?.trim();
  if (!name) return { success: false, error: "Provider name is required." };
  if (!senderId) return { success: false, error: "Approved sender ID is required." };
  if (!input.id && !apiKey) return { success: false, error: "API key is required." };

  const admin = createAdminClient();
  const basePayload = {
    name,
    provider_key: input.provider_key || "mram",
    sender_id: senderId,
    default_label: input.default_label || "transactional",
    is_active: Boolean(input.is_active),
  };
  let payload: typeof basePayload | (typeof basePayload & { api_key_encrypted: string });
  try {
    payload = apiKey
      ? { ...basePayload, api_key_encrypted: encryptSecret(apiKey) }
      : basePayload;
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "SMS credential encryption failed.",
    };
  }

  const mutation = input.id
    ? admin
        .from("sms_providers")
        .update({
          ...payload,
          updated_at: new Date().toISOString(),
        })
        .eq("id", input.id)
        .select("*")
        .single()
    : admin
        .from("sms_providers")
        .insert({ ...payload, created_by: session.data.userId })
        .select("*")
        .single();

  const { data, error } = await mutation;
  if (error) return { success: false, error: error.message };
  if (!data) return { success: false, error: "Provider could not be saved." };

  revalidateSmsSettings();
  return { success: true, data: toPublicProvider(data as SmsProvider) };
}

export async function toggleSmsProvider(
  providerId: string,
  isActive: boolean,
): Promise<ActionResult<SmsProviderPublic>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireSmsAdmin(session.data);
  if (!allowed.success) return allowed;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sms_providers")
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq("id", providerId)
    .select("*")
    .single();

  if (error) return { success: false, error: error.message };
  if (!data) return { success: false, error: "Provider not found." };

  revalidateSmsSettings();
  return { success: true, data: toPublicProvider(data as SmsProvider) };
}

async function loadProvider(providerId?: string) {
  const admin = createAdminClient();
  const query = admin
    .from("sms_providers")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });

  const { data, error } = providerId
    ? await query.eq("id", providerId).limit(1)
    : await query.eq("provider_key", "mram").limit(1);

  if (error) return { success: false as const, error: error.message };
  const provider = (data || [])[0] as SmsProvider | undefined;
  if (!provider) return { success: false as const, error: "No active SMS provider is configured." };
  return { success: true as const, data: provider };
}

async function sendSmsWithSession(
  session: SessionContext,
  input: SendSmsInput,
): Promise<ActionResult<SendSmsResult>> {
  const phone = normalizePhoneBD(input.recipient_phone);
  if (!phone) return { success: false, error: "Enter a valid Bangladesh phone number." };

  const messageBody = input.message_body.trim();
  if (!messageBody) return { success: false, error: "Message body is required." };

  const providerResult = await loadProvider(input.provider_id);
  if (!providerResult.success) return { success: false, error: providerResult.error };

  const provider = providerResult.data;
  let apiKey: string;
  try {
    apiKey = decryptSecret(provider.api_key_encrypted);
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "SMS credential decryption failed.",
    };
  }
  const messageType = detectMessageType(messageBody);
  const label = input.label || provider.default_label || "transactional";
  const adapter = getAdapter(provider.provider_key);
  const sendResult = await adapter.sendText({
    provider,
    apiKey,
    recipientPhone: phone,
    messageBody,
    messageType,
    label,
  });

  const admin = createAdminClient();
  const { data: log, error: logError } = await admin
    .from("sms_messages")
    .insert({
      provider_id: provider.id,
      lead_id: input.lead_id || null,
      template_id: input.template_id || null,
      payment_id: input.payment_id || null,
      recipient_name: input.recipient_name || null,
      purpose: input.purpose || "custom",
      recipient_phone: phone,
      message_body: messageBody,
      message_type: messageType,
      label,
      status: sendResult.success ? "sent" : "failed",
      provider_message_id: sendResult.providerMessageId,
      provider_response: sendResult.response,
      error_code: sendResult.errorCode,
      error_message: sendResult.errorMessage,
      sent_by: session.userId,
    })
    .select("*")
    .single();

  if (logError) return { success: false, error: logError.message };

  if (sendResult.success) {
    await admin
      .from("sms_providers")
      .update({ last_tested_at: input.purpose === "test" ? new Date().toISOString() : provider.last_tested_at })
      .eq("id", provider.id);
  }

  revalidateSmsSettings();

  if (!sendResult.success) {
    return {
      success: false,
      error: sendResult.errorMessage || "SMS could not be sent.",
    };
  }

  return {
    success: true,
    data: {
      message_id: log.id,
      lead_id: input.lead_id || null,
      payment_id: input.payment_id || null,
      provider_message_id: sendResult.providerMessageId,
      recipient_phone: phone,
      message_type: messageType,
      status: "sent",
    },
  };
}

export async function sendSms(input: SendSmsInput): Promise<ActionResult<SendSmsResult>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireUtilitySms(session.data);
  if (!allowed.success) return allowed;
  return sendSmsWithSession(session.data, input);
}

async function getCompanyName(admin = createAdminClient()) {
  const { data } = await admin
    .from("site_settings")
    .select("company_name")
    .eq("id", "main")
    .maybeSingle();
  return (data as { company_name?: string } | null)?.company_name || "";
}

async function getAllowedLeadIds(session: SessionContext) {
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

function smsMessageSelect() {
  return `
    *,
    lead:leads(id, name, cid, status),
    template:sms_templates(id, name),
    payment:lead_payments(id, amount, payment_method, payment_date),
    sent_by_user:users!sms_messages_sent_by_fkey(id, name, profile_picture)
  `;
}

export async function getSmsUtilityData(): Promise<ActionResult<SmsUtilityData>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireUtilitySms(session.data);
  if (!allowed.success) return allowed;

  const admin = createAdminClient();
  const allowedLeadIds = await getAllowedLeadIds(session.data);

  let messagesQuery = admin
    .from("sms_messages")
    .select(smsMessageSelect())
    .order("created_at", { ascending: false })
    .limit(30);

  if (allowedLeadIds) {
    if (allowedLeadIds.length === 0) {
      messagesQuery = messagesQuery.eq("sent_by", session.data.userId);
    } else {
      messagesQuery = messagesQuery.or(
        `sent_by.eq.${session.data.userId},lead_id.in.(${allowedLeadIds.join(",")})`,
      );
    }
  }

  const [providersResult, templatesResult, messagesResult] = await Promise.all([
    admin
      .from("sms_providers")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false }),
    admin
      .from("sms_templates")
      .select("*")
      .order("created_at", { ascending: false }),
    messagesQuery,
  ]);

  if (providersResult.error) return { success: false, error: providersResult.error.message };
  if (templatesResult.error) return { success: false, error: templatesResult.error.message };
  if (messagesResult.error) return { success: false, error: messagesResult.error.message };

  const messages = (messagesResult.data || []) as unknown as SmsMessageLog[];
  const templates = (templatesResult.data || []) as SmsTemplate[];

  return {
    success: true,
    data: {
      providers: ((providersResult.data || []) as SmsProvider[]).map(toPublicProvider),
      templates,
      recent_messages: messages,
      stats: {
        sent_count: messages.filter((message) => message.status === "sent").length,
        failed_count: messages.filter((message) => message.status === "failed").length,
        template_count: templates.filter((template) => template.is_active).length,
      },
    },
  };
}

export async function searchSmsLeads(queryText: string): Promise<ActionResult<SmsUtilityLead[]>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireUtilitySms(session.data);
  if (!allowed.success) return allowed;

  const q = queryText.trim();
  if (q.length < 2) return { success: true, data: [] };

  const admin = createAdminClient();
  const allowedLeadIds = await getAllowedLeadIds(session.data);
  if (allowedLeadIds && allowedLeadIds.length === 0) return { success: true, data: [] };

  const safeQuery = q.replace(/[{},]/g, " ");
  const filters = [`name.ilike.%${safeQuery}%`, `cid.ilike.%${safeQuery}%`];
  if (/^[+\d\s()-]+$/.test(q)) filters.push(`phones.cs.{${q.replace(/[{}"]/g, "")}}`);

  let leadQuery = admin
    .from("leads")
    .select(`
      id,
      name,
      cid,
      phones,
      status,
      current_owner_id,
      cre_id,
      sales_executive_id,
      current_owner:users!leads_current_owner_id_fkey(id, name),
      sales_executive:users!leads_sales_executive_id_fkey(id, name),
      cre:users!leads_cre_id_fkey(id, name)
    `)
    .or(filters.join(","))
    .order("created_at", { ascending: false })
    .limit(20);

  if (allowedLeadIds) leadQuery = leadQuery.in("id", allowedLeadIds);

  const { data, error } = await leadQuery;
  if (error) return { success: false, error: error.message };

  return {
    success: true,
    data: ((data || []) as Array<Record<string, unknown>>).map((lead) => {
      const currentOwner = lead.current_owner as { name?: string } | null;
      const salesExecutive = lead.sales_executive as { name?: string } | null;
      const cre = lead.cre as { name?: string } | null;
      return {
        id: String(lead.id),
        name: String(lead.name || ""),
        cid: (lead.cid as string | null) || null,
        phones: Array.isArray(lead.phones) ? lead.phones as string[] : [],
        status: (lead.status as string | null) || null,
        current_owner_id: (lead.current_owner_id as string | null) || null,
        cre_id: (lead.cre_id as string | null) || null,
        sales_executive_id: (lead.sales_executive_id as string | null) || null,
        owner_name: currentOwner?.name || salesExecutive?.name || cre?.name || null,
      };
    }),
  };
}

export async function upsertSmsTemplate(
  input: UpsertSmsTemplateInput,
): Promise<ActionResult<SmsTemplate>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireUtilitySms(session.data);
  if (!allowed.success) return allowed;

  const name = input.name.trim();
  const body = input.body.trim();
  if (!name) return { success: false, error: "Template name is required." };
  if (!body) return { success: false, error: "Template body is required." };

  const admin = createAdminClient();
  const payload = {
    name,
    body,
    purpose: input.purpose || "custom",
    is_active: Boolean(input.is_active),
    updated_at: new Date().toISOString(),
  };

  const mutation = input.id
    ? admin.from("sms_templates").update(payload).eq("id", input.id).select("*").single()
    : admin.from("sms_templates").insert({ ...payload, created_by: session.data.userId }).select("*").single();

  const { data, error } = await mutation;
  if (error) return { success: false, error: error.message };
  revalidateSmsUtility();
  return { success: true, data: data as SmsTemplate };
}

export async function deleteSmsTemplate(id: string): Promise<ActionResult<SmsTemplate>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireUtilitySms(session.data);
  if (!allowed.success) return allowed;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sms_templates")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return { success: false, error: error.message };
  revalidateSmsUtility();
  return { success: true, data: data as SmsTemplate };
}

export async function sendCustomSms(input: SendSmsInput): Promise<ActionResult<SendSmsResult>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireUtilitySms(session.data);
  if (!allowed.success) return allowed;

  const result = await sendSmsWithSession(session.data, {
    ...input,
    lead_id: null,
    purpose: input.purpose || "custom",
  });
  revalidateSmsUtility();
  return result;
}

function renderLeadTemplate(
  body: string,
  lead: SmsUtilityLead,
  phone: string,
  companyName: string,
) {
  return body
    .replaceAll("{lead_name}", lead.name || "")
    .replaceAll("{cid}", lead.cid || "")
    .replaceAll("{phone}", phone || "")
    .replaceAll("{status}", lead.status || "")
    .replaceAll("{owner_name}", lead.owner_name || "")
    .replaceAll("{company_name}", companyName || "");
}

export async function sendLeadSms(
  input: SendLeadSmsInput,
): Promise<ActionResult<SendBulkSmsResult>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireUtilitySms(session.data);
  if (!allowed.success) return allowed;

  const leadIds = Array.from(new Set(input.lead_ids.filter(Boolean)));
  if (leadIds.length === 0) return { success: false, error: "Select at least one lead." };
  const body = input.message_body.trim();
  if (!body) return { success: false, error: "Message body is required." };

  const admin = createAdminClient();
  const allowedLeadIds = await getAllowedLeadIds(session.data);
  const blockedLeadIds = allowedLeadIds
    ? leadIds.filter((leadId) => !allowedLeadIds.includes(leadId))
    : [];
  if (blockedLeadIds.length > 0) {
    return { success: false, error: "One or more selected leads are not accessible." };
  }

  const { data: leadsData, error: leadsError } = await admin
    .from("leads")
    .select(`
      id,
      name,
      cid,
      phones,
      status,
      current_owner_id,
      cre_id,
      sales_executive_id,
      current_owner:users!leads_current_owner_id_fkey(id, name),
      sales_executive:users!leads_sales_executive_id_fkey(id, name),
      cre:users!leads_cre_id_fkey(id, name)
    `)
    .in("id", leadIds);

  if (leadsError) return { success: false, error: leadsError.message };

  let templateName: string | null = null;
  if (input.template_id) {
    const { data: template } = await admin
      .from("sms_templates")
      .select("name")
      .eq("id", input.template_id)
      .maybeSingle();
    templateName = (template as { name?: string } | null)?.name || null;
  }

  const companyName = await getCompanyName(admin);
  const sent: SendSmsResult[] = [];
  const failed: SendBulkSmsResult["failed"] = [];

  for (const row of (leadsData || []) as Array<Record<string, unknown>>) {
    const currentOwner = row.current_owner as { name?: string } | null;
    const salesExecutive = row.sales_executive as { name?: string } | null;
    const cre = row.cre as { name?: string } | null;
    const lead: SmsUtilityLead = {
      id: String(row.id),
      name: String(row.name || ""),
      cid: (row.cid as string | null) || null,
      phones: Array.isArray(row.phones) ? row.phones as string[] : [],
      status: (row.status as string | null) || null,
      current_owner_id: (row.current_owner_id as string | null) || null,
      cre_id: (row.cre_id as string | null) || null,
      sales_executive_id: (row.sales_executive_id as string | null) || null,
      owner_name: currentOwner?.name || salesExecutive?.name || cre?.name || null,
    };
    const rawPhone = lead.phones[0] || "";
    if (!rawPhone) {
      failed.push({ lead_id: lead.id, recipient_name: lead.name, error: "Lead has no phone number." });
      continue;
    }

    const renderedBody = renderLeadTemplate(body, lead, rawPhone, companyName);
    const result = await sendSmsWithSession(session.data, {
      provider_id: input.provider_id,
      purpose: input.purpose || "custom",
      lead_id: lead.id,
      template_id: input.template_id || null,
      recipient_name: lead.name,
      recipient_phone: rawPhone,
      message_body: renderedBody,
      label: input.label,
    });

    if (!result.success) {
      failed.push({
        lead_id: lead.id,
        recipient_phone: rawPhone,
        recipient_name: lead.name,
        error: result.error,
      });
      continue;
    }

    sent.push(result.data);
    logLeadActivity({
      leadId: lead.id,
      actorId: session.data.userId,
      action: "lead.sms_sent",
      metadata: {
        sms_message_id: result.data.message_id,
        template_id: input.template_id || null,
        template_name: templateName,
        recipient_phone: result.data.recipient_phone,
        message_body: renderedBody,
        provider_message_id: result.data.provider_message_id,
      },
    });
  }

  revalidateSmsUtility();
  for (const leadId of leadIds) {
    updateTag(CACHE_TAGS.LEAD_ACTIVITY(leadId));
    updateTag(CACHE_TAGS.LEAD_DETAILS(leadId));
    revalidatePath(`/leads/${leadId}`);
  }

  if (sent.length === 0) {
    return {
      success: false,
      error: failed[0]?.error || "No SMS messages were sent.",
    };
  }

  return { success: true, data: { sent, failed } };
}

export async function sendTestSms(input: {
  provider_id?: string;
  recipient_phone: string;
  message_body: string;
}): Promise<ActionResult<SendSmsResult>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireSmsAdmin(session.data);
  if (!allowed.success) return allowed;

  return sendSmsWithSession(session.data, {
    provider_id: input.provider_id,
    purpose: "test",
    recipient_phone: input.recipient_phone,
    message_body: input.message_body,
  });
}

export async function sendPaymentConfirmationSms(
  input: SendSmsInput,
): Promise<ActionResult<SendSmsResult>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requirePaymentSms(session.data);
  if (!allowed.success) return allowed;

  return sendSmsWithSession(session.data, {
    ...input,
    purpose: "payment_confirmation",
  });
}

export async function refreshSmsProviderBalance(
  providerId: string,
): Promise<ActionResult<string>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireSmsAdmin(session.data);
  if (!allowed.success) return allowed;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sms_providers")
    .select("*")
    .eq("id", providerId)
    .single();

  if (error) return { success: false, error: error.message };
  if (!data) return { success: false, error: "Provider not found." };

  const provider = data as SmsProvider;
  try {
    return getAdapter(provider.provider_key).getBalance(provider, decryptSecret(provider.api_key_encrypted));
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "SMS credential decryption failed.",
    };
  }
}

export async function refreshSmsProviderPrice(
  providerId: string,
): Promise<ActionResult<string>> {
  const session = await getSessionContext();
  if (!session.success) return session;
  const allowed = requireSmsAdmin(session.data);
  if (!allowed.success) return allowed;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("sms_providers")
    .select("*")
    .eq("id", providerId)
    .single();

  if (error) return { success: false, error: error.message };
  if (!data) return { success: false, error: "Provider not found." };

  const provider = data as SmsProvider;
  try {
    return getAdapter(provider.provider_key).getPrice(provider, decryptSecret(provider.api_key_encrypted));
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "SMS credential decryption failed.",
    };
  }
}

export async function getLeadSmsMessages(leadId: string): Promise<ActionResult<SmsMessageLog[]>> {
  const session = await getSessionContext();
  if (!session.success) return session;

  const admin = createAdminClient();
  if (!session.data.isAdmin) {
    const allowedLeadIds = await getAllowedLeadIds(session.data);
    if (!allowedLeadIds?.includes(leadId)) {
      return { success: false, error: "You do not have access to this lead's messages." };
    }
  }

  const { data, error } = await admin
    .from("sms_messages")
    .select(smsMessageSelect())
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return { success: false, error: error.message };
  return { success: true, data: (data || []) as unknown as SmsMessageLog[] };
}
