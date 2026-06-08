import type { PermissionMap } from "./permissions";

// ── Database Row Types (what Supabase returns) ─────────────────────────────

export type UserType = "Admin" | "Operator";
export type UserGender = "Male" | "Female" | "Other";
import type { EmploymentStatusValue, AccountStatusValue } from "@/constants/employeeStatus";

export type DocumentType =
  | "resume"
  | "nid_copy"
  | "academic_document"
  | "bank_account"
  | "agreement"
  | "other";

export interface Department {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  department_id: string | null;
  name: string;
  description: string | null;
  permissions: PermissionMap;
  created_at: string;
  updated_at: string;
  // joined
  department?: Department | null;
}

export interface User {
  id: string;
  type: UserType;
  account_status: AccountStatusValue;
  employment_status: EmploymentStatusValue;
  name: string;
  nickname: string | null;
  email: string;
  personal_phone: string | null;
  office_phone: string | null;
  gender: UserGender | null;
  address: string | null;
  date_of_birth: string | null;
  department_id: string | null;
  role_id: string | null;
  joining_date: string | null;
  current_salary: number | null;
  working_procedure: string | null;
  profile_picture: string | null;
  cover_photo: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_relation: string | null;
  created_at: string;
  updated_at: string;
  theme_preference: "light" | "dark" | "system";
  // joined
  department?: Department | null;
  role?: Role | null;
  social_links?: UserSocialLink[];
  documents?: UserDocument[];
}

export interface UserDocument {
  id: string;
  user_id: string;
  type: DocumentType;
  label: string | null;
  storage_path: string;
  created_at: string;
}

export interface UserSocialLink {
  id: string;
  user_id: string;
  platform: string;
  url: string;
  created_at: string;
}

export interface UserActivityLog {
  id: string;
  user_id: string;
  activity: string;
  created_at: string;
}

export interface LeadActivityLog {
  id: string;
  lead_id: string;
  actor_id: string | null;
  /** Typed action identifier, e.g. "lead.status_changed" */
  action: string;
  /** Structured context: old/new values, amounts, assignees, etc. */
  metadata: Record<string, unknown>;
  created_at: string;
  // joined
  actor?: Pick<User, "id" | "name" | "profile_picture"> | null;
  lead?: Pick<Lead, "id" | "name" | "cid"> | null;
}

export type LifecycleStageCode = "lead" | "client" | "project";

export interface LifecycleStatusOption {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sort_order: number;
  default_department_id: string | null;
  is_terminal: boolean;
  is_conversion_point: boolean;
}

export interface LifecycleStatusGroup {
  id: string;
  code: LifecycleStageCode;
  name: string;
  description: string | null;
  sort_order: number;
  statuses: LifecycleStatusOption[];
}

export interface LifecycleTransitionRule {
  id: string;
  from_status_id: string | null;
  to_status_id: string;
  allowed_department_id: string | null;
  allowed_role_id: string | null;
  requires_note: boolean;
  requires_assignment: boolean;
  requires_follow_up: boolean;
}

export type LeadEventType =
  | "status_change"
  | "assignment"
  | "follow_up"
  | "meeting"
  | "support_request"
  | "comment";

export interface LeadLifecycleStatusHistory {
  id: string;
  lead_id: string;
  from_stage_id: string | null;
  to_stage_id: string | null;
  from_status_id: string | null;
  to_status_id: string | null;
  changed_by: string | null;
  changed_at: string;
  event_type: LeadEventType;
  note: string | null;
  metadata: Record<string, unknown>;
  from_stage?: Pick<LifecycleStatusGroup, "id" | "code" | "name"> | null;
  to_stage?: Pick<LifecycleStatusGroup, "id" | "code" | "name"> | null;
  from_status?: Pick<LifecycleStatusOption, "id" | "code" | "name"> | null;
  to_status?: Pick<LifecycleStatusOption, "id" | "code" | "name"> | null;
  changed_by_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
}

export interface LeadLifecycleAssignment {
  id: string;
  lead_id: string;
  stage_id: string | null;
  status_id: string | null;
  department_id: string | null;
  assigned_to: string | null;
  assigned_by: string | null;
  assigned_at: string;
  unassigned_at: string | null;
  is_current: boolean;
  reason: string | null;
  metadata: Record<string, unknown>;
  stage?: Pick<LifecycleStatusGroup, "id" | "code" | "name"> | null;
  status?: Pick<LifecycleStatusOption, "id" | "code" | "name"> | null;
  department?: Department | null;
  assigned_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
  assigned_by_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
}

