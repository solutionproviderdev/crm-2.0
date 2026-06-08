"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageSquare,
  Phone,
  Plus,
  Receipt,
  Search,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import {
  recordPayment,
  searchPaymentEligibleLeads,
} from "@/app/actions/payments";
import type {
  PaymentDashboardData,
  PaymentDashboardRow,
  SmsTemplate,
} from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface PaymentsDashboardProps {
  data: PaymentDashboardData;
}

const DEFAULT_PAYMENT_MESSAGE =
  "Dear {lead_name}, we received payment of ৳{payment_amount} for {company_name}. Total paid: ৳{total_paid}. Due: ৳{total_due}. Thank you.";

const PAYMENT_METHODS = ["Cash", "Bank Transfer", "Bkash", "Nagad", "Cheque"];

function formatMoney(value: number) {
  return `৳${Math.round(value || 0).toLocaleString()}`;
}

function formatDate(value?: string | null) {
  if (!value) return "No payments yet";
  return new Date(value).toLocaleDateString();
}

function renderMessage(
  body: string,
  row: PaymentDashboardRow | null,
  amount: string,
  method: string,
  date: string,
  companyName: string,
) {
  if (!row) return body;
  const paymentAmount = Number(amount) || 0;
  const totalPaid = row.total_paid + paymentAmount;
  const totalDue = Math.max(0, row.sold_amount - totalPaid);
  return body
    .replaceAll("{lead_name}", row.lead.name || "")
    .replaceAll("{cid}", row.lead.cid || "")
    .replaceAll("{phone}", row.lead.phones[0] || "")
    .replaceAll("{status}", row.lead.status || "")
    .replaceAll("{owner_name}", row.lead.owner_name || "")
    .replaceAll("{company_name}", companyName || "Solution Provider")
    .replaceAll("{payment_amount}", Math.round(paymentAmount).toLocaleString())
    .replaceAll("{payment_method}", method)
    .replaceAll("{payment_date}", date ? new Date(date).toLocaleDateString() : "")
    .replaceAll("{total_paid}", Math.round(totalPaid).toLocaleString())
    .replaceAll("{total_due}", Math.round(totalDue).toLocaleString())
    .replaceAll("{sold_amount}", Math.round(row.sold_amount).toLocaleString());
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase text-muted-foreground">{label}</p>
          <p className="mt-1 text-xl font-black text-foreground">{value}</p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export function PaymentsDashboard({ data }: PaymentsDashboardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState<PaymentDashboardRow | null>(null);
  const [leadQuery, setLeadQuery] = useState("");
  const [leadResults, setLeadResults] = useState<PaymentDashboardRow[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState(PAYMENT_METHODS[0]);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [sendSms, setSendSms] = useState(false);
  const [phone, setPhone] = useState("");
  const [templateId, setTemplateId] = useState("__default__");
  const [messageBody, setMessageBody] = useState(DEFAULT_PAYMENT_MESSAGE);
  const [isPending, startTransition] = useTransition();

  const renderedMessage = useMemo(
    () => renderMessage(messageBody, selectedRow, amount, method, paymentDate, data.company_name),
    [amount, data.company_name, messageBody, method, paymentDate, selectedRow],
  );

  useEffect(() => {
    if (!isDialogOpen || leadQuery.trim().length < 2) {
      return;
    }
    let alive = true;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      const result = await searchPaymentEligibleLeads(leadQuery);
      if (!alive) return;
      setLeadResults(result.success ? result.data : []);
      setIsSearching(false);
    }, 250);

    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [isDialogOpen, leadQuery]);

  function setFilter(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (!value || value === "all") params.delete(key);
    else params.set(key, value);
    params.delete("page");
    router.replace(`${pathname}?${params.toString()}`);
  }

  function openPaymentDialog(row?: PaymentDashboardRow) {
    setSelectedRow(row || null);
    setLeadQuery(row ? `${row.lead.name} ${row.lead.cid || ""}`.trim() : "");
    setAmount("");
    setMethod(PAYMENT_METHODS[0]);
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setNote("");
    setSendSms(false);
    setPhone(row?.lead.phones[0] || "");
    setTemplateId("__default__");
    setMessageBody(DEFAULT_PAYMENT_MESSAGE);
    setIsDialogOpen(true);
  }

  function selectTemplate(id: string) {
    setTemplateId(id);
    if (id === "__default__") {
      setMessageBody(DEFAULT_PAYMENT_MESSAGE);
      return;
    }
    const template = data.templates.find((item) => item.id === id);
    if (template) setMessageBody(template.body);
  }

  async function submitPayment() {
    if (!selectedRow) {
      toast.error("Select an eligible sold lead first.");
      return;
    }

    startTransition(async () => {
      const result = await recordPayment({
        lead_id: selectedRow.lead.id,
        amount: Number(amount),
        payment_method: method,
        payment_date: paymentDate,
        payment_note: note,
        payment_status: "Paid",
        send_confirmation: sendSms,
        confirmation_phone: phone,
        confirmation_message: renderedMessage,
        sms_template_id: templateId === "__default__" ? null : templateId,
      });

      if (!result.success) {
        toast.error(result.error);
        return;
      }

      if (result.data.sms_error) {
        toast.warning(`Payment saved, SMS failed: ${result.data.sms_error}`);
      } else {
        toast.success(sendSms ? "Payment saved and confirmation sent" : "Payment saved");
      }

      setIsDialogOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="min-h-screen bg-background p-6 text-foreground">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tight">Payments</h1>
                <p className="text-sm font-medium text-muted-foreground">
                  Record collections for sold leads with sent or approved quotations.
                </p>
              </div>
            </div>
          </div>
          <Button onClick={() => openPaymentDialog()} className="gap-2 font-bold">
            <Plus className="h-4 w-4" />
            Add Payment
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total Collected" value={formatMoney(data.stats.total_collected)} icon={WalletCards} />
          <StatCard label="Pending Due" value={formatMoney(data.stats.pending_due)} icon={Receipt} />
          <StatCard label="Paid Today" value={formatMoney(data.stats.paid_today)} icon={CalendarDays} />
          <StatCard label="Eligible Projects" value={String(data.stats.eligible_projects)} icon={CheckCircle2} />
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <div className="grid gap-3 lg:grid-cols-[1.7fr_1fr_1fr_1fr_1fr_1fr_1fr]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                defaultValue={searchParams.get("search") || ""}
                placeholder="Search by lead, CID, phone, owner..."
                className="pl-9"
                onKeyDown={(event) => {
                  if (event.key === "Enter") setFilter("search", event.currentTarget.value);
                }}
                onBlur={(event) => setFilter("search", event.currentTarget.value)}
              />
            </div>
            <Select defaultValue={searchParams.get("status") || "all"} onValueChange={(value) => setFilter("status", value)}>
              <SelectTrigger><SelectValue placeholder="Payment status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All payments</SelectItem>
                <SelectItem value="due">Due remaining</SelectItem>
                <SelectItem value="paid">Fully paid</SelectItem>
              </SelectContent>
            </Select>
            <Select defaultValue={searchParams.get("ownerId") || "all"} onValueChange={(value) => setFilter("ownerId", value)}>
              <SelectTrigger><SelectValue placeholder="Owner" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All owners</SelectItem>
                {data.filters.owners.map((owner) => (
                  <SelectItem key={owner.id} value={owner.id}>{owner.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="date"
              defaultValue={searchParams.get("startDate") || ""}
              onChange={(event) => setFilter("startDate", event.target.value)}
              title="Start date"
            />
            <Input
              type="date"
              defaultValue={searchParams.get("endDate") || ""}
              onChange={(event) => setFilter("endDate", event.target.value)}
              title="End date"
            />
            <Select defaultValue={searchParams.get("sortBy") || "due"} onValueChange={(value) => setFilter("sortBy", value)}>
              <SelectTrigger><SelectValue placeholder="Sort" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="due">Due amount</SelectItem>
                <SelectItem value="paid">Paid amount</SelectItem>
                <SelectItem value="sold">Sold amount</SelectItem>
                <SelectItem value="updated_at">Latest payment</SelectItem>
              </SelectContent>
            </Select>
            <Select defaultValue={searchParams.get("order") || "desc"} onValueChange={(value) => setFilter("order", value)}>
              <SelectTrigger><SelectValue placeholder="Order" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="desc">High to low</SelectItem>
                <SelectItem value="asc">Low to high</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          {data.rows.length === 0 ? (
            <div className="col-span-full rounded-lg border border-dashed border-border bg-card p-10 text-center">
              <p className="text-sm font-bold text-foreground">No payment-ready records found</p>
              <p className="mt-1 text-sm text-muted-foreground">
                A record must be sold and have at least one sent or approved quotation.
              </p>
            </div>
          ) : (
            data.rows.map((row) => (
              <div key={row.lead.id} className="rounded-lg border border-border bg-card p-5 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-black text-foreground">{row.lead.name}</h2>
                      {row.lead.cid && <Badge variant="outline">{row.lead.cid}</Badge>}
                      <Badge className={row.total_due <= 0 ? "bg-emerald-600" : "bg-amber-600"}>
                        {row.total_due <= 0 ? "Paid" : "Due"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs font-medium text-muted-foreground">
                      Owner: {row.lead.owner_name || "Unassigned"} · Latest: {formatDate(row.latest_payment?.payment_date)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/leads/${row.lead.id}`}>Lead</Link>
                    </Button>
                    <Button size="sm" onClick={() => openPaymentDialog(row)}>
                      Add Payment
                    </Button>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-md bg-muted/50 p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Quotation</p>
                    <p className="text-sm font-black">{formatMoney(row.quotation_total)}</p>
                  </div>
                  <div className="rounded-md bg-muted/50 p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Sold</p>
                    <p className="text-sm font-black">{formatMoney(row.sold_amount)}</p>
                  </div>
                  <div className="rounded-md bg-muted/50 p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Paid</p>
                    <p className="text-sm font-black text-emerald-600">{formatMoney(row.total_paid)}</p>
                  </div>
                  <div className="rounded-md bg-muted/50 p-3">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Due</p>
                    <p className="text-sm font-black text-amber-600">{formatMoney(row.total_due)}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Record Payment</DialogTitle>
            </DialogHeader>

            <div className="grid gap-5">
              <div className="grid gap-2">
                <Label>Lead / Project</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={leadQuery}
                    onChange={(event) => {
                      setLeadQuery(event.target.value);
                      if (event.target.value.trim().length < 2) {
                        setLeadResults([]);
                        setIsSearching(false);
                      }
                    }}
                    placeholder="Search sold lead by name, phone, or CID"
                    className="pl-9"
                  />
                  {isSearching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
                </div>
                {leadResults.length > 0 && (
                  <div className="max-h-52 overflow-y-auto rounded-md border border-border bg-popover p-1">
                    {leadResults.map((row) => (
                      <button
                        key={row.lead.id}
                        type="button"
                        className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-muted"
                        onClick={() => {
                          setSelectedRow(row);
                          setLeadQuery(`${row.lead.name} ${row.lead.cid || ""}`.trim());
                          setPhone(row.lead.phones[0] || "");
                          setLeadResults([]);
                        }}
                      >
                        <span>
                          <span className="block text-sm font-bold">{row.lead.name}</span>
                          <span className="text-xs text-muted-foreground">{row.lead.cid || "No CID"} · Due {formatMoney(row.total_due)}</span>
                        </span>
                        <span className="text-xs font-bold text-primary">Select</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedRow && (
                <div className="grid gap-3 rounded-lg border border-border bg-muted/35 p-4 md:grid-cols-4">
                  <div><p className="text-xs text-muted-foreground">Sold Amount</p><p className="font-black">{formatMoney(selectedRow.sold_amount)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Total Paid</p><p className="font-black text-emerald-600">{formatMoney(selectedRow.total_paid)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Due</p><p className="font-black text-amber-600">{formatMoney(selectedRow.total_due)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Phone</p><p className="font-black">{selectedRow.lead.phones[0] || "Missing"}</p></div>
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="payment-amount">Amount</Label>
                  <Input id="payment-amount" type="number" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" />
                </div>
                <div className="grid gap-2">
                  <Label>Payment Method</Label>
                  <Select value={method} onValueChange={setMethod}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHODS.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="payment-date">Payment Date</Label>
                  <Input id="payment-date" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="payment-note">Reference / Note</Label>
                  <Input id="payment-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Transaction ID or remark" />
                </div>
              </div>

              <div className="rounded-lg border border-border p-4">
                <div className="flex items-center gap-3">
                  <Checkbox id="send-sms" checked={sendSms} onCheckedChange={(checked) => setSendSms(Boolean(checked))} />
                  <Label htmlFor="send-sms" className="flex items-center gap-2 font-bold">
                    <MessageSquare className="h-4 w-4" />
                    Send confirmation SMS
                  </Label>
                </div>

                {sendSms && (
                  <div className="mt-4 grid gap-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label>Phone</Label>
                        <Select value={phone} onValueChange={setPhone}>
                          <SelectTrigger><SelectValue placeholder="Select phone" /></SelectTrigger>
                          <SelectContent>
                            {(selectedRow?.lead.phones || []).map((item) => (
                              <SelectItem key={item} value={item}>{item}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <Label>Template</Label>
                        <Select value={templateId} onValueChange={selectTemplate}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__default__">Default receipt message</SelectItem>
                            {data.templates.map((template: SmsTemplate) => (
                              <SelectItem key={template.id} value={template.id}>{template.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid gap-2">
                      <Label>Editable Message</Label>
                      <Textarea value={messageBody} onChange={(event) => setMessageBody(event.target.value)} rows={4} />
                    </div>
                    <div className="rounded-md bg-muted/50 p-3">
                      <p className="mb-1 flex items-center gap-1 text-xs font-bold uppercase text-muted-foreground">
                        <Phone className="h-3 w-3" />
                        SMS Preview
                      </p>
                      <p className="whitespace-pre-wrap text-sm font-medium text-foreground">{renderedMessage}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isPending}>Cancel</Button>
                <Button onClick={submitPayment} disabled={isPending} className="gap-2 font-bold">
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Payment
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
