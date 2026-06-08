"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { format, isValid, parseISO } from "date-fns";
import { parseAsInteger, parseAsString, useQueryState } from "nuqs";
import {
  ArrowRight,
  Copy,
  FileText,
  FilterX,
  GitBranch,
  Plus,
  Search,
  Send,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { duplicateQuotation, markQuotationSent } from "@/app/actions/quotations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DateRangePicker, type DateRange } from "@/components/ui/date-range-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { QuotationDashboardData, QuotationDashboardRow, QuotationStatus } from "@/lib/types";
import { cn } from "@/utils/cn";
import { LeadSearchSelect } from "./LeadSearchSelect";

interface LeadOption {
  id: string;
  name: string;
  cid: string;
  phone: string;
  address?: string;
  source?: string;
  status?: string;
}

interface QuotationDashboardProps {
  data: QuotationDashboardData;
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

function formatCurrency(value: number | null | undefined) {
  return `৳${Math.round(Number(value) || 0).toLocaleString()}`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Not set";
  return new Date(value).toLocaleDateString();
}

function getVariantLabel(quotation: QuotationDashboardRow) {
  if (quotation.variant_type === "base") return quotation.variant_name || "Base";
  if (quotation.variant_type === "series") return quotation.variant_name || "Variant";
  return "Standard";
}

export function QuotationDashboard({ data }: QuotationDashboardProps) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedLead, setSelectedLead] = React.useState<LeadOption | null>(null);

  const [search, setSearch] = useQueryState("search", parseAsString.withDefault("").withOptions({ shallow: false }));
  const [localSearch, setLocalSearch] = React.useState(search);
  const [status, setStatus] = useQueryState("status", parseAsString.withDefault("all").withOptions({ shallow: false }));
  const [creatorId, setCreatorId] = useQueryState("creatorId", parseAsString.withDefault("all").withOptions({ shallow: false }));
  const [variantType, setVariantType] = useQueryState("variantType", parseAsString.withDefault("all").withOptions({ shallow: false }));
  const [sortBy, setSortBy] = useQueryState("sortBy", parseAsString.withDefault("updated_at").withOptions({ shallow: false }));
  const [order, setOrder] = useQueryState("order", parseAsString.withDefault("desc").withOptions({ shallow: false }));
  const [page, setPage] = useQueryState("page", parseAsInteger.withDefault(data.page).withOptions({ shallow: false }));
  const [startDate, setStartDate] = useQueryState("startDate", parseAsString.withOptions({ shallow: false }));
  const [endDate, setEndDate] = useQueryState("endDate", parseAsString.withOptions({ shallow: false }));

  React.useEffect(() => {
    setLocalSearch(search);
  }, [search]);

  const dateRange: DateRange = React.useMemo(() => {
    const from = startDate && isValid(parseISO(startDate)) ? parseISO(startDate) : undefined;
    const to = endDate && isValid(parseISO(endDate)) ? parseISO(endDate) : undefined;
    return { from, to };
  }, [startDate, endDate]);

  const handleDateChange = (range: DateRange) => {
    setPage(1);
    setStartDate(range.from ? format(range.from, "yyyy-MM-dd") : null);
    setEndDate(range.to ? format(range.to, "yyyy-MM-dd") : null);
  };

  const handleSearch = () => {
    setPage(1);
    setSearch(localSearch.trim() || null);
  };

  const clearFilters = () => {
    setLocalSearch("");
    setSearch(null);
    setStatus("all");
    setCreatorId("all");
    setVariantType("all");
    setSortBy("updated_at");
    setOrder("desc");
    setStartDate(null);
    setEndDate(null);
    setPage(1);
  };

  const openQuotation = (quotation: QuotationDashboardRow) => {
    router.push(`/quotations?leadId=${quotation.lead_id}&quotationId=${quotation.id}`);
  };

  const handleDuplicate = (quotation: QuotationDashboardRow) => {
    startTransition(async () => {
      const result = await duplicateQuotation(quotation.id);
      if (!result.success) {
        toast.error(result.error || "Quotation could not be duplicated.");
        return;
      }
      toast.success("Quotation duplicated.");
      router.push(`/quotations?leadId=${result.data.lead_id}&quotationId=${result.data.id}`);
    });
  };

  const handleMarkSent = (quotation: QuotationDashboardRow) => {
    startTransition(async () => {
      const result = await markQuotationSent(quotation.id);
      if (!result.success) {
        toast.error(result.error || "Quotation status could not be updated.");
        return;
      }
      toast.success("Quotation marked as sent.");
      router.refresh();
    });
  };

  const handleCreateFromLead = () => {
    if (!selectedLead) {
      toast.error("Select a lead first.");
      return;
    }
    router.push(`/quotations?leadId=${selectedLead.id}`);
  };

  const hasFilters = Boolean(
    search ||
      status !== "all" ||
      creatorId !== "all" ||
      variantType !== "all" ||
      sortBy !== "updated_at" ||
      order !== "desc" ||
      startDate ||
      endDate,
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-white shadow-sm">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tight text-foreground">Quotations</h1>
                <p className="text-sm font-medium text-muted-foreground">
                  Review, filter, and continue lead quotations.
                </p>
              </div>
            </div>
          </div>
          <Button
            onClick={() => setCreateOpen(true)}
            className="h-10 gap-2 bg-[var(--brand-primary)] font-bold hover:bg-[var(--brand-secondary)]"
          >
            <Plus className="h-4 w-4" />
            Create Quotation
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Total Quotations" value={String(data.stats.total_count)} />
          <StatCard label="Quoted Value" value={formatCurrency(data.stats.total_quoted_value)} />
          <StatCard label="Draft" value={String(data.stats.draft_count)} />
          <StatCard label="Sent / Approved" value={String(data.stats.sent_or_approved_count)} />
          <StatCard label="Approved Value" value={formatCurrency(data.stats.approved_value)} />
        </div>

        <Card className="border-border bg-card shadow-sm">
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
              <div className="relative min-w-0 flex-1">
                <button
                  type="button"
                  onClick={handleSearch}
                  className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-[var(--brand-primary)]"
                  aria-label="Search quotations"
                >
                  <Search className="h-4 w-4" />
                </button>
                <Input
                  value={localSearch}
                  onChange={event => setLocalSearch(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Enter") handleSearch();
                  }}
                  placeholder="Search quotation number, lead name, or CID..."
                  className="h-10 rounded-xl pl-11 text-sm font-semibold"
                />
              </div>

              <DateRangePicker
                value={dateRange}
                onChange={handleDateChange}
                placeholder="Updated date"
                className="min-w-60"
              />

              <Select
                value={status}
                onValueChange={value => {
                  setPage(1);
                  setStatus(value);
                }}
              >
                <SelectTrigger className="h-10 w-full rounded-xl text-xs font-bold xl:w-40">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  {data.filters.statuses.map(item => (
                    <SelectItem key={item} value={item}>{statusLabels[item]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={variantType}
                onValueChange={value => {
                  setPage(1);
                  setVariantType(value);
                }}
              >
                <SelectTrigger className="h-10 w-full rounded-xl text-xs font-bold xl:w-40">
                  <SelectValue placeholder="Variant" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="standard">Standard</SelectItem>
                  <SelectItem value="base">Base</SelectItem>
                  <SelectItem value="series">Variant</SelectItem>
                </SelectContent>
              </Select>

              {data.filters.is_admin && (
                <Select
                  value={creatorId}
                  onValueChange={value => {
                    setPage(1);
                    setCreatorId(value);
                  }}
                >
                  <SelectTrigger className="h-10 w-full rounded-xl text-xs font-bold xl:w-48">
                    <SelectValue placeholder="Creator" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Creators</SelectItem>
                    {data.filters.creators.map(user => (
                      <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={sortBy}
                  onValueChange={value => {
                    setPage(1);
                    setSortBy(value);
                  }}
                >
                  <SelectTrigger className="h-9 w-40 rounded-xl text-xs font-bold">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="updated_at">Updated</SelectItem>
                    <SelectItem value="created_at">Created</SelectItem>
                    <SelectItem value="total">Total</SelectItem>
                    <SelectItem value="quotation_no">Quotation No</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={order}
                  onValueChange={value => {
                    setPage(1);
                    setOrder(value);
                  }}
                >
                  <SelectTrigger className="h-9 w-32 rounded-xl text-xs font-bold">
                    <SelectValue placeholder="Order" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="desc">Desc</SelectItem>
                    <SelectItem value="asc">Asc</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9 gap-2 text-xs font-bold">
                  <FilterX className="h-4 w-4" />
                  Clear Filters
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {data.quotations.length === 0 ? (
          <Card className="border-dashed bg-card">
            <CardContent className="p-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <FileText className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-black text-foreground">No quotations found</h2>
              <p className="mx-auto mt-1 max-w-md text-sm font-medium text-muted-foreground">
                Adjust filters or create a new quotation from an accessible lead.
              </p>
              <Button onClick={() => setCreateOpen(true)} className="mt-5 gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)]">
                <Plus className="h-4 w-4" />
                Create Quotation
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {data.quotations.map(quotation => (
              <QuotationCard
                key={quotation.id}
                quotation={quotation}
                isPending={isPending}
                onOpen={() => openQuotation(quotation)}
                onDuplicate={() => handleDuplicate(quotation)}
                onMarkSent={() => handleMarkSent(quotation)}
              />
            ))}
          </div>
        )}

        {data.total_pages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-muted-foreground">
              Page <span className="text-foreground">{data.page}</span> of{" "}
              <span className="text-foreground">{data.total_pages}</span>
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(Math.max(1, page - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.total_pages}
                onClick={() => setPage(Math.min(data.total_pages, page + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Create Quotation</DialogTitle>
            <DialogDescription>
              Select a lead to open the quotation builder.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <LeadSearchSelect
              value={selectedLead?.id ?? null}
              selectedName={selectedLead ? `${selectedLead.name} ${selectedLead.cid ? `(${selectedLead.cid})` : ""}` : ""}
              onSelect={setSelectedLead}
              onClear={() => setSelectedLead(null)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button
                onClick={handleCreateFromLead}
                disabled={!selectedLead}
                className="gap-2 bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)]"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="border-border bg-card shadow-sm">
      <CardContent className="p-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</p>
        <p className="mt-2 text-xl font-black text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}

function QuotationCard({
  quotation,
  isPending,
  onOpen,
  onDuplicate,
  onMarkSent,
}: {
  quotation: QuotationDashboardRow;
  isPending: boolean;
  onOpen: () => void;
  onDuplicate: () => void;
  onMarkSent: () => void;
}) {
  const variantLabel = getVariantLabel(quotation);

  return (
    <Card className="border-border bg-card shadow-sm transition hover:border-[var(--brand-primary)]/40">
      <CardContent className="p-5">
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-black text-foreground">
                  {quotation.quotation_no || "Untitled quotation"}
                </h2>
                <Badge variant="outline" className={cn("rounded-full text-[10px] font-black", statusClasses[quotation.status])}>
                  {statusLabels[quotation.status]}
                </Badge>
                <Badge variant="outline" className="rounded-full border-violet-200 bg-violet-50 text-[10px] font-black text-violet-700 dark:border-violet-900/60 dark:bg-violet-950/40 dark:text-violet-200">
                  <GitBranch className="mr-1 h-3 w-3" />
                  {variantLabel}
                </Badge>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
                <Link href={`/leads/${quotation.lead_id}`} className="inline-flex items-center gap-1 text-foreground hover:text-[var(--brand-primary)]">
                  <User className="h-3.5 w-3.5" />
                  {quotation.lead?.name || "Lead"}
                </Link>
                {quotation.lead?.cid && (
                  <>
                    <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                    <span>{quotation.lead.cid}</span>
                  </>
                )}
                {quotation.lead?.status && (
                  <>
                    <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
                    <span>{quotation.lead.status}</span>
                  </>
                )}
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total</p>
              <p className="text-xl font-black text-foreground">{formatCurrency(quotation.total ?? quotation.amount)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/50 p-3 md:grid-cols-4">
            <MiniFact label="Items" value={String(quotation.item_count ?? 0)} />
            <MiniFact label="Created" value={formatDate(quotation.created_at)} />
            <MiniFact label="Updated" value={formatDate(quotation.updated_at)} />
            <MiniFact label="Creator" value={quotation.created_by_user?.name || "Unknown"} />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {quotation.status === "draft" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onMarkSent}
                disabled={isPending}
                className="h-9 gap-2 text-xs font-bold"
              >
                <Send className="h-3.5 w-3.5" />
                Mark Sent
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onDuplicate}
              disabled={isPending}
              className="h-9 gap-2 text-xs font-bold"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onOpen}
              className="h-9 gap-2 bg-[var(--brand-primary)] text-xs font-bold hover:bg-[var(--brand-secondary)]"
            >
              Open
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function MiniFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-xs font-black text-foreground">{value}</p>
    </div>
  );
}