export interface LeadLifecycleTimeline {
  statusHistory: LeadLifecycleStatusHistory[];
  assignments: LeadLifecycleAssignment[];
}

export interface WorkspaceLeadSummary {
  id: string;
  cid: string | null;
  name: string;
  status: string;
  current_status_id?: string | null;
  current_owner_id?: string | null;
  current_department_id?: string | null;
  priority?: "low" | "normal" | "high" | "urgent";
  source: LeadSource;
  phones: string[];
  created_at: string;
  current_owner?: Pick<User, "id" | "name" | "profile_picture"> | null;
  cre?: Pick<User, "id" | "name" | "profile_picture"> | null;
  sales_executive?: Pick<User, "id" | "name" | "profile_picture"> | null;
}

export interface WorkspaceFollowUpItem extends LeadFollowUp {
  lead?: WorkspaceLeadSummary | null;
  assigned_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
}

export type WorkspaceMeetingItem = Omit<LeadMeeting, "lead" | "sales_executive"> & {
  lead?: WorkspaceLeadSummary | null;
  sales_executive?: Pick<User, "id" | "name" | "profile_picture"> | null;
};

export interface WorkspaceSupportRequest {
  id: string;
  lead_id: string;
  requested_by: string | null;
  assigned_to: string | null;
  department_id: string | null;
  priority: "low" | "normal" | "high" | "urgent";
  subject: string;
  description: string | null;
  status: "open" | "in_progress" | "resolved" | "cancelled";
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  lead?: WorkspaceLeadSummary | null;
  requested_by_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
  assigned_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
  department?: Department | null;
}

export interface WorkspaceMeasurementItem {
  id: string;
  lead_id: string;
  client_id: string | null;
  scheduled_at: string | null;
  measured_at: string | null;
  measurement_by: string | null;
  status: "scheduled" | "rescheduled" | "done" | "cancelled";
  notes: string | null;
  files: string[];
  created_at: string;
  updated_at: string;
  lead?: WorkspaceLeadSummary | null;
  measurement_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
}

export type QuotationStatus =
  | "draft"
  | "sent"
  | "revised"
  | "approved"
  | "rejected"
  | "expired";

export type QuotationTransportationLocation = "inside" | "outside";
export type QuotationVariantType = "base" | "series";
export type QuotationQuantityType = "SQFT" | "NOS" | "JOB";
export type QuotationSkippedItemReason =
  | "manual-unmatched"
  | "missing-product"
  | "target-series-unavailable";

export interface QuotationClientInfoSnapshot {
  name: string;
  phone: string;
  email: string;
  address: string;
  projectLocation: string;
}

export interface QuotationDetailsSnapshot {
  quotationNumber: string;
  date: string;
  validUntil: string;
  notes: string;
  terms: string;
}

export interface QuotationVariantApplyResult {
  updatedCount: number;
  skippedItems: {
    id: string;
    label: string;
    reason: QuotationSkippedItemReason;
  }[];
}

export interface QuotationRecord {
  id: string;
  lead_id: string;
  client_id: string | null;
  quotation_no: string | null;
  amount: number | null;
  status: QuotationStatus;
  sent_at: string | null;
  approved_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  quotation_details: Partial<QuotationDetailsSnapshot> | Record<string, unknown>;
  client_info: Partial<QuotationClientInfoSnapshot> | Record<string, unknown>;
  transportation_location: QuotationTransportationLocation;
  transportation_cost: number | null;
  has_discount: boolean;
  discount_amount: number;
  subtotal: number;
  total: number;
  global_series_id: string | null;
  global_series_name: string | null;
  variant_group_id: string | null;
  variant_name: string | null;
  variant_type: QuotationVariantType | null;
  created_from_quotation_id: string | null;
  variant_apply_result: QuotationVariantApplyResult | Record<string, unknown> | null;
  last_opened_at: string | null;
  // joined
  lead?: Pick<Lead, "id" | "cid" | "name"> | null;
  created_by_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
}

