"use client";

import { useEffect, useMemo, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addMonths, endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import { ChevronLeft, ChevronRight, Eye, EyeOff, Plus, Trash2, Wallet } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useI18n } from "@/i18n/provider";
import { useSettings, useUpdateSettings } from "@/hooks/use-account";
import {
  createTransaction,
  deleteBudget,
  deleteTransaction,
  listBudgets,
  listTransactions,
  upsertBudget,
} from "@/services/finance";
import { statsFinanceMonthly } from "@/services/analytics";
import { formatMoney, parseAmount } from "@/lib/format";
import { toDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Transaction, TransactionType } from "@/types/models";

const PRESET_CATEGORIES = {
  expense: ["Ăn uống", "Nhà ở", "Di chuyển", "Sức khỏe", "Học tập", "Giải trí", "Mua sắm", "Khác"],
  income: ["Lương", "Freelance", "Đầu tư", "Thưởng", "Khác"],
};

function FinanceInner() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const params = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const { data: settings } = useSettings();
  const updateSettings = useUpdateSettings();

  const [monthDate, setMonthDate] = useState(() => startOfMonth(new Date()));
  const [txModal, setTxModal] = useState(false);
  const [budgetModal, setBudgetModal] = useState(false);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | TransactionType>("all");

  const currency = settings?.currency || "VND";
  const hideAmounts = Boolean(settings?.privacy?.hide_amounts);

  const monthKey = format(monthDate, "yyyy-MM-01");
  const fromDate = format(startOfMonth(monthDate), "yyyy-MM-dd");
  const toDate = format(endOfMonth(monthDate), "yyyy-MM-dd");
  const chartFrom = format(subMonths(monthDate, 5), "yyyy-MM-01");

  const { data: transactions = [] } = useQuery({
    queryKey: ["transactions", fromDate, toDate],
    queryFn: () => listTransactions(fromDate, toDate),
  });
  const { data: budgets = [] } = useQuery({
    queryKey: ["budgets", monthKey],
    queryFn: () => listBudgets(monthKey),
  });
  const { data: monthlySeries = [] } = useQuery({
    queryKey: ["stats-finance-monthly", chartFrom, monthKey],
    queryFn: () => statsFinanceMonthly(chartFrom, monthKey),
  });

  useEffect(() => {
    if (params.get("new") === "1") {
      setTxModal(true);
      router.replace("/finance");
    }
  }, [params, router]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["transactions"] });
    qc.invalidateQueries({ queryKey: ["budgets"] });
    qc.invalidateQueries({ queryKey: ["stats-finance-monthly"] });
  };

  const createTxMut = useMutation({
    mutationFn: createTransaction,
    onSuccess: () => {
      invalidate();
      setTxModal(false);
      toast({ title: t("common.saved"), tone: "success" });
    },
  });

  const delTxMut = useMutation({
    mutationFn: deleteTransaction,
    onSuccess: () => {
      invalidate();
      setDeletingTx(null);
    },
  });

  const saveBudgetMut = useMutation({
    mutationFn: upsertBudget,
    onSuccess: () => {
      invalidate();
      setBudgetModal(false);
      toast({ title: t("common.saved"), tone: "success" });
    },
  });

  const delBudgetMut = useMutation({
    mutationFn: deleteBudget,
    onSuccess: invalidate,
  });

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    const byCat = new Map<string, number>();
    for (const tx of transactions) {
      const amt = Number(tx.amount);
      if (tx.type === "income") income += amt;
      else {
        expense += amt;
        byCat.set(tx.category, (byCat.get(tx.category) ?? 0) + amt);
      }
    }
    return { income, expense, net: income - expense, byCat };
  }, [transactions]);

  const money = (v: number, sign = false) => (hideAmounts ? "••••••" : formatMoney(v, currency, locale, { sign }));
  const filteredTx = transactions.filter((x) => typeFilter === "all" || x.type === typeFilter);

  const toggleHide = () => {
    updateSettings.mutate({
      privacy: {
        activity_log: settings?.privacy?.activity_log ?? true,
        hide_amounts: !hideAmounts,
      },
    });
  };

  return (
    <PageTransition className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => setMonthDate((d) => subMonths(d, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="font-mono text-sm font-medium min-w-[90px] text-center">{format(monthDate, "MM / yyyy")}</span>
          <Button variant="ghost" size="icon" onClick={() => setMonthDate((d) => addMonths(d, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={toggleHide}>
            {hideAmounts ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{hideAmounts ? t("finance.showAmounts") : t("finance.hideAmounts")}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setBudgetModal(true)}>
            {t("finance.newBudget")}
          </Button>
          <Button variant="primary" size="sm" onClick={() => setTxModal(true)}>
            <Plus className="h-3.5 w-3.5" />
            {t("finance.newTransaction")}
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel p-5">
          <p className="text-xs text-muted">{t("finance.income")}</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-success mt-1.5">{money(totals.income)}</p>
        </div>
        <div className="glass-panel p-5">
          <p className="text-xs text-muted">{t("finance.expense")}</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-danger mt-1.5">{money(totals.expense)}</p>
        </div>
        <div className="glass-panel p-5">
          <p className="text-xs text-muted">{t("finance.net")}</p>
          <p className={cn("text-2xl font-semibold font-mono tabular-nums mt-1.5", totals.net >= 0 ? "text-fg" : "text-danger")}>
            {money(totals.net, true)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* 6-month Cashflow Chart */}
        <section className="lg:col-span-3 glass-panel p-5">
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted mb-4">{t("analytics.financeOverview")}</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries.map((m) => ({ ...m, label: m.month.slice(0, 7) }))}>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "rgb(var(--muted))" }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip
                  formatter={(v: number) => (hideAmounts ? "••••••" : formatMoney(v, currency, locale))}
                  contentStyle={{
                    background: "rgb(var(--elevated))",
                    border: "1px solid rgb(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="income" name={t("finance.income")} fill="rgb(var(--success))" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expense" name={t("finance.expense")} fill="rgb(var(--danger))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Budgets */}
        <section className="lg:col-span-2 glass-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium uppercase tracking-wider text-muted">{t("finance.budgets")}</h3>
          </div>
          {budgets.length === 0 ? (
            <p className="text-xs text-muted py-6 text-center">{t("common.empty")}</p>
          ) : (
            <ul className="space-y-4">
              {budgets.map((b) => {
                const spent = b.category === null ? totals.expense : totals.byCat.get(b.category) ?? 0;
                const pct = Number(b.amount) > 0 ? (spent / Number(b.amount)) * 100 : 0;
                const over = pct > 100;
                return (
                  <li key={b.id} className="space-y-1.5 group">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-fg">{b.category ?? t("finance.overallBudget")}</span>
                      <div className="flex items-center gap-2">
                        <span className={cn("font-mono text-2xs", over ? "text-danger font-semibold" : "text-muted")}>
                          {money(spent)} / {money(Number(b.amount))}
                        </span>
                        <button
                          type="button"
                          onClick={() => delBudgetMut.mutate(b.id)}
                          className="opacity-0 group-hover:opacity-100 text-muted hover:text-danger"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <ProgressBar value={Math.min(100, pct)} tone={over ? "danger" : pct > 80 ? "warning" : "accent"} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Transactions table */}
      <section className="glass-panel overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
          <h3 className="text-xs font-medium uppercase tracking-wider text-muted">{t("finance.transactions")}</h3>
          <div className="inline-flex rounded border border-line p-0.5 text-2xs">
            {(["all", "expense", "income"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setTypeFilter(v)}
                className={cn("px-2.5 py-0.5 rounded font-medium", typeFilter === v ? "bg-sunken text-fg" : "text-muted")}
              >
                {v === "all" ? t("common.all") : v === "income" ? t("finance.income") : t("finance.expense")}
              </button>
            ))}
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <EmptyState icon={<Wallet className="h-6 w-6" />} title={t("finance.empty")} className="border-0 rounded-none" />
        ) : (
          <ul className="divide-y divide-line/60">
            {filteredTx.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-sunken/30 text-sm group">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-fg">{tx.category}</span>
                    <span className="font-mono text-2xs text-muted">{tx.occurred_on}</span>
                  </div>
                  {tx.note && <p className="text-xs text-muted truncate mt-0.5">{tx.note}</p>}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={cn(
                      "font-mono font-medium tabular-nums",
                      tx.type === "income" ? "text-success" : "text-fg",
                    )}
                  >
                    {money(tx.type === "income" ? Number(tx.amount) : -Number(tx.amount), true)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeletingTx(tx)}
                    className="opacity-0 group-hover:opacity-100 text-muted hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Add transaction modal */}
      <TransactionModal
        open={txModal}
        currency={currency}
        onClose={() => setTxModal(false)}
        onSave={(d) => createTxMut.mutate(d)}
        loading={createTxMut.isPending}
      />

      {/* Budget modal */}
      <BudgetModal
        open={budgetModal}
        month={monthKey}
        currency={currency}
        onClose={() => setBudgetModal(false)}
        onSave={(d) => saveBudgetMut.mutate(d)}
        loading={saveBudgetMut.isPending}
      />

      <ConfirmDialog
        open={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        onConfirm={() => deletingTx && delTxMut.mutate(deletingTx.id)}
        title={t("common.confirmDeleteTitle")}
        description={t("common.confirmDeleteDesc")}
        loading={delTxMut.isPending}
      />
    </PageTransition>
  );
}

function TransactionModal({
  open,
  currency,
  onClose,
  onSave,
  loading,
}: {
  open: boolean;
  currency: string;
  onClose: () => void;
  onSave: (d: { type: TransactionType; amount: number; currency: string; category: string; note: string | null; occurred_on: string }) => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  const [type, setType] = useState<TransactionType>("expense");
  const [amountRaw, setAmountRaw] = useState("");
  const [category, setCategory] = useState(PRESET_CATEGORIES.expense[0]!);
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => toDateKey(new Date()));

  useEffect(() => {
    setCategory(PRESET_CATEGORIES[type][0]!);
  }, [type]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(amountRaw, currency);
    if (!amount || amount <= 0) return;
    onSave({ type, amount, currency, category: category.trim(), note: note.trim() || null, occurred_on: date });
    setAmountRaw("");
    setNote("");
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("finance.newTransaction")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" size="sm" onClick={submit} loading={loading}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(["expense", "income"] as const).map((tp) => (
            <Button key={tp} variant={type === tp ? "primary" : "secondary"} size="sm" onClick={() => setType(tp)}>
              {tp === "expense" ? t("finance.expense") : t("finance.income")}
            </Button>
          ))}
        </div>
        <div>
          <Label>
            {t("common.amount")} ({currency})
          </Label>
          <Input required inputMode="decimal" value={amountRaw} onChange={(e) => setAmountRaw(e.target.value)} placeholder="150000" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("common.category")}</Label>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              {PRESET_CATEGORIES[type].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>{t("common.date")}</Label>
            <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <div>
          <Label>{t("common.notes")}</Label>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

function BudgetModal({
  open,
  month,
  currency,
  onClose,
  onSave,
  loading,
}: {
  open: boolean;
  month: string;
  currency: string;
  onClose: () => void;
  onSave: (d: { category: string | null; amount: number; month: string }) => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  const [category, setCategory] = useState<string>("");
  const [amountRaw, setAmountRaw] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(amountRaw, currency);
    if (!amount || amount <= 0) return;
    onSave({ category: category || null, amount, month });
    setAmountRaw("");
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("finance.newBudget")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" size="sm" onClick={submit} loading={loading}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label>{t("common.category")}</Label>
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t("finance.overallBudget")}</option>
            {PRESET_CATEGORIES.expense.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>
            {t("common.amount")} ({currency})
          </Label>
          <Input required inputMode="decimal" value={amountRaw} onChange={(e) => setAmountRaw(e.target.value)} placeholder="5000000" />
        </div>
      </form>
    </Modal>
  );
}

export default function FinancePage() {
  return (
    <Suspense>
      <FinanceInner />
    </Suspense>
  );
}
