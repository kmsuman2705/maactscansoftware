import { useEffect, useMemo, useState } from 'react';
import { Search, Printer, Pencil, Trash2, IndianRupee, Filter, X, ChevronDown, ChevronUp } from 'lucide-react';
import { api } from '../api';
import { formatCurrency, formatDate, statusBadge } from '../utils/format';
import Modal from '../components/Modal';
import Receipt from '../components/Receipt';

export default function BillsPage() {
  const [bills, setBills] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [q, setQ] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sortKey, setSortKey] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');

  const [receiptBill, setReceiptBill] = useState(null);
  const [paymentBill, setPaymentBill] = useState(null);
  const [paymentValue, setPaymentValue] = useState('');
  const [paymentSaving, setPaymentSaving] = useState(false);

  const [editBill, setEditBill] = useState(null);
  const [editItems, setEditItems] = useState([]);
  const [editSaving, setEditSaving] = useState(false);
  const [editScans, setEditScans] = useState([]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (q.trim()) params.q = q.trim();
      if (doctorFilter) params.doctor_id = doctorFilter;
      if (statusFilter) params.status = statusFilter;
      if (from) params.from = from;
      if (to) params.to = to;
      const data = await api.getBills(params);
      setBills(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.getDoctors().then(setDoctors).catch(() => {});
    api.getScans().then(setEditScans).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, doctorFilter, statusFilter, from, to]);

  const sortedBills = useMemo(() => {
    const copy = [...bills];
    copy.sort((a, b) => {
      let av = a[sortKey];
      let bv = b[sortKey];
      if (sortKey === 'created_at') { av = new Date(a.created_at).getTime(); bv = new Date(b.created_at).getTime(); }
      if (typeof av === 'string') av = av.toLowerCase();
      if (typeof bv === 'string') bv = bv.toLowerCase();
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
    return copy;
  }, [bills, sortKey, sortDir]);

  const totals = useMemo(() => {
    return bills.reduce((acc, b) => {
      acc.count += 1;
      acc.total += Number(b.total_amount) || 0;
      acc.paid += Number(b.paid_amount) || 0;
      acc.due += Number(b.due_amount) || 0;
      return acc;
    }, { count: 0, total: 0, paid: 0, due: 0 });
  }, [bills]);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('desc'); }
  };

  const openReceipt = async (bill) => {
    try {
      const full = await api.getBill(bill.id);
      setReceiptBill(full);
    } catch (e) {
      setError(e.message);
    }
  };

  const openPayment = (bill) => {
    setPaymentBill(bill);
    setPaymentValue(String(bill.paid_amount ?? 0));
  };

  const savePayment = async () => {
    if (!paymentBill) return;
    const val = Number(paymentValue);
    if (Number.isNaN(val) || val < 0) return;
    setPaymentSaving(true);
    try {
      await api.updateBillPayment(paymentBill.id, val);
      setPaymentBill(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setPaymentSaving(false);
    }
  };

  const markPaid = async (bill) => {
    try {
      const fullPaid = (Number(bill.total_amount) || 0) - (Number(bill.discount) || 0);
      await api.updateBillPayment(bill.id, fullPaid);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDelete = async (bill) => {
    if (!confirm(`Delete bill #${String(bill.id).padStart(5,'0')} for ${bill.patient_name}? This cannot be undone.`)) return;
    try {
      await api.deleteBill(bill.id);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const openEdit = async (bill) => {
    try {
      const full = await api.getBill(bill.id);
      setEditBill({
        ...full,
        doctor_id: full.doctor_id ? String(full.doctor_id) : '',
        age: full.age ?? '',
        discount: String(full.discount ?? 0),
        paid_amount: String(full.paid_amount ?? 0),
      });
      setEditItems((full.items || []).map((it) => ({ scan_id: it.scan_id, scan_name: it.scan_name, price: Number(it.price) })));
    } catch (e) {
      setError(e.message);
    }
  };

  const editTotal = useMemo(() => editItems.reduce((s, it) => s + (Number(it.price) || 0), 0), [editItems]);
  const editDiscount = Math.max(0, Number(editBill?.discount) || 0);
  const editPaid = Math.max(0, Number(editBill?.paid_amount) || 0);
  const editDue = Math.max(0, editTotal - editDiscount - editPaid);

  const saveEdit = async () => {
    if (!editBill) return;
    if (!editBill.patient_name.trim()) { setError('Patient name is required.'); return; }
    if (editItems.length === 0) { setError('At least one scan is required.'); return; }
    setEditSaving(true);
    try {
      await api.updateBill(editBill.id, {
        patient_name: editBill.patient_name.trim(),
        age: editBill.age ? Number(editBill.age) : null,
        gender: editBill.gender || '',
        doctor_id: editBill.doctor_id ? Number(editBill.doctor_id) : null,
        items: editItems,
        discount: editDiscount,
        paid_amount: editPaid,
        notes: editBill.notes || '',
        created_at: editBill.created_at,
      });
      setEditBill(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setEditSaving(false);
    }
  };

  const removeEditItem = (idx) => setEditItems((prev) => prev.filter((_, i) => i !== idx));
  const addEditScan = (scanId) => {
    const scan = editScans.find((s) => String(s.id) === String(scanId));
    if (!scan) return;
    if (editItems.some((i) => i.scan_id === scan.id)) return;
    setEditItems((prev) => [...prev, { scan_id: scan.id, scan_name: scan.name, price: Number(scan.price) }]);
  };

  const clearFilters = () => {
    setQ(''); setDoctorFilter(''); setStatusFilter(''); setFrom(''); setTo('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">All Bills</h1>
          <p className="text-sm text-slate-500 mt-1">Search, manage payments, and print receipts.</p>
        </div>
        <div className="text-sm text-slate-500">
          Showing <span className="font-semibold text-slate-800">{bills.length}</span> bill{bills.length === 1 ? '' : 's'}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-start justify-between gap-3">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-rose-400 hover:text-rose-700"><X size={16} /></button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard label="Total Bills" value={totals.count} />
        <SummaryCard label="Total Amount" value={formatCurrency(totals.total)} />
        <SummaryCard label="Collected" value={formatCurrency(totals.paid)} tone="green" />
        <SummaryCard label="Total Due" value={formatCurrency(totals.due)} tone={totals.due > 0 ? 'red' : 'green'} />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by patient, doctor, or bill #..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 min-w-[170px]">
                <option value="">All Doctors</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
                <option value="">All Status</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Filter size={15} className="text-slate-400" />
              <span className="text-slate-500">Date range:</span>
            </div>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
            <span className="text-slate-400 text-sm">to</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
            {(q || doctorFilter || statusFilter || from || to) && (
              <button onClick={clearFilters} className="text-sm text-slate-500 hover:text-slate-800 underline underline-offset-2">Clear filters</button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[980px]">
            <thead className="bg-slate-50/80 border-b border-slate-100">
              <tr>
                <SortHeader label="Bill #" k="id" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} />
                <SortHeader label="Date" k="created_at" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} />
                <SortHeader label="Patient" k="patient_name" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} />
                <th className="px-4 py-3 font-medium text-slate-500 text-left">Refer Doctor</th>
                <th className="px-4 py-3 font-medium text-slate-500 text-left">Scans</th>
                <SortHeader label="Total" k="total_amount" align="right" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} />
                <SortHeader label="Due" k="due_amount" align="right" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} />
                <th className="px-4 py-3 font-medium text-slate-500 text-left">Status</th>
                <th className="px-4 py-3 font-medium text-slate-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={9} className="px-4 py-14 text-center text-slate-500">Loading bills...</td></tr>
              ) : sortedBills.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-14 text-center">
                  <p className="text-slate-600 font-medium">No bills found</p>
                  <p className="text-slate-400 text-sm mt-1">Try adjusting your filters or create a new bill.</p>
                </td></tr>
              ) : (
                sortedBills.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">#{String(b.id).padStart(5, '0')}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDate(b.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{b.patient_name}</div>
                      <div className="text-xs text-slate-400">{b.age ? `${b.age} yrs` : ''}{b.age && b.gender ? ' • ' : ''}{b.gender || ''}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{b.doctor_name || <span className="text-slate-400">—</span>}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-[220px]">
                      <div className="truncate" title={b.scan_names || ''}>{b.scan_names || <span className="text-slate-400">—</span>}</div>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-800 whitespace-nowrap">
                      <div>{formatCurrency(b.total_amount)}</div>
                      {Number(b.discount) > 0 && <div className="text-[11px] text-slate-400">Disc. {formatCurrency(b.discount)}</div>}
                    </td>
                    <td className="px-4 py-3 text-right font-medium whitespace-nowrap">
                      <span className={Number(b.due_amount) > 0 ? 'text-rose-600' : 'text-emerald-600'}>{formatCurrency(b.due_amount)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusBadge(b.payment_status)}`}>
                        {b.payment_status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {Number(b.due_amount) > 0 && (
                          <button onClick={() => markPaid(b)} title="Mark as fully paid" className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50">
                            <IndianRupee size={16} />
                          </button>
                        )}
                        <button onClick={() => openPayment(b)} title="Update payment" className="p-1.5 rounded-md text-slate-500 hover:text-brand-700 hover:bg-brand-50">
                          <span className="text-[11px] font-semibold px-1">₹</span>
                        </button>
                        <button onClick={() => openReceipt(b)} title="Print receipt" className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100">
                          <Printer size={16} />
                        </button>
                        <button onClick={() => openEdit(b)} title="Edit bill" className="p-1.5 rounded-md text-slate-500 hover:text-brand-700 hover:bg-brand-50">
                          <Pencil size={16} />
                        </button>
                        <button onClick={() => handleDelete(b)} title="Delete bill" className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50">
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

      {receiptBill && <Receipt bill={receiptBill} onClose={() => setReceiptBill(null)} />}

      <Modal open={!!paymentBill} onClose={() => setPaymentBill(null)} title="Update Payment">
        {paymentBill && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Patient</span><span className="font-medium text-slate-800">{paymentBill.patient_name}</span></div>
              <div className="flex justify-between mt-1"><span className="text-slate-500">Bill</span><span className="font-medium text-slate-800">#{String(paymentBill.id).padStart(5,'0')}</span></div>
              <div className="flex justify-between mt-1"><span className="text-slate-500">Net Amount</span><span className="font-medium text-slate-800">{formatCurrency(Number(paymentBill.total_amount) - Number(paymentBill.discount))}</span></div>
              <div className="flex justify-between mt-1"><span className="text-slate-500">Current Due</span><span className="font-semibold text-rose-600">{formatCurrency(paymentBill.due_amount)}</span></div>
            </div>
            <label className="block">
              <span className="text-sm font-medium text-slate-700">Paid Amount (total received)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={paymentValue}
                onChange={(e) => setPaymentValue(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPaymentValue(String((Number(paymentBill.total_amount) || 0) - (Number(paymentBill.discount) || 0)))} className="text-xs px-2.5 py-1.5 rounded bg-slate-100 text-slate-700 hover:bg-slate-200">Set fully paid</button>
              <button type="button" onClick={() => setPaymentValue('0')} className="text-xs px-2.5 py-1.5 rounded bg-slate-100 text-slate-700 hover:bg-slate-200">Set unpaid</button>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPaymentBill(null)} className="px-4 py-2 text-sm font-medium text-slate-700 rounded-lg hover:bg-slate-100">Cancel</button>
              <button onClick={savePayment} disabled={paymentSaving} className="px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-60">
                {paymentSaving ? 'Saving...' : 'Update Payment'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!editBill} onClose={() => setEditBill(null)} title={`Edit Bill #${editBill ? String(editBill.id).padStart(5,'0') : ''}`} wide>
        {editBill && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Patient Name</span>
                <input value={editBill.patient_name} onChange={(e) => setEditBill({ ...editBill, patient_name: e.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">Age</span>
                  <input type="number" value={editBill.age} onChange={(e) => setEditBill({ ...editBill, age: e.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">Gender</span>
                  <select value={editBill.gender || ''} onChange={(e) => setEditBill({ ...editBill, gender: e.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
              </div>
              <label className="block sm:col-span-2">
                <span className="text-sm font-medium text-slate-700">Refer Doctor</span>
                <select value={editBill.doctor_id} onChange={(e) => setEditBill({ ...editBill, doctor_id: e.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20">
                  <option value="">Select referring doctor</option>
                  {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-700">Scans / Tests</span>
                <select onChange={(e) => { addEditScan(e.target.value); e.target.value=''; }} className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white" defaultValue="">
                  <option value="">+ Add scan...</option>
                  {editScans.map((s) => <option key={s.id} value={s.id}>{s.name} ({formatCurrency(s.price)})</option>)}
                </select>
              </div>
              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr><th className="text-left px-3 py-2 font-medium">Scan</th><th className="text-right px-3 py-2 font-medium">Price</th><th className="w-10"></th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {editItems.length === 0 ? (
                      <tr><td colSpan={3} className="px-3 py-6 text-center text-slate-400">No scans selected.</td></tr>
                    ) : editItems.map((it, idx) => (
                      <tr key={`${it.scan_id}-${idx}`}>
                        <td className="px-3 py-2 text-slate-800">{it.scan_name}</td>
                        <td className="px-3 py-2 text-right text-slate-700">{formatCurrency(it.price)}</td>
                        <td className="px-2 py-2 text-right">
                          <button onClick={() => removeEditItem(idx)} className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"><X size={14} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Discount (₹)</span>
                <input type="number" min="0" step="0.01" value={editBill.discount} onChange={(e) => setEditBill({ ...editBill, discount: e.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Paid Amount (₹)</span>
                <input type="number" min="0" step="0.01" value={editBill.paid_amount} onChange={(e) => setEditBill({ ...editBill, paid_amount: e.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
              </label>
              <div className="block">
                <span className="text-sm font-medium text-slate-700">Due (auto)</span>
                <div className={`mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold ${editDue > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {formatCurrency(editDue)}
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm flex flex-wrap gap-x-6 gap-y-1">
              <span className="text-slate-500">Total: <span className="font-semibold text-slate-800">{formatCurrency(editTotal)}</span></span>
              <span className="text-slate-500">Net: <span className="font-semibold text-slate-800">{formatCurrency(Math.max(0, editTotal - editDiscount))}</span></span>
              <span className="text-slate-500">Status: <span className="font-semibold text-slate-800">{editDue <= 0 ? 'Paid' : editPaid > 0 ? 'Partial' : 'Pending'}</span></span>
            </div>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">Notes</span>
              <textarea rows={2} value={editBill.notes || ''} onChange={(e) => setEditBill({ ...editBill, notes: e.target.value })} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button onClick={() => setEditBill(null)} className="px-4 py-2 text-sm font-medium text-slate-700 rounded-lg hover:bg-slate-100">Cancel</button>
              <button onClick={saveEdit} disabled={editSaving} className="px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-60">
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function SortHeader({ label, k, align = 'left', sortKey, sortDir, onToggle }) {
  return (
    <th className={`px-4 py-3 font-medium text-slate-500 ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button type="button" onClick={() => onToggle(k)} className="inline-flex items-center gap-1 hover:text-slate-800">
        <span>{label}</span>
        {sortKey === k ? (sortDir === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <span className="w-3.5" />}
      </button>
    </th>
  );
}

function SummaryCard({ label, value, tone = 'default' }) {
  const toneClass = tone === 'green' ? 'text-emerald-700' : tone === 'red' ? 'text-rose-600' : 'text-slate-900';
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${toneClass}`}>{value}</p>
    </div>
  );
}
