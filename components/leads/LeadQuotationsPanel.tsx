"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  ArrowRight,
  Copy,
  FileText,
  GitBranch,
  Plus,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { createQuotationForLead, duplicateQuotation, markQuotationSent } from "@/app/actions/quotations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Lead, LeadQuotationSummary, QuotationStatus } from "@/lib/types";
import { cn } from "@/utils/cn";

interface LeadQuotationsPanelProps {
  lead: Lead;
  quotations: LeadQuotationSummary[];
}

const statusLabels: Record<QuotationStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  revised: "Revised",
  approved: "Approved",
  rejected: "Rejected",
  expired: "Expired",
};

const statusClasses: Record<QuotationStatus, string> = {
  draft: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200",
  sent: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200",
  revised: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-200",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200",
  rejected: "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200",
  expired: "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200",
};

function formatCurrency(value: number | null) {
  return `৳${Math.round(Number(value) || 0).toLocaleString()}`;
}

function formatDate(value: string | null) {
  if (!value) return "Not set";
  return new Date(value).toLocaleDateString();
}

function getVariantLabel(quotation: LeadQuotationSummary) {
  if (quotation.variant_type === "base") return quotation.variant_name || "Base";
  if (quotation.variant_type === "series") return quotation.variant_name || "Variant";
  return null;
}

export function LeadQuotationsPanel({ lead, quotations }: LeadQuotationsPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const openQuotation = (quotationId: string) => {
    router.push(`/quotations?leadId=${lead.id}&quotationId=${quotationId}`);
  };

  const handleCreate = () => {
    startTransition(async () => {
      const result = await createQuotationForLead(lead.id);
      if (!result.success) {
        toast.error(result.error || "Quotation could not be created.");
        return;
      }
      toast.success("Quotation draft created.");
      openQuotation(result.data.id);
    });
  };

  const handleDuplicate = (quotationId: string) => {
    startTransition(async () => {
      const result = await duplicateQuotation(quotationId);
      if (!result.success) {
        toast.error(result.error || "Quotation could not be duplicated.");
        return;
      }
      toast.success("Quotation duplicated.");
      openQuotation(result.data.id);
    });
  };

  const handleMarkSent = (quotationId: string) => {
    startTransition(async () => {
      const result = await markQuotationSent(quotationId);
      if (!result.success) {
        toast.error(result.error || "Quotation status could not be updated.");
        return;
      }
      toast.success("Quotation marked as sent.");
      router.refresh();
    });
  };

  const latest = quotations[0];
  const totalValue = quotations.reduce((sum, quotation) => sum + (Number(quotation.total ?? quotation.amount) || 0), 0);
  const sentCount = quotations.filter(quotation => quotation.status === "sent" || quotation.status === "approved").length;

  return (
    <Card className="border-none shadow-sm">
      <CardHeader className="border-b border-slate-200 bg-white py-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-black">
              <FileText className="h-4 w-4 text-[var(--brand-primary)]" />
              Quotations
            </CardTitle>
            <p className="mt-1 text-xs font-medium text-slate-500">
              Permanent quotations attached to this lead.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {latest && (
              <Button variant="outline" size="sm" className="h-9 gap-2 text-xs" asChild>
                <Link href={`/quotations?leadId=${lead.id}&quotationId=${latest.id}`}>
                  Open Latest
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
            <Button onClick={handleCreate} disabled={isPending} size="sm" className="h-9 gap-2 bg-[var(--brand-primary)] text-xs hover:bg-[var(--brand-secondary)]">
              <Plus className="h-3.5 w-3.5" />
              New Quotation
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <SummaryTile label="Total Quotations" value={String(quotations.length)} />
          <SummaryTile label="Sent / Approved" value={String(sentCount)} />
          <SummaryTile label="Quoted Value" value={formatCurrency(totalValue)} />
        </div>

        {quotations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm dark:bg-slate-950">
              <FileText className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-sm font-black text-slate-900 dark:text-slate-100">
              No quotation yet
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs font-medium text-slate-500">
              Create the first draft from this lead. The builder will keep the same print layout and item workflow.
            </p>
            <Button onClick={handleCreate} disabled={isPending} className="mt-4 h-9 gap-2 bg-[var(--brand-primary)] text-xs hover:bg-[var(--brand-secondary)]">
              <Plus className="h-3.5 w-3.5" />
              Create Quotation
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {quotations.map(quotation => {
              const variantLabel = getVariantLabel(quotation);
              return (
                <div
                  key={quotation.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[var(--brand-primary)]/40 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-black text-slate-950 dark:text-slate-50">
                          {quotation.quotation_no}
                        </h3>
                        <Badge variant="outline" className={cn("rounded-full text-[10px] font-black", statusClasses[quotation.status])}>
                          {statusLabels[quotation.status]}
                        </Badge>
                        {variantLabel && (
                          <Badge variant="outline" className="rounded-full border-violet-200 bg-violet-50 text-[10px] font-black text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-200">
                            <GitBranch className="mr-1 h-3 w-3" />
                            {variantLabel}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500">
                        <span>{quotation.item_count} item{quotation.item_count === 1 ? "" : "s"}</span>
                        <span className="h-1 w-1 rounded-full bg-slate-300" />
                        <span>Updated {formatDate(quotation.updated_at)}</span>
                        {quotation.created_by_user?.name && (
                          <>
                            <span className="h-1 w-1 rounded-full bg-slate-300" />
                            <span>By {quotation.created_by_user.name}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                      <div className="text-right">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total</p>
                        <p className="text-base font-black text-slate-950 dark:text-slate-50">
                          {formatCurrency(quotation.total ?? quotation.amount)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {quotation.status === "draft" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleMarkSent(quotation.id)}
                            disabled={isPending}
                            className="h-8 w-8 p-0"
                            title="Mark sent"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleDuplicate(quotation.id)}
                          disabled={isPending}
                          className="h-8 w-8 p-0"
                          title="Duplicate"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" className="h-8 gap-2 text-xs" asChild>
                          <Link href={`/quotations?leadId=${lead.id}&quotationId=${quotation.id}`}>
                            Open
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-black text-slate-950 dark:text-slate-50">{value}</p>
    </div>
  );
}
