import React, { useState, useMemo } from 'react';
import {
  IndianRupee,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Plus,
  Download,
  CheckCircle2,
  AlertOctagon,
  History,
  Trash2,
  Search,
} from 'lucide-react';
import { api } from '../api';

const INCOME_CATEGORIES = ['Detailing & Dusting', 'Polishing & Wax', 'Exterior Wash & Clay', 'Full Service Package', 'Advance / Deposit', 'Other Income'];
const EXPENSE_CATEGORIES = ['Tools & Equipment', 'Cleaning Supplies', 'Spare Parts', 'Staff Welfare', 'Utilities & Rent', 'Wages / Payout', 'Other Expense'];

export default function FinanceAuditPage({ data, onRefresh, notify }) {
  const { financeTransactions, auditTrail, vehicles, workers, selectedDate } = data;

  const [txTypeFilter, setTxTypeFilter] = useState('all');
  const [auditFilter, setAuditFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [formType, setFormType] = useState('income');
  const [partyName, setPartyName] = useState('');
  const [amount, setAmount] = useState('');
  const [txDate, setTxDate] = useState(selectedDate);
  const [category, setCategory] = useState('Detailing & Dusting');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [vehicleId, setVehicleId] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [receiptRef, setReceiptRef] = useState('');
  const [description, setDescription] = useState('');

  const [flaggingId, setFlaggingId] = useState(null);
  const [flagReason, setFlagReason] = useState('');

  const stats = useMemo(() => {
    let income = 0;
    let expense = 0;
    let verifiedCount = 0;
    let pendingCount = 0;
    let flaggedCount = 0;
    let flaggedAmount = 0;

    for (const tx of financeTransactions) {
      if (tx.tx_type === 'income') income += tx.amount;
      else expense += tx.amount;

      if (tx.audit_status === 'verified') verifiedCount++;
      else if (tx.audit_status === 'flagged') {
        flaggedCount++;
        flaggedAmount += tx.amount;
      } else pendingCount++;
    }
    return {
      income,
      expense,
      net: income - expense,
      verifiedCount,
      pendingCount,
      flaggedCount,
      flaggedAmount,
    };
  }, [financeTransactions]);

  const filteredTransactions = useMemo(() => {
    return financeTransactions.filter((tx) => {
      if (txTypeFilter !== 'all' && tx.tx_type !== txTypeFilter) return false;
      if (auditFilter !== 'all' && tx.audit_status !== auditFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${tx.party_name} ${tx.description} ${tx.category} ${tx.receipt_ref} ${tx.plate_number || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [financeTransactions, txTypeFilter, auditFilter, search]);

  function switchFormType(type) {
    setFormType(type);
    setCategory(type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]);
  }

  async function handleCreateTx(e) {
    e.preventDefault();
    try {
      await api.createFinanceTx({
        tx_type: formType,
        party_name: partyName.trim(),
        amount: Number(amount),
        tx_date: txDate,
        category,
        payment_method: paymentMethod,
        vehicle_id: vehicleId || null,
        worker_id: workerId || null,
        description: description.trim(),
        receipt_ref: receiptRef.trim(),
      });
      setPartyName('');
      setAmount('');
      setReceiptRef('');
      setDescription('');
      notify(
        formType === 'income' ? 'Payment received recorded' : 'Expense / tool purchase recorded',
        'success'
      );
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAudit(id, status, notes = '') {
    await api.auditFinanceTx(id, {
      audit_status: status,
      audit_notes: notes,
      audited_by: 'Owner (Admin)',
    });
    setFlaggingId(null);
    setFlagReason('');
    notify(`Transaction #${id} marked ${status}`, status === 'flagged' ? 'error' : 'success');
    await onRefresh();
  }

  async function handleDelete(id) {
    await api.deleteFinanceTx(id);
    notify(`Transaction #${id} deleted`, 'success');
    await onRefresh();
  }

  const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Money Received</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-emerald-600">{fmt(stats.income)}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">Customer payments</div>
        </div>

        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tools & Expenses</span>
            <TrendingDown className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-rose-600">{fmt(stats.expense)}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">Tools & supplies</div>
        </div>

        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Net Balance</span>
            <IndianRupee className="h-4 w-4 text-blue-600" />
          </div>
          <div className={`mt-1.5 text-2xl font-bold tracking-tight ${stats.net >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
            {fmt(stats.net)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Income minus spent</div>
        </div>

        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Audit Status</span>
            <ShieldCheck className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            {stats.verifiedCount}{' '}
            <span className="text-sm font-medium text-amber-600">/ {stats.pendingCount} pending</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Verified entries</div>
        </div>

        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Flagged</span>
            <ShieldAlert className={`h-4 w-4 ${stats.flaggedCount > 0 ? 'text-rose-600' : 'text-slate-400'}`} />
          </div>
          <div className={`mt-1.5 text-2xl font-bold tracking-tight ${stats.flaggedCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {stats.flaggedCount}{' '}
            <span className="text-xs font-medium text-slate-500">({fmt(stats.flaggedAmount)})</span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Discrepancies</div>
        </div>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT 4 COLS */}
        <div className="xl:col-span-4 space-y-6">
          <form onSubmit={handleCreateTx} className="apple-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">New Entry</h2>
              <div className="flex rounded-full bg-[#F5F5F7] p-1">
                <button
                  type="button"
                  onClick={() => switchFormType('income')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    formType === 'income' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  + Money In
                </button>
                <button
                  type="button"
                  onClick={() => switchFormType('expense')}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    formType === 'expense' ? 'bg-rose-600 text-white shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  - Spent
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {formType === 'income' ? 'Who Gave Money *' : 'Bought From / Person *'}
              </label>
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder={formType === 'income' ? 'e.g. Rajesh Sharma' : 'e.g. Bosch Tool Center (via Arjun)'}
                className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="2500"
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Date *</label>
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs text-slate-900"
                >
                  {(formType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs text-slate-900"
                >
                  {['Cash', 'UPI', 'Card', 'Bank Transfer'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Vehicle</label>
                <select
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs text-slate-900"
                >
                  <option value="">General</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate_number}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Staff</label>
                <select
                  value={workerId}
                  onChange={(e) => setWorkerId(e.target.value)}
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs text-slate-900"
                >
                  <option value="">Owner</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Receipt / Ref #</label>
              <input
                type="text"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="e.g. UPI-88412 or INV-204"
                className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {formType === 'income' ? 'Payment Details *' : 'Tools / Items Bought *'}
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={formType === 'income' ? 'e.g. Full dusting & polish' : 'e.g. 20x Microfiber cloths'}
                className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs text-slate-900"
                required
              />
            </div>

            <button
              type="submit"
              className={`flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-semibold text-white transition ${
                formType === 'income' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <Plus className="h-4 w-4" />
              {formType === 'income' ? 'Record Payment Received' : 'Record Expense'}
            </button>
          </form>

          {/* Audit Trail */}
          <div className="apple-card rounded-3xl p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <History className="h-4 w-4 text-blue-600" />
              Audit Trail
            </h3>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {auditTrail.map((a) => (
                <div key={a.id} className="rounded-2xl bg-[#F5F5F7] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        a.action === 'VERIFIED'
                          ? 'bg-emerald-100 text-emerald-700'
                          : a.action === 'FLAGGED' || a.action === 'DELETED'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {a.action}
                    </span>
                    <span className="text-[10px] text-slate-400">{a.created_at}</span>
                  </div>
                  <div className="mt-1 text-slate-700">{a.details}</div>
                  <div className="mt-0.5 text-[10px] text-slate-400">By {a.actor}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT 8 COLS */}
        <div className="xl:col-span-8">
          <div className="apple-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Financial Ledger & Audit ({filteredTransactions.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Verify receipts, flag discrepancies, and export statements.
                </p>
              </div>
              <a
                href="/api/export/finance"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </a>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search person, tool, receipt..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-full border border-black/[0.08] bg-[#F5F5F7] pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={txTypeFilter}
                onChange={(e) => setTxTypeFilter(e.target.value)}
                className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs font-medium text-slate-800"
              >
                <option value="all">All Types</option>
                <option value="income">Money Received</option>
                <option value="expense">Tools & Expenses</option>
              </select>
              <select
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs font-medium text-slate-800"
              >
                <option value="all">All Audit Statuses</option>
                <option value="pending">Pending Audit</option>
                <option value="verified">Verified</option>
                <option value="flagged">Flagged</option>
              </select>
            </div>

            <div className="space-y-3">
              {filteredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className={`rounded-2xl border p-4 transition ${
                    tx.audit_status === 'flagged'
                      ? 'border-rose-200 bg-rose-50/50'
                      : 'border-black/[0.05] bg-[#F5F5F7]'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                            tx.tx_type === 'income'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {tx.tx_type === 'income' ? 'Received' : 'Spent'}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">{tx.party_name}</span>
                        <span className="text-xs text-slate-400">• {tx.tx_date}</span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {tx.payment_method}
                        </span>
                        {tx.receipt_ref && (
                          <span className="font-mono text-[10px] font-medium text-blue-600">
                            {tx.receipt_ref}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-700">{tx.description}</p>
                      <div className="text-[11px] text-slate-500">
                        {tx.category}
                        {tx.plate_number ? ` • ${tx.plate_number}` : ''}
                        {tx.worker_name ? ` • ${tx.worker_name}` : ''}
                      </div>

                      {tx.audit_notes && (
                        <div className="mt-1.5 rounded-xl bg-white px-3 py-1.5 text-[11px] text-slate-700">
                          <span className="font-semibold">Audit Note:</span> {tx.audit_notes}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <div
                        className={`text-lg font-bold tracking-tight ${
                          tx.tx_type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {tx.tx_type === 'income' ? '+' : '-'}
                        {fmt(tx.amount)}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize ${
                            tx.audit_status === 'verified'
                              ? 'bg-emerald-100 text-emerald-700'
                              : tx.audit_status === 'flagged'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {tx.audit_status === 'verified' ? (
                            <ShieldCheck className="h-3 w-3" />
                          ) : tx.audit_status === 'flagged' ? (
                            <AlertOctagon className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {tx.audit_status}
                        </span>

                        {tx.audit_status !== 'verified' && (
                          <button
                            onClick={() => handleAudit(tx.id, 'verified', 'Verified by owner')}
                            className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-2xs hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Verify
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setFlaggingId(flaggingId === tx.id ? null : tx.id);
                            setFlagReason(tx.audit_notes || '');
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 shadow-2xs hover:bg-rose-50"
                        >
                          <AlertOctagon className="h-3 w-3" /> Flag
                        </button>
                        <button
                          onClick={() => handleDelete(tx.id)}
                          className="rounded-full p-1.5 text-slate-400 hover:bg-white hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {flaggingId === tx.id && (
                    <div className="mt-3 flex gap-2 border-t border-black/[0.06] pt-3">
                      <input
                        type="text"
                        placeholder="Enter reason for flagging..."
                        value={flagReason}
                        onChange={(e) => setFlagReason(e.target.value)}
                        className="flex-1 rounded-full border border-rose-200 bg-white px-3.5 py-1.5 text-xs text-slate-900 focus:outline-none"
                      />
                      <button
                        onClick={() => handleAudit(tx.id, 'flagged', flagReason || 'Flagged for review')}
                        className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm Flag
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
