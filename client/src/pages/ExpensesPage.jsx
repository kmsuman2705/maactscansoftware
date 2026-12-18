import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Filter, X, Wallet, Printer, FileSpreadsheet } from 'lucide-react';
import { api } from '../api';
import { BRAND_NAME, formatCurrency, formatDate, todayISO, downloadCsv, printWithTitle } from '../utils/format';
import Modal from '../components/Modal';

const emptyForm = { id: null, title: '', amount: '', category: '', notes: '', expense_date: todayISO(), doctor_id: '' };

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [form, setForm] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (q.trim()) params.q = q.trim();
      if (from) params.from = from;
      if (to) params.to = to;
      const data = await api.getExpenses(params);
      setExpenses(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.getDoctors().then(setDoctors).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, from, to]);

  const visibleExpenses = useMemo(() => {
    if (typeFilter === 'commission') return expenses.filter((e) => e.source === 'commission' || e.category === 'Doctor Commission');
    if (typeFilter === 'other') return expenses.filter((e) => e.source !== 'commission' && e.category !== 'Doctor Commission');
    return expenses;
  }, [expenses, typeFilter]);

  const totals = useMemo(() => {
    return visibleExpenses.reduce((acc, e) => {
      acc.count += 1;
      acc.amount += Number(e.amount) || 0;
      if (e.source === 'commission' || e.category === 'Doctor Commission') acc.commission += Number(e.amount) || 0;
      else acc.other += Number(e.amount) || 0;
      return acc;
    }, { count: 0, amount: 0, commission: 0, other: 0 });
  }, [visibleExpenses]);

  const openCreate = () => setForm({ ...emptyForm, expense_date: todayISO() });
  const openEdit = (row) => setForm({
    id: row.id,
    title: row.title || '',
    amount: String(row.amount ?? ''),
    category: row.category || '',
    notes: row.notes || '',
    expense_date: (row.expense_date || '').slice(0, 10),
    doctor_id: row.doctor_id ? String(row.doctor_id) : '',
  });

  const saveExpense = async () => {
    if (!form) return;
    if (!form.title.trim()) { setError('Expense title is required.'); return; }
    const amount = Number(form.amount);
    if (Number.isNaN(amount) || amount <= 0) { setError('Amount must be greater than 0.'); return; }
    setSaving(true);
    setError('');
    try {
      const payload = {
        title: form.title.trim(),
        amount,
        category: form.category.trim(),
        notes: form.notes.trim(),
        expense_date: form.expense_date || todayISO(),
        doctor_id: form.doctor_id ? Number(form.doctor_id) : null,
      };
      if (form.doctor_id && !payload.category) payload.category = 'Doctor Commission';
      if (form.doctor_id && !payload.title) {
        const doc = doctors.find((d) => String(d.id) === String(form.doctor_id));
        payload.title = `Doctor Commission - ${doc?.name || 'Doctor'}`;
      }
      if (form.id) await api.updateExpense(form.id, payload);
      else await api.createExpense(payload);
      setForm(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteExpense = async (row) => {
    if (!confirm(`Delete expense "${row.title}"?`)) return;
    try {
      await api.deleteExpense(row.id);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const clearFilters = () => { setQ(''); setFrom(''); setTo(''); setTypeFilter('all'); };

  const handlePrintReport = () => printWithTitle(`${BRAND_NAME} - Expense Report`);

  const handleExportCsv = () => {
    const header = ['Date', 'Title', 'Category', 'Doctor / Referred By', 'Amount', 'Notes'];
    const rows = visibleExpenses.map((e) => [
      formatDate(e.expense_date),
      e.title,
      e.category || '',
      e.doctor_name || '',
      Number(e.amount).toFixed(2),
      e.notes || '',
    ]);
    downloadCsv(`MAA_CT_Scan_expense_report_${from || 'all'}_${to || 'all'}.csv`, [
      [`${BRAND_NAME} - Expense Report`],
      [`Period: ${from || 'Start'} to ${to || 'End'}`],
      [`Total: ${totals.amount.toFixed(2)} | Commission Paid: ${totals.commission.toFixed(2)} | Other: ${totals.other.toFixed(2)}`],
      [],
      header,
      ...rows,
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between no-print">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Expenses &amp; Expense Report</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Add clinic expenses and record doctor commission paid for referred patients.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExportCsv} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
            <FileSpreadsheet size={16} /> Export Report
          </button>
          <button onClick={handlePrintReport} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
            <Printer size={16} /> Print Report
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 shadow-sm shadow-brand-600/20"
          >
            <Plus size={16} /> Add Expense
          </button>
        </div>
      </div>

      <div className="hidden print:block mb-4">
        <p className="text-sm font-semibold">{BRAND_NAME}</p>
        <h1 className="text-2xl font-bold mt-1">Expense Report</h1>
        <p className="text-sm mt-1">Period: {from || 'Start'} to {to || 'End'}</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-start justify-between gap-3">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-rose-400 hover:text-rose-700 dark:hover:text-rose-300"><X size={16} /></button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Entries</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{totals.count}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Expenses</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-rose-600 dark:text-rose-400">{formatCurrency(totals.amount)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Commission Paid</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-amber-700 dark:text-amber-300">{formatCurrency(totals.commission)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Other Expenses</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">{formatCurrency(totals.other)}</p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm print-area">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3 no-print">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by title, category, or notes..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 pl-9 pr-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <Filter size={15} className="text-slate-400 dark:text-slate-500" />
              <span className="text-slate-500 dark:text-slate-400">Date range:</span>
            </div>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100" />
            <span className="text-slate-400 dark:text-slate-500 text-sm">to</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100" />
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm bg-white dark:bg-slate-900">
              <option value="all">All entries</option>
              <option value="commission">Doctor commission paid</option>
              <option value="other">Other expenses</option>
            </select>
            {(q || from || to || typeFilter !== 'all') && (
              <button onClick={clearFilters} className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 underline underline-offset-2">Clear filters</button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead className="bg-slate-50 dark:bg-slate-800/70/80 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400 text-left">Date</th>
                <th className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400 text-left">Title</th>
                <th className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400 text-left">Category</th>
                <th className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400 text-left">Referred Doctor</th>
                <th className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400 text-right">Amount</th>
                <th className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400 text-left">Notes</th>
                <th className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400 text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-14 text-center text-slate-500 dark:text-slate-400">Loading expenses...</td></tr>
              ) : visibleExpenses.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-14 text-center">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 mb-2">
                    <Wallet size={18} />
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 font-medium">No expenses yet</p>
                  <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">Click “Add Expense” to record your first entry.</p>
                </td></tr>
              ) : (
                visibleExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{formatDate(e.expense_date)}</td>
                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">{e.title}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{e.category || <span className="text-slate-400 dark:text-slate-500">—</span>}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{e.doctor_name || <span className="text-slate-400 dark:text-slate-500">—</span>}</td>
                    <td className="px-4 py-3 text-right font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap">{formatCurrency(e.amount)}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 max-w-[240px]">
                      <div className="truncate" title={e.notes || ''}>{e.notes || <span className="text-slate-400 dark:text-slate-500">—</span>}</div>
                    </td>
                    <td className="px-4 py-3 no-print">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(e)} title="Edit expense" className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-950">
                          <Pencil size={16} />
                        </button>
                        <button onClick={() => deleteExpense(e)} title="Delete expense" className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit Expense' : 'Add Expense'}>
        {form && (
          <div className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Title</span>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Electricity bill, Staff salary..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Amount (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Date</span>
                <input
                  type="date"
                  value={form.expense_date}
                  onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Category <span className="text-slate-400 dark:text-slate-500 font-normal">(optional)</span></span>
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                placeholder="e.g. Utilities, Salary, Supplies, Doctor Commission"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Referred Doctor <span className="text-slate-400 dark:text-slate-500 font-normal">(for commission paid)</span></span>
              <select
                value={form.doctor_id || ''}
                onChange={(e) => {
                  const doctor_id = e.target.value;
                  const doc = doctors.find((d) => String(d.id) === String(doctor_id));
                  setForm({
                    ...form,
                    doctor_id,
                    category: doctor_id ? 'Doctor Commission' : form.category,
                    title: doctor_id && !form.title ? `Doctor Commission - ${doc?.name || ''}` : form.title,
                  });
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm bg-white dark:bg-slate-900"
              >
                <option value="">None</option>
                {doctors.filter((d) => !/^self$/i.test(d.name)).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Notes <span className="text-slate-400 dark:text-slate-500 font-normal">(optional)</span></span>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button onClick={() => setForm(null)} className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">Close</button>
              <button onClick={saveExpense} disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-60">
                {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Add Expense'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