export interface QuotationItemRecord {
  id: string;
  quotation_id: string;
  sort_order: number;
  is_manual: boolean;
  product_id: string | null;
  product_name: string;
  series_id: string | null;
  global_series_id: string | null;
  series_name: string;
  specification_id: string | null;
  application_area: string;
  application_name: string;
  quantity_type: QuotationQuantityType;
  quantity: number;
  unit_price: number;
  sqft: number;
  price_per_sqft: number;
  total_price: number;
  description: string;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface QuotationWithItems extends QuotationRecord {
  quotation_items: QuotationItemRecord[];
}

export interface LeadQuotationSummary {
  id: string;
  lead_id: string;
  quotation_no: string | null;
  status: QuotationStatus;
  amount: number | null;
  subtotal: number;
  total: number;
  variant_group_id: string | null;
  variant_name: string | null;
  variant_type: QuotationVariantType | null;
  sent_at: string | null;
  approved_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  created_by_user?: Pick<User, "id" | "name" | "profile_picture"> | null;
  item_count?: number;
}

export interface QuotationDashboardLead {
  id: string;
  cid: string | null;
  name: string;
  status: string | null;
  current_owner_id?: string | null;
  cre_id?: string | null;
  sales_executive_id?: string | null;
}

export interface QuotationDashboardRow extends LeadQuotationSummary {
  lead?: QuotationDashboardLead | null;
}

export interface QuotationDashboardStats {
  total_count: number;
  total_quoted_value: number;
  draft_count: number;
  sent_or_approved_count: number;
  approved_value: number;
}

export interface QuotationDashboardFilters {
  statuses: QuotationStatus[];
  creators: Pick<User, "id" | "name" | "profile_picture">[];
  is_admin: boolean;
}

export interface QuotationDashboardData {
  quotations: QuotationDashboardRow[];
  stats: QuotationDashboardStats;
  filters: QuotationDashboardFilters;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface GetQuotationDashboardParams {
  search?: string;
  status?: QuotationStatus | "all";
  creatorId?: string | "all";
  startDate?: string;
  endDate?: string;
  variantType?: QuotationVariantType | "standard" | "all";
  sortBy?: "updated_at" | "created_at" | "total" | "quotation_no";
  order?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export type SaveQuotationItemInput = Omit<
  QuotationItemRecord,
  "id" | "quotation_id" | "created_at" | "updated_at"
> & {
  id?: string;
};

export interface SaveQuotationInput {
  id?: string;
  lead_id: string;
  client_id?: string | null;
  quotation_no: string;
  status?: QuotationStatus;
  sent_at?: string | null;
  approved_at?: string | null;
  quotation_details: QuotationDetailsSnapshot;
  client_info: QuotationClientInfoSnapshot;
  transportation_location: QuotationTransportationLocation;
  transportation_cost: number | null;
  has_discount: boolean;
  discount_amount: number;
  subtotal: number;
  total: number;
  global_series_id?: string | null;
  global_series_name?: string | null;
  variant_group_id?: string | null;
  variant_name?: string | null;
  variant_type?: QuotationVariantType | null;
  created_from_quotation_id?: string | null;
  variant_apply_result?: QuotationVariantApplyResult | null;
  items: SaveQuotationItemInput[];
}

export type UpdateQuotationStatusInput = Pick<QuotationRecord, "id" | "status"> & {
  sent_at?: string | null;
  approved_at?: string | null;
};

export interface ProductGlobalSeriesRecord {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductCatalogProductRecord {
  id: string;
  name: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductCatalogSeriesRecord {
  id: string;
  product_id: string;
  global_series_id: string;
  name: string;
  description: string;
  price_per_sqft: number;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface ProductCatalogPayload {
  products: ProductCatalogProductRecord[];
  productSeries: ProductCatalogSeriesRecord[];
  globalSeries: ProductGlobalSeriesRecord[];
}

export interface WorkspaceInboxData {
  myTasks: WorkspaceLeadSummary[];
  unassignedRecords: WorkspaceLeadSummary[];
  overdueFollowUps: WorkspaceFollowUpItem[];
  dueTodayFollowUps: WorkspaceFollowUpItem[];
  supportRequests: WorkspaceSupportRequest[];
  todayMeetings: WorkspaceMeetingItem[];
  upcomingMeasurements: WorkspaceMeasurementItem[];
  upcomingInstallations: WorkspaceLeadSummary[];
}


// ── Form Input Types ────────────────────────────────────────────────────────

export interface CreateUserInput {
  name: string;
  nickname?: string;
  email: string;
  password: string;
  type: UserType;
  account_status?: AccountStatusValue;
  employment_status?: EmploymentStatusValue;
  personal_phone?: string;
  office_phone?: string;
  gender?: UserGender;
  address?: string;
  date_of_birth?: string;
  department_id?: string;
  role_id?: string;
  joining_date?: string;
  current_salary?: number;
  working_procedure?: string;
  guardian_name?: string;
  guardian_phone?: string;
  guardian_relation?: string;
}

export interface UpdateUserInput {
  name?: string;
  nickname?: string;
  personal_phone?: string;
  office_phone?: string;
  gender?: UserGender;
  address?: string;
  date_of_birth?: string;
  department_id?: string;
  role_id?: string;
  joining_date?: string;
  current_salary?: number;
  working_procedure?: string;
  guardian_name?: string;
  guardian_phone?: string;
  guardian_relation?: string;
}

export interface CreateDepartmentInput {
  name: string;
  description?: string;
}

export interface CreateRoleInput {
  department_id: string;
  name: string;
  description?: string;
  permissions: PermissionMap;
}

export interface UpdateRolePermissionsInput {
  role_id: string;
  permissions: PermissionMap;
}

// ── Server Action Result type ───────────────────────────────────────────────

export type ActionResult<T = null> =
  | { success: true; data: T }
  | { success: false; error: string };

export type ChatUser = Pick<User, "id" | "name" | "profile_picture">;

export interface ContactableUser extends ChatUser {
  department?: Pick<Department, "name"> | null;
}

export interface ChatMessage {
  id: string;
  content: string;
  created_at: string;
  sender: ChatUser;
}

export interface ChatSidebarItem {
  id: string;
  type: string;
  updated_at: string;
  otherUsers: ChatUser[];
  latestMessage: {
    content: string;
    created_at: string;
    sender_id: string;
  } | null;
  isUnread: boolean;
}
// ── Lead Management Types ──────────────────────────────────────────────────

export type LeadSource = "Facebook" | "WhatsApp" | "Website" | "Referral" | "Instagram" | "Phone";

export interface Lead {
  id: string;
  cid: string | null;
  name: string;
  status: string;
  current_stage_id?: string | null;
  current_status_id?: string | null;
  current_owner_id?: string | null;
  current_department_id?: string | null;
  priority?: "low" | "normal" | "high" | "urgent";
  lost_reason?: string | null;
  close_reason?: string | null;
  closed_at?: string | null;
  converted_to_client_at?: string | null;
  converted_to_project_at?: string | null;
  source: LeadSource;
  profile_picture: string | null;
  phones: string[];
  address: {
    division?: string;
    district?: string;
    area?: string;
    address?: string;
  };
  project_status: {
    status: string | null;
    subStatus: string | null;
  };
  finance: {
    clientsBudget?: number;
    projectValue?: number;
    soldAmount?: number;
    soldDate?: string;
    totalPayment?: number;
    totalDue?: number;
  };
  page_info: {
    pageId?: string;
    pageName?: string;
    pageProfilePicture?: string;
    fbSenderID?: string;
  } | null;
  whatsapp_info: {
    jid?: string;
    lid?: string;
    pushName?: string;
    verifiedBizName?: string;
    device?: string;
    profilePicture?: string;
  } | null;
  bot_responded: boolean;
  replied_from_system: boolean;
  ai_bot_reply: boolean;
  sales_executive_id: string | null;
  cre_id: string | null;
  last_assigned: string;
  created_at: string;
  updated_at: string;
  // joined
  current_owner?: User | null;
  sales_executive?: User | null;
  cre?: User | null;
  comments?: LeadComment[];
  follow_ups?: LeadFollowUp[];
  meetings?: LeadMeeting[];
  payments?: LeadPayment[];
  call_logs?: LeadCallLog[];
  requirements?: string[];
}

/**
 * Fields safe to pass to an INSERT on the leads table.
 * Excludes computed join relations (sales_executive, cre, comments, etc.).
 */
export interface CreateLeadInput {
  name: string;
  source: string;
  phones?: string[];
  status?: string;
  address?: Lead["address"];
  project_status?: Lead["project_status"];
  finance?: Omit<Lead["finance"], "totalPayment" | "totalDue">;
  page_info?: Lead["page_info"];
  whatsapp_info?: Lead["whatsapp_info"];
  bot_responded?: boolean;
  replied_from_system?: boolean;
  ai_bot_reply?: boolean;
  sales_executive_id?: string | null;
  cre_id?: string | null;
  current_owner_id?: string | null;
  current_department_id?: string | null;
  requirements?: string[];
  profile_picture?: string | null;
}

/**
 * Fields safe to pass to an UPDATE on the leads table.
 * Excludes id, cid (system-generated), created_at, and all join relations.
 */
export type UpdateLeadInput = Partial<Omit<CreateLeadInput, "source" | "name">> & {
  name?: string;
  source?: string;
  status?: string;
  current_stage_id?: string | null;
  current_status_id?: string | null;
  current_owner_id?: string | null;
  current_department_id?: string | null;
  priority?: "low" | "normal" | "high" | "urgent";
  lost_reason?: string | null;
  close_reason?: string | null;
  closed_at?: string | null;
  converted_to_client_at?: string | null;
  converted_to_project_at?: string | null;
  updated_at?: string;
};

/**
 * Computed finance totals joined from lead_payments.
 * Replaces the stale JSONB totalPayment/totalDue fields.
 * Returned from the `lead_finance_computed` DB view.
 */
export interface LeadComputedFinance {
  lead_id: string;
  project_value: number;
  sold_amount: number;
  sold_date: string | null;
  clients_budget: number;
  total_payment: number;
  total_due: number;
}

export interface LeadMeeting {
  id: string;
  lead_id: string;
  sales_executive_id: string | null;
  date: string;
  slot: string;
  status: string;
  meeting_flow_status: string | null;
  visit_charge: number;
  /** GPS/address data for travel tracking — shape varies, stored as JSONB */
  locations: Record<string, unknown>;
  /** Audit/metadata fields — stored as JSONB, shape may evolve */
  audit_fields: Record<string, unknown>;
  project_location: "Inside" | "Outside";
  created_at: string;
  updated_at: string;
  // joined
  sales_executive?: User | null;
  lead?: Partial<Lead> | null;
}

export interface LeadPayment {
  id: string;
  lead_id: string;
  recorded_by: string | null;
  amount: number;
  payment_method: string;
  payment_date: string;
  payment_status: string;
  payment_note: string | null;
  created_at: string;
  updated_at: string;
  // joined
  user?: User | null;
}

export interface LeadCallLog {
  id: string;
  lead_id: string;
  recorded_by: string | null;
  recipient_number: string;
  call_type: string;
  status: string;
  call_duration: string | null;
  timestamp: string;
  created_at: string;
  // joined
  user?: User | null;
}

export interface LeadComment {
  id: string;
  lead_id: string;
  comment_by: string;
  comment: string;
  images: string[];
  created_at: string;
  // joined
  user?: User | null;
}

export interface LeadFollowUp {
  id: string;
  lead_id: string;
  assigned_to: string | null;
  type: "Call" | "Physical Meeting";
  status: string;
  time: string;
  comment_id: string | null;
  ten_min_notification_sent: boolean;
  created_at: string;
}

export type FollowUpWithLead = LeadFollowUp & { 
  lead: Lead & { 
    comments?: { 
      comment: string; 
      created_at: string;
      user?: { id: string; name: string; profile_picture: string | null };
    }[] 
  };
  assigned_user?: User | null;
};

export interface MeetingSlot {
  id: string;
  slot_text: string;
  display_order: number;
  is_active: boolean;
}

export interface Salesperson {
  id: string;
  name: string;
  nickname: string | null;
  profile_picture: string | null;
}

export interface SiteSettings {
  id: string;
  company_name: string;
  brand_logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  updated_at: string;
}

export interface UpdateSiteSettingsInput {
  company_name?: string;
  brand_logo_url?: string;
  primary_color?: string;
  secondary_color?: string;
}
