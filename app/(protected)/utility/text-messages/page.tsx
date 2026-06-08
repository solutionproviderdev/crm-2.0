"use client";

import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  Edit2,
  Loader2,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteSmsTemplate,
  getSmsUtilityData,
  searchSmsLeads,
  sendCustomSms,
  sendLeadSms,
  upsertSmsTemplate,
} from "@/app/actions/sms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useUser } from "@/components/providers/UserProvider";
import type { PermissionMap } from "@/lib/permissions";
import { isRouteAllowed } from "@/lib/permissions";
import type {
  SmsLabel,
  SmsMessageLog,
  SmsPurpose,
  SmsTemplate,
  SmsUtilityData,
  SmsUtilityLead,
} from "@/lib/types";
import { cn } from "@/utils/cn";

type ComposeMode = "direct" | "lead";

interface TemplateFormState {
  id?: string;
  name: string;
  body: string;
  purpose: SmsPurpose;
  is_active: boolean;
}

const emptyTemplateForm: TemplateFormState = {
  name: "",
  body: "",
  purpose: "custom",
  is_active: true,
};

const variableHints = ["{lead_name}", "{cid}", "{phone}", "{status}", "{owner_name}", "{company_name}"];

export default function UtilityTextMessagesPage() {
  const { user } = useUser();
  const permissions = (user?.role?.permissions ?? {}) as PermissionMap;
  const canAccess = isRouteAllowed("/utility/text-messages", permissions, user?.type === "Admin");

  const [data, setData] = React.useState<SmsUtilityData>({
    providers: [],
    templates: [],
    recent_messages: [],
    stats: { sent_count: 0, failed_count: 0, template_count: 0 },
  });
  const [isLoading, setIsLoading] = React.useState(true);
  const [mode, setMode] = React.useState<ComposeMode>("direct");
  const [providerId, setProviderId] = React.useState("");
  const [selectedTemplateId, setSelectedTemplateId] = React.useState("__none__");
  const [label, setLabel] = React.useState<SmsLabel>("transactional");
  const [directPhone, setDirectPhone] = React.useState("");
  const [messageBody, setMessageBody] = React.useState("");
  const [leadQuery, setLeadQuery] = React.useState("");
  const [leadResults, setLeadResults] = React.useState<SmsUtilityLead[]>([]);
  const [selectedLeads, setSelectedLeads] = React.useState<SmsUtilityLead[]>([]);
  const [isSearching, setIsSearching] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const [templateDialogOpen, setTemplateDialogOpen] = React.useState(false);
  const [templateForm, setTemplateForm] = React.useState<TemplateFormState>(emptyTemplateForm);
  const [isSavingTemplate, setIsSavingTemplate] = React.useState(false);

  const activeTemplates = data.templates.filter((template) => template.is_active);
  const activeProvider = data.providers.find((provider) => provider.id === providerId) || data.providers[0];

  const reload = React.useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    const result = await getSmsUtilityData();
    if (result.success) {
      setData(result.data);
      const provider = result.data.providers[0];
      setProviderId((current) => current || provider?.id || "");
    } else {
      toast.error(result.error);
    }
    setIsLoading(false);
  }, []);

  React.useEffect(() => {
    if (canAccess) void reload();
  }, [canAccess, reload]);

  React.useEffect(() => {
    if (!canAccess || leadQuery.trim().length < 2) {
      setLeadResults([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      const result = await searchSmsLeads(leadQuery);
      setIsSearching(false);
      if (result.success) setLeadResults(result.data);
      else toast.error(result.error);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [canAccess, leadQuery]);

  if (!canAccess) {
    return (
      <div className="flex h-64 flex-col items-center justify-center space-y-4 text-center">
        <div className="rounded-full bg-destructive/10 p-4 text-destructive">
          <MessageSquare className="h-10 w-10" />
        </div>
        <h2 className="text-xl font-black text-foreground">Access Denied</h2>
        <p className="max-w-sm text-sm font-medium text-muted-foreground">
          You do not have permission to use text message utilities.
        </p>
      </div>
    );
  }

  const selectTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const template = data.templates.find((item) => item.id === templateId);
    if (template) setMessageBody(template.body);
  };

  const addLead = (lead: SmsUtilityLead) => {
    setSelectedLeads((current) => current.some((item) => item.id === lead.id) ? current : [...current, lead]);
    setLeadQuery("");
    setLeadResults([]);
  };

  const removeLead = (leadId: string) => {
    setSelectedLeads((current) => current.filter((lead) => lead.id !== leadId));
  };

  const handleSend = async () => {
    setIsSending(true);
    const templateId = selectedTemplateId === "__none__" ? undefined : selectedTemplateId;
    if (mode === "direct") {
      const result = await sendCustomSms({
          provider_id: providerId || undefined,
          template_id: templateId || null,
          recipient_phone: directPhone,
          recipient_name: null,
          message_body: messageBody,
          purpose: "custom",
          label,
        });
      setIsSending(false);
      if (!result.success) {
        toast.error(result.error);
        await reload(false);
        return;
      }
      toast.success("SMS sent.");
      setDirectPhone("");
    } else {
      const result = await sendLeadSms({
        provider_id: providerId || undefined,
        template_id: templateId,
        lead_ids: selectedLeads.map((lead) => lead.id),
        message_body: messageBody,
        purpose: "custom",
        label,
      });
      setIsSending(false);
      if (!result.success) {
        toast.error(result.error);
        await reload(false);
        return;
      }
      const { sent, failed } = result.data;
      toast.success(`Sent ${sent.length} SMS${failed.length ? `, ${failed.length} failed` : ""}.`);
      if (failed.length === 0) setSelectedLeads([]);
    }
    setMessageBody("");
    setSelectedTemplateId("__none__");
    await reload(false);
  };

  const openCreateTemplate = () => {
    setTemplateForm(emptyTemplateForm);
    setTemplateDialogOpen(true);
  };

  const openEditTemplate = (template: SmsTemplate) => {
    setTemplateForm({
      id: template.id,
      name: template.name,
      body: template.body,
      purpose: template.purpose,
      is_active: template.is_active,
    });
    setTemplateDialogOpen(true);
  };

  const handleSaveTemplate = async () => {
    setIsSavingTemplate(true);
    const result = await upsertSmsTemplate(templateForm);
    setIsSavingTemplate(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(templateForm.id ? "Template updated." : "Template created.");
    setTemplateDialogOpen(false);
    await reload(false);
  };

  const handleDisableTemplate = async (template: SmsTemplate) => {
    const result = await deleteSmsTemplate(template.id);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success("Template disabled.");
    await reload(false);
  };

  const canSend = mode === "direct"
    ? Boolean(directPhone.trim() && messageBody.trim())
    : Boolean(selectedLeads.length && messageBody.trim());

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden">
      <header className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-primary/10 p-2.5 text-primary">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-black text-foreground">Text Messages</h1>
              <p className="text-sm font-medium text-muted-foreground">
                Send direct SMS or message selected leads with reusable templates.
              </p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric label="Provider" value={activeProvider ? "Active" : "Missing"} tone={activeProvider ? "success" : "danger"} />
          <Metric label="Sent" value={String(data.stats.sent_count)} />
          <Metric label="Failed" value={String(data.stats.failed_count)} tone={data.stats.failed_count ? "danger" : "neutral"} />
          <Metric label="Templates" value={String(data.stats.template_count)} />
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-hidden xl:grid-cols-[minmax(0,1fr)_420px]">
        <main className="min-h-0 overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-sm">
          {isLoading ? (
            <div className="flex h-72 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <ModeButton active={mode === "direct"} onClick={() => setMode("direct")} icon={Phone} label="Direct Phone" />
                <ModeButton active={mode === "lead"} onClick={() => setMode("lead")} icon={Users} label="Lead Recipients" />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Field label="Provider">
                  <Select value={providerId} onValueChange={setProviderId}>
                    <SelectTrigger className="rounded-xl">
                      <SelectValue placeholder="Select provider" />
                    </SelectTrigger>
                    <SelectContent>
                      {data.providers.map((provider) => (
                        <SelectItem key={provider.id} value={provider.id}>
                          {provider.name} ({provider.sender_id})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Template">
                  <Select value={selectedTemplateId} onValueChange={selectTemplate}>
                    <SelectTrigger className="rounded-xl">
                      <SelectValue placeholder="Choose template" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">No template</SelectItem>
                      {activeTemplates.map((template) => (
                        <SelectItem key={template.id} value={template.id}>
                          {template.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Label">
                  <Select value={label} onValueChange={(value: SmsLabel) => setLabel(value)}>
                    <SelectTrigger className="rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="transactional">Transactional</SelectItem>
                      <SelectItem value="promotional">Promotional</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              {mode === "direct" ? (
                <Field label="Phone Number">
                  <Input
                    value={directPhone}
                    onChange={(event) => setDirectPhone(event.target.value)}
                    placeholder="018XXXXXXXX or 88018XXXXXXXX"
                    className="rounded-xl"
                  />
                </Field>
              ) : (
                <section className="space-y-3">
                  <Field label="Search Leads">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={leadQuery}
                        onChange={(event) => setLeadQuery(event.target.value)}
                        placeholder="Search by lead name, CID, or phone"
                        className="rounded-xl pl-9"
                      />
                    </div>
                  </Field>
                  {isSearching && (
                    <p className="text-xs font-bold text-muted-foreground">Searching leads...</p>
                  )}
                  {leadResults.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                      {leadResults.map((lead) => (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => addLead(lead)}
                          className="rounded-xl border border-border bg-background p-3 text-left transition hover:border-primary/40 hover:bg-primary/5"
                        >
                          <p className="text-sm font-black text-foreground">{lead.name}</p>
                          <p className="text-xs font-semibold text-muted-foreground">
                            {lead.cid || "No CID"} / {lead.phones[0] || "No phone"} / {lead.status || "No status"}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="rounded-xl border border-border bg-muted/40 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Selected Leads</p>
                      <Badge variant="outline" className="rounded-full text-[10px] font-black">{selectedLeads.length}</Badge>
                    </div>
                    {selectedLeads.length === 0 ? (
                      <p className="text-sm font-medium text-muted-foreground">No leads selected.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {selectedLeads.map((lead) => (
                          <span key={lead.id} className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-black text-primary">
                            {lead.name}
                            <button type="button" onClick={() => removeLead(lead.id)} aria-label={`Remove ${lead.name}`}>
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              <Field label="Message">
                <Textarea
                  value={messageBody}
                  onChange={(event) => setMessageBody(event.target.value)}
                  placeholder={mode === "lead" ? "Write message with variables like {lead_name}..." : "Write a message..."}
                  className="min-h-40 rounded-xl"
                />
                <p className="mt-1 text-xs font-medium text-muted-foreground">
                  Bangla or non-ASCII text will be sent as unicode automatically.
                </p>
              </Field>

              {mode === "lead" && selectedLeads.length > 0 && (
                <div className="rounded-xl border border-border bg-background p-4">
                  <p className="mb-2 text-xs font-black uppercase tracking-widest text-muted-foreground">Preview</p>
                  <div className="space-y-2">
                    {selectedLeads.slice(0, 3).map((lead) => (
                      <div key={lead.id} className="rounded-lg bg-muted/60 p-3">
                        <p className="text-xs font-black text-foreground">{lead.name} / {lead.phones[0] || "No phone"}</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                          {renderTemplatePreview(messageBody, lead)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Button
                onClick={handleSend}
                disabled={isSending || !canSend || !activeProvider}
                className="w-full gap-2 bg-[var(--brand-primary)] font-bold hover:bg-[var(--brand-secondary)]"
              >
                {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {mode === "lead" ? `Send to ${selectedLeads.length || 0} Lead${selectedLeads.length === 1 ? "" : "s"}` : "Send SMS"}
              </Button>
            </div>
          )}
        </main>

        <aside className="flex min-h-0 flex-col gap-5 overflow-hidden">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-black text-foreground">Templates</h2>
              <Button size="sm" onClick={openCreateTemplate} className="gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)]">
                <Plus className="h-4 w-4" />
                New
              </Button>
            </div>
            {data.templates.length === 0 ? (
              <p className="rounded-xl bg-muted p-5 text-center text-sm font-medium text-muted-foreground">
                No templates yet.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {data.templates.map((template) => (
                  <TemplateRow
                    key={template.id}
                    template={template}
                    onUse={() => selectTemplate(template.id)}
                    onEdit={() => openEditTemplate(template)}
                    onDisable={() => handleDisableTemplate(template)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="min-h-0 flex-1 rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-black text-foreground">Message History</h2>
              <Badge variant="outline" className="rounded-full text-[10px] font-black">{data.recent_messages.length}</Badge>
            </div>
            {data.recent_messages.length === 0 ? (
              <p className="rounded-xl bg-muted p-5 text-center text-sm font-medium text-muted-foreground">
                No SMS history yet.
              </p>
            ) : (
              <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
                {data.recent_messages.map((message) => (
                  <MessageHistoryRow key={message.id} message={message} />
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{templateForm.id ? "Edit Template" : "Create Template"}</DialogTitle>
            <DialogDescription>
              Templates can use lead variables when sending to selected leads.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Template Name">
              <Input
                value={templateForm.name}
                onChange={(event) => setTemplateForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Meeting reminder"
                className="rounded-xl"
              />
            </Field>
            <Field label="Purpose">
              <Select
                value={templateForm.purpose}
                onValueChange={(value: SmsPurpose) => setTemplateForm((current) => ({ ...current, purpose: value }))}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="custom">Custom</SelectItem>
                  <SelectItem value="lead_follow_up">Lead Follow Up</SelectItem>
                  <SelectItem value="meeting_reminder">Meeting Reminder</SelectItem>
                  <SelectItem value="quotation_notice">Quotation Notice</SelectItem>
                  <SelectItem value="payment_confirmation">Payment Confirmation</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Message Body">
              <Textarea
                value={templateForm.body}
                onChange={(event) => setTemplateForm((current) => ({ ...current, body: event.target.value }))}
                placeholder="Hello {lead_name}, this is {company_name}..."
                className="min-h-36 rounded-xl"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {variableHints.map((variable) => (
                <button
                  key={variable}
                  type="button"
                  onClick={() => setTemplateForm((current) => ({ ...current, body: `${current.body}${current.body ? " " : ""}${variable}` }))}
                  className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-black text-muted-foreground hover:text-foreground"
                >
                  {variable}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 p-4">
              <div>
                <p className="text-sm font-black text-foreground">Active Template</p>
                <p className="text-xs font-medium text-muted-foreground">Inactive templates stay in history but are hidden from composer.</p>
              </div>
              <Switch
                checked={templateForm.is_active}
                onCheckedChange={(checked) => setTemplateForm((current) => ({ ...current, is_active: checked }))}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setTemplateDialogOpen(false)}>Cancel</Button>
              <Button
                onClick={handleSaveTemplate}
                disabled={isSavingTemplate || !templateForm.name.trim() || !templateForm.body.trim()}
                className="gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)]"
              >
                {isSavingTemplate && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Template
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function renderTemplatePreview(body: string, lead: SmsUtilityLead) {
  return body
    .replaceAll("{lead_name}", lead.name || "")
    .replaceAll("{cid}", lead.cid || "")
    .replaceAll("{phone}", lead.phones[0] || "")
    .replaceAll("{status}", lead.status || "")
    .replaceAll("{owner_name}", lead.owner_name || "")
    .replaceAll("{company_name}", "Company");
}

function Metric({ label, value, tone = "neutral" }: { label: string; value: string; tone?: "neutral" | "success" | "danger" }) {
  return (
    <div className="rounded-xl border border-border bg-background px-4 py-3">
      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className={cn(
        "mt-1 text-sm font-black capitalize",
        tone === "success" && "text-emerald-600",
        tone === "danger" && "text-destructive",
        tone === "neutral" && "text-foreground",
      )}>
        {value}
      </p>
    </div>
  );
}

function ModeButton({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-black transition",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-background text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-black uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}

function TemplateRow({
  template,
  onUse,
  onEdit,
  onDisable,
}: {
  template: SmsTemplate;
  onUse: () => void;
  onEdit: () => void;
  onDisable: () => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-black text-foreground">{template.name}</p>
            <Badge variant="outline" className="rounded-full text-[10px] font-black capitalize">
              {template.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <p className="mt-1 line-clamp-2 text-xs font-medium text-muted-foreground">{template.body}</p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-1">
        {template.is_active && <Button size="sm" variant="outline" onClick={onUse} className="h-8 text-xs font-bold">Use</Button>}
        <Button size="icon" variant="ghost" onClick={onEdit} className="h-8 w-8">
          <Edit2 className="h-3.5 w-3.5" />
        </Button>
        {template.is_active && (
          <Button size="icon" variant="ghost" onClick={onDisable} className="h-8 w-8 text-destructive">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}

function MessageHistoryRow({ message }: { message: SmsMessageLog }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BadgeCheck className={cn("h-4 w-4", message.status === "sent" ? "text-emerald-500" : "text-destructive")} />
            <p className="truncate text-sm font-black text-foreground">
              {message.recipient_name || message.lead?.name || message.recipient_phone}
            </p>
            <Badge variant="outline" className="rounded-full text-[10px] font-black capitalize">
              {message.status}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs font-bold text-muted-foreground">
            {message.recipient_phone}
            {message.template?.name ? ` / ${message.template.name}` : ""}
          </p>
        </div>
        <p className="text-[11px] font-bold text-muted-foreground">
          {new Date(message.created_at).toLocaleString()}
        </p>
      </div>
      <p className="mt-2 line-clamp-2 text-xs font-medium text-muted-foreground">{message.message_body}</p>
      {message.error_message && <p className="mt-2 text-xs font-bold text-destructive">{message.error_message}</p>}
      {message.lead_id && (
        <Link href={`/leads/${message.lead_id}`} className="mt-2 inline-flex text-xs font-black text-primary hover:underline">
          Open lead
        </Link>
      )}
    </div>
  );
}
