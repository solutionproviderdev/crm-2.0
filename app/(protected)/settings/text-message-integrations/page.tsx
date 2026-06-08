"use client";

import * as React from "react";
import {
  Eye,
  EyeOff,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import { toast } from "sonner";
import {
  getSmsSettingsData,
  refreshSmsProviderBalance,
  refreshSmsProviderPrice,
  toggleSmsProvider,
  upsertSmsProvider,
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
import { useUser } from "@/components/providers/UserProvider";
import type { PermissionMap } from "@/lib/permissions";
import { isRouteAllowed } from "@/lib/permissions";
import type { SmsLabel, SmsProviderPublic, SmsSettingsData } from "@/lib/types";
import { cn } from "@/utils/cn";

interface ProviderFormState {
  id?: string;
  name: string;
  api_key: string;
  sender_id: string;
  default_label: SmsLabel;
  is_active: boolean;
}

const emptyForm: ProviderFormState = {
  name: "MRAM SMS",
  api_key: "",
  sender_id: "",
  default_label: "transactional",
  is_active: true,
};

export default function TextMessageIntegrationsPage() {
  const { user } = useUser();
  const permissions = (user?.role?.permissions ?? {}) as PermissionMap;
  const canAccess = isRouteAllowed("/settings/text-message-integrations", permissions, user?.type === "Admin");

  const [data, setData] = React.useState<SmsSettingsData>({ providers: [], recent_messages: [] });
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [showKey, setShowKey] = React.useState(false);
  const [form, setForm] = React.useState<ProviderFormState>(emptyForm);
  const [statusByProvider, setStatusByProvider] = React.useState<Record<string, { balance?: string; price?: string }>>({});

  const reload = React.useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    const result = await getSmsSettingsData();
    if (result.success) {
      setData(result.data);
    } else {
      toast.error(result.error);
    }
    setIsLoading(false);
  }, []);

  React.useEffect(() => {
    if (canAccess) void reload();
  }, [canAccess, reload]);

  if (!canAccess) {
    return (
      <div className="flex h-64 flex-col items-center justify-center space-y-4 text-center">
        <div className="rounded-full bg-destructive/10 p-4 text-destructive">
          <MessageSquare className="h-10 w-10" />
        </div>
        <h2 className="text-xl font-black text-foreground">Access Denied</h2>
        <p className="max-w-sm text-sm font-medium text-muted-foreground">
          Only administrators or permitted settings managers can manage text message integrations.
        </p>
      </div>
    );
  }

  const openCreate = () => {
    setForm(emptyForm);
    setShowKey(false);
    setDialogOpen(true);
  };

  const openEdit = (provider: SmsProviderPublic) => {
    setForm({
      id: provider.id,
      name: provider.name,
      api_key: "",
      sender_id: provider.sender_id,
      default_label: provider.default_label,
      is_active: provider.is_active,
    });
    setShowKey(false);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const result = await upsertSmsProvider({
      id: form.id,
      name: form.name,
      provider_key: "mram",
      api_key: form.api_key || undefined,
      sender_id: form.sender_id,
      default_label: form.default_label,
      is_active: form.is_active,
    });
    setIsSaving(false);

    if (!result.success) {
      toast.error(result.error);
      return;
    }

    toast.success(form.id ? "SMS provider updated." : "SMS provider added.");
    setDialogOpen(false);
    await reload(false);
  };

  const handleToggle = async (provider: SmsProviderPublic) => {
    const result = await toggleSmsProvider(provider.id, !provider.is_active);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(provider.is_active ? "Provider disabled." : "Provider enabled.");
    await reload(false);
  };

  const handleBalance = async (provider: SmsProviderPublic) => {
    const result = await refreshSmsProviderBalance(provider.id);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    setStatusByProvider(current => ({
      ...current,
      [provider.id]: { ...current[provider.id], balance: result.data },
    }));
    toast.success("Balance refreshed.");
  };

  const handlePrice = async (provider: SmsProviderPublic) => {
    const result = await refreshSmsProviderPrice(provider.id);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    setStatusByProvider(current => ({
      ...current,
      [provider.id]: { ...current[provider.id], price: result.data },
    }));
    toast.success("Price refreshed.");
  };

  const activeProviders = data.providers.filter(provider => provider.is_active).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-primary/10 p-2.5 text-primary">
              <MessageSquare className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-black tracking-tight text-foreground">Text Message Integrations</h2>
          </div>
          <p className="ml-11 mt-1 text-sm font-medium text-muted-foreground">
            Configure provider credentials. Sending and message history live in Utility.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2 bg-[var(--brand-primary)] font-bold hover:bg-[var(--brand-secondary)]">
          <Plus className="h-4 w-4" />
          Add Provider
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <MetricCard label="Configured Providers" value={String(data.providers.length)} />
        <MetricCard label="Active Providers" value={String(activeProviders)} />
        <MetricCard label="Provider Type" value="MRAM" />
      </div>

      {isLoading ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-border bg-card">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : data.providers.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-border bg-card p-10 text-center">
          <MessageSquare className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
          <h3 className="font-black text-foreground">No SMS provider configured</h3>
          <p className="mx-auto mt-1 max-w-md text-sm font-medium text-muted-foreground">
            Connect an SMS provider to send lead and workflow messages.
          </p>
          <Button onClick={openCreate} className="mt-5 gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)]">
            <Plus className="h-4 w-4" />
            Add MRAM Provider
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {data.providers.map(provider => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              status={statusByProvider[provider.id]}
              onEdit={() => openEdit(provider)}
              onToggle={() => handleToggle(provider)}
              onBalance={() => handleBalance(provider)}
              onPrice={() => handlePrice(provider)}
            />
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit SMS Provider" : "Add SMS Provider"}</DialogTitle>
            <DialogDescription>
              MRAM requires an API key and approved sender ID. The key is encrypted before storage.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <LabelText>Provider Name</LabelText>
              <Input
                value={form.name}
                onChange={event => setForm(current => ({ ...current, name: event.target.value }))}
                placeholder="MRAM SMS"
                className="rounded-xl"
              />
            </div>
            <div>
              <LabelText>Provider</LabelText>
              <Input value="MRAM" disabled className="rounded-xl" />
            </div>
            <div>
              <LabelText>API Key {form.id ? "(leave blank to keep current key)" : ""}</LabelText>
              <div className="relative">
                <Input
                  type={showKey ? "text" : "password"}
                  value={form.api_key}
                  onChange={event => setForm(current => ({ ...current, api_key: event.target.value }))}
                  placeholder="Paste rotated API key"
                  className="rounded-xl pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(value => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <LabelText>Approved Sender ID</LabelText>
              <Input
                value={form.sender_id}
                onChange={event => setForm(current => ({ ...current, sender_id: event.target.value }))}
                placeholder="Approved Sender ID"
                className="rounded-xl"
              />
            </div>
            <div>
              <LabelText>Default Label</LabelText>
              <Select
                value={form.default_label}
                onValueChange={(value: SmsLabel) => setForm(current => ({ ...current, default_label: value }))}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="transactional">Transactional</SelectItem>
                  <SelectItem value="promotional">Promotional</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 p-4">
              <div>
                <p className="text-sm font-black text-foreground">Active Provider</p>
                <p className="text-xs font-medium text-muted-foreground">Inactive providers cannot be used for sending.</p>
              </div>
              <Switch
                checked={form.is_active}
                onCheckedChange={checked => setForm(current => ({ ...current, is_active: checked }))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button
                onClick={handleSave}
                disabled={isSaving || !form.name.trim() || !form.sender_id.trim() || (!form.id && !form.api_key.trim())}
                className="gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)]"
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Provider
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProviderCard({
  provider,
  status,
  onEdit,
  onToggle,
  onBalance,
  onPrice,
}: {
  provider: SmsProviderPublic;
  status?: { balance?: string; price?: string };
  onEdit: () => void;
  onToggle: () => void;
  onBalance: () => void;
  onPrice: () => void;
}) {
  return (
    <article className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-black text-foreground">{provider.name}</h3>
            <Badge
              variant="outline"
              className={cn(
                "rounded-full text-[10px] font-black uppercase",
                provider.is_active
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "border-muted bg-muted text-muted-foreground",
              )}
            >
              {provider.is_active ? "Active" : "Inactive"}
            </Badge>
          </div>
          <p className="mt-1 text-xs font-mono text-muted-foreground">Key: {provider.masked_api_key}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onToggle} className="gap-2 text-xs font-bold">
          {provider.is_active ? <ToggleRight className="h-4 w-4 text-emerald-500" /> : <ToggleLeft className="h-4 w-4" />}
          {provider.is_active ? "Disable" : "Enable"}
        </Button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <InfoBlock label="Sender ID" value={provider.sender_id} />
        <InfoBlock label="Default Label" value={provider.default_label} />
        <InfoBlock label="Last Tested" value={provider.last_tested_at ? new Date(provider.last_tested_at).toLocaleString() : "Never"} />
      </div>

      {(status?.balance || status?.price) && (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {status.balance && <InfoBlock label="Balance" value={status.balance} />}
          {status.price && <InfoBlock label="Price" value={status.price} />}
        </div>
      )}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onBalance} className="gap-2 text-xs font-bold">
          <RefreshCw className="h-3.5 w-3.5" />
          Balance
        </Button>
        <Button variant="outline" size="sm" onClick={onPrice} className="gap-2 text-xs font-bold">
          <RefreshCw className="h-3.5 w-3.5" />
          Price
        </Button>
        <Button variant="outline" size="sm" onClick={onEdit} className="text-xs font-bold">
          Edit
        </Button>
      </div>
    </article>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-2 text-xl font-black capitalize text-foreground">{value}</p>
    </div>
  );
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/60 p-3">
      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-sm font-black capitalize text-foreground">{value}</p>
    </div>
  );
}

function LabelText({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-1.5 block text-[10px] font-black uppercase tracking-widest text-muted-foreground">
      {children}
    </label>
  );
}
