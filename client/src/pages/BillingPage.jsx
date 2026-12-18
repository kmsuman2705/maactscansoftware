import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Search, X, UserPlus, CheckCircle2, Calculator, ReceiptIndianRupee } from 'lucide-react';
import { api } from '../api';
import { formatCurrency, todayISO, fromLocalInputValue, isValidMobile } from '../utils/format';
import Receipt from '../components/Receipt';

const emptyForm = () => ({
  patient_name: '',
  patient_mobile: '',
  age: '',
  gender: '',
  doctor_id: '',
  discount: '',
  paid_amount: '',
  notes: '',
  created_at: todayISO() + 'T' + new Date().toTimeString().slice(0,5),
});

export default function BillingPage() {
  const [doctors, setDoctors] = useState([]);
  const [scans, setScans] = useState([]);
  const [form, setForm] = useState(emptyForm());
  const [selectedScans, setSelectedScans] = useState([]); // [{scan_id, scan_name, price}]
  const [scanQuery, setScanQuery] = useState('');
  const [scanPickerOpen, setScanPickerOpen] = useState(false);
  const scanPickerRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [receiptBill, setReceiptBill] = useState(null);

  // new doctor inline
  const [addingDoctor, setAddingDoctor] = useState(false);
  const [newDoctorName, setNewDoctorName] = useState('');
  const [newDoctorPhone, setNewDoctorPhone] = useState('');
  const [newDoctorCommission, setNewDoctorCommission] = useState('');
  const [doctorSaving, setDoctorSaving] = useState(false);

  // new scan inline
  const [addingScan, setAddingScan] = useState(false);
  const [newScanName, setNewScanName] = useState('');
  const [newScanPrice, setNewScanPrice] = useState('');
  const [scanSaving, setScanSaving] = useState(false);

  const loadMeta = async () => {
    try {
      const [d, s] = await Promise.all([api.getDoctors(), api.getScans()]);
      setDoctors(d);
      setScans(s);
      setForm((f) => {
        if (f.doctor_id) return f;
        const self = d.find((x) => /^self$/i.test(x.name)) || d[0];
        return self ? { ...f, doctor_id: String(self.id) } : f;
      });
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => { loadMeta(); }, []);

  useEffect(() => {
    if (!scanPickerOpen) return;
    const onDown = (e) => {
      if (scanPickerRef.current && !scanPickerRef.current.contains(e.target)) {
        setScanPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [scanPickerOpen]);

  const totalAmount = useMemo(
    () => selectedScans.reduce((sum, s) => sum + (Number(s.price) || 0), 0),
    [selectedScans]
  );
  const discount = Math.max(0, Number(form.discount) || 0);
  const paidAmount = Math.max(0, Number(form.paid_amount) || 0);
  const netAmount = Math.max(0, totalAmount - discount);
  const dueAmount = Math.max(0, netAmount - paidAmount);

  const filteredScans = useMemo(() => {
    const q = scanQuery.trim().toLowerCase();
    if (!q) return scans;
    return scans.filter((s) => s.name.toLowerCase().includes(q));
  }, [scans, scanQuery]);

  const toggleScan = (scan) => {
    setSelectedScans((prev) => {
      const exists = prev.find((p) => p.scan_id === scan.id);
      if (exists) return prev.filter((p) => p.scan_id !== scan.id);
      return [...prev, { scan_id: scan.id, scan_name: scan.name, price: Number(scan.price) }];
    });
  };

  const removeSelectedScan = (scanId) => {
    setSelectedScans((prev) => prev.filter((p) => p.scan_id !== scanId));
  };

  const handleAddDoctor = async () => {
    if (!newDoctorName.trim()) return;
    setDoctorSaving(true);
    try {
      const doc = await api.createDoctor({ name: newDoctorName.trim(), phone: newDoctorPhone.trim(), commission_percent: Number(newDoctorCommission) || 0 });
      setDoctors((prev) => [...prev, { ...doc, patient_count: 0 }].sort((a,b) => a.name.localeCompare(b.name)));
      setForm((f) => ({ ...f, doctor_id: String(doc.id) }));
      setNewDoctorName('');
      setNewDoctorPhone('');
      setNewDoctorCommission('');
      setAddingDoctor(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setDoctorSaving(false);
    }
  };

  const handleAddScan = async () => {
    if (!newScanName.trim()) return;
    setScanSaving(true);
    try {
      const scan = await api.createScan({ name: newScanName.trim(), price: Number(newScanPrice) || 0 });
      setScans((prev) => [...prev, scan].sort((a,b) => a.name.localeCompare(b.name)));
      setSelectedScans((prev) => [...prev, { scan_id: scan.id, scan_name: scan.name, price: Number(scan.price) }]);
      setNewScanName('');
      setNewScanPrice('');
      setAddingScan(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setScanSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!form.patient_name.trim()) { setError('Patient name is required.'); return; }
    if (!isValidMobile(form.patient_mobile)) { setError('Valid 10-digit patient mobile number is required.'); return; }
    if (!form.doctor_id) { setError('Refer doctor is required. Select Self if no doctor is available.'); return; }
    if (selectedScans.length === 0) { setError('Select at least one scan/test.'); return; }
    if (discount > totalAmount) { setError('Discount cannot be greater than total amount.'); return; }
    if (paidAmount > netAmount) { setError('Paid amount cannot be greater than net amount.'); return; }

    setSaving(true);
    try {
      const payload = {
        patient_name: form.patient_name.trim(),
        patient_mobile: form.patient_mobile.trim(),
        age: form.age ? Number(form.age) : null,
        gender: form.gender,
        doctor_id: form.doctor_id ? Number(form.doctor_id) : null,
        items: selectedScans.map((s) => ({ scan_id: s.scan_id, scan_name: s.scan_name, price: s.price })),
        discount,
        paid_amount: paidAmount,
        notes: form.notes,
        created_at: fromLocalInputValue(form.created_at),
      };
      const bill = await api.createBill(payload);
      setSuccess(`Bill ${bill.bill_no || `MCS-${String(bill.id).padStart(5, '0')}`} created successfully.`);
      setReceiptBill(bill);
      const reset = emptyForm();
      const self = doctors.find((x) => /^self$/i.test(x.name)) || doctors[0];
      if (self) reset.doctor_id = String(self.id);
      setForm(reset);
      setSelectedScans([]);
      setScanQuery('');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(emptyForm());
    setSelectedScans([]);
    setError('');
    setSuccess('');
    setScanQuery('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">New Bill</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Create a patient bill and track payment status.</p>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
          <span className="text-slate-400 dark:text-slate-500">Date:</span> <span className="font-medium text-slate-700 dark:text-slate-200">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}</span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-start justify-between gap-3">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-rose-400 hover:text-rose-700 dark:hover:text-rose-300"><X size={16} /></button>
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600" />
            <span>{success}</span>
          </div>
          <button onClick={() => setSuccess('')} className="text-emerald-400 hover:text-emerald-700"><X size={16} /></button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Patient details */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Patient Details</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Basic information about the patient.</p>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Patient Name <span className="text-rose-500">*</span></span>
                <input
                  type="text"
                  value={form.patient_name}
                  onChange={(e) => setForm({ ...form, patient_name: e.target.value })}
                  placeholder="Enter patient full name"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Mobile Number <span className="text-rose-500">*</span></span>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={13}
                  value={form.patient_mobile}
                  onChange={(e) => setForm({ ...form, patient_mobile: e.target.value.replace(/[^\d+\s-]/g, '') })}
                  placeholder="e.g. 9876543210"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Age</span>
                  <input
                    type="number"
                    min="0"
                    max="150"
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: e.target.value })}
                    placeholder="Years"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Gender</span>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 bg-white dark:bg-slate-900"
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Bill Date & Time</span>
                <input
                  type="datetime-local"
                  value={form.created_at}
                  onChange={(e) => setForm({ ...form, created_at: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <div className="block">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Refer Doctor <span className="text-rose-500">*</span></span>
                  <button
                    type="button"
                    onClick={() => setAddingDoctor((v) => !v)}
                    className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:hover:text-brand-300 inline-flex items-center gap-1"
                  >
                    <UserPlus size={13} />
                    {addingDoctor ? 'Cancel' : 'Add new'}
                  </button>
                </div>
                <select
                  required
                  value={form.doctor_id}
                  onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 bg-white dark:bg-slate-900"
                >
                  <option value="" disabled>Select referring doctor</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">Mandatory. Choose <span className="font-medium text-slate-600 dark:text-slate-300">Self</span> if no referring doctor is available.</p>
                {addingDoctor && (
                  <div className="mt-3 rounded-lg border border-brand-100 bg-brand-50 dark:bg-brand-950/50 p-3 space-y-2">
                    <p className="text-xs font-medium text-brand-800">Add new doctor</p>
                    <input
                      type="text"
                      value={newDoctorName}
                      onChange={(e) => setNewDoctorName(e.target.value)}
                      placeholder="Doctor name"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={newDoctorPhone}
                      onChange={(e) => setNewDoctorPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <label className="block">
                      <span className="text-xs font-medium text-brand-800">Commission %</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={newDoctorCommission}
                        onChange={(e) => setNewDoctorCommission(e.target.value)}
                        placeholder="0"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </label>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleAddDoctor}
                        disabled={doctorSaving || !newDoctorName.trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                      >
                        <Plus size={14} /> {doctorSaving ? 'Saving...' : 'Save Doctor'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Scans */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Scans / Tests <span className="text-rose-500">*</span></h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Select one or more scans for this bill.</p>
              </div>
              <button
                type="button"
                onClick={() => setAddingScan((v) => !v)}
                className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:hover:text-brand-300 inline-flex items-center gap-1 shrink-0"
              >
                <Plus size={13} /> {addingScan ? 'Cancel' : 'Add new scan'}
              </button>
            </div>
            <div className="p-5 space-y-4">
              {addingScan && (
                <div className="rounded-lg border border-brand-100 bg-brand-50 dark:bg-brand-950/50 p-3 flex flex-col sm:flex-row gap-2 sm:items-end">
                  <label className="block flex-1">
                    <span className="text-xs font-medium text-brand-800">Scan name</span>
                    <input
                      type="text"
                      value={newScanName}
                      onChange={(e) => setNewScanName(e.target.value)}
                      placeholder="e.g. MRI Brain"
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                  <label className="block w-full sm:w-36">
                    <span className="text-xs font-medium text-brand-800">Price (₹)</span>
                    <input
                      type="number"
                      min="0"
                      value={newScanPrice}
                      onChange={(e) => setNewScanPrice(e.target.value)}
                      placeholder="0"
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleAddScan}
                    disabled={scanSaving || !newScanName.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    <Plus size={15} /> {scanSaving ? 'Saving...' : 'Add'}
                  </button>
                </div>
              )}

              <div className="relative" ref={scanPickerRef}>
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  value={scanQuery}
                  onChange={(e) => { setScanQuery(e.target.value); setScanPickerOpen(true); }}
                  onFocus={() => setScanPickerOpen(true)}
                  placeholder="Search and select scans..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                />
                {scanPickerOpen && (
                  <div className="absolute z-20 mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg max-h-64 overflow-y-auto">
                    <div className="sticky top-0 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Available scans</span>
                      <button type="button" onClick={() => setScanPickerOpen(false)} className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100">Close</button>
                    </div>
                    {filteredScans.length === 0 ? (
                      <div className="px-3 py-6 text-sm text-slate-500 dark:text-slate-400 text-center">No scans found.</div>
                    ) : (
                      filteredScans.map((scan) => {
                        const checked = selectedScans.some((p) => p.scan_id === scan.id);
                        return (
                          <label key={scan.id} className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-50 last:border-b-0 ${checked ? 'bg-brand-50 dark:bg-brand-950/40' : ''}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleScan(scan)}
                              className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-brand-600 focus:ring-brand-500"
                            />
                            <span className="flex-1 text-sm text-slate-800 dark:text-slate-100">{scan.name}</span>
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{formatCurrency(scan.price)}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
              {scanPickerOpen && <div className="text-xs text-slate-400 dark:text-slate-500">Tip: click outside the list or press Close when done selecting.</div>}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Selected scans ({selectedScans.length})</span>
                  {selectedScans.length > 0 && (
                    <button type="button" onClick={() => setSelectedScans([])} className="text-xs text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400">Clear all</button>
                  )}
                </div>
                {selectedScans.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/70 px-4 py-8 text-center">
                    <p className="text-sm text-slate-500 dark:text-slate-400">No scans selected yet.</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Use the search box above to add scans to this bill.</p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="text-left px-4 py-2.5 font-medium">Scan / Test</th>
                          <th className="text-right px-4 py-2.5 font-medium w-32">Price</th>
                          <th className="w-12 px-2 py-2.5"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {selectedScans.map((s) => (
                          <tr key={s.scan_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:hover:bg-slate-800/50">
                            <td className="px-4 py-2.5 text-slate-800 dark:text-slate-100">{s.scan_name}</td>
                            <td className="px-4 py-2.5 text-right font-medium text-slate-700 dark:text-slate-200">{formatCurrency(s.price)}</td>
                            <td className="px-2 py-2.5 text-right">
                              <button type="button" onClick={() => removeSelectedScan(s.scan_id)} className="p-1.5 rounded-md text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40">
                                <Trash2 size={15} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Notes (optional)</h2>
            </div>
            <div className="p-5">
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={2}
                placeholder="Any internal note for this bill..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </section>
        </div>

        {/* Summary */}
        <div className="lg:col-span-1">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm sticky top-20">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300 flex items-center justify-center">
                <Calculator size={16} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Bill Summary</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Auto-calculated totals</p>
              </div>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-300">Total Amount</span>
                <span className="font-semibold text-slate-900 dark:text-slate-50 text-base">{formatCurrency(totalAmount)}</span>
              </div>

              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Discount (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value })}
                  placeholder="0.00"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>

              <div className="flex items-center justify-between text-sm py-2 border-y border-dashed border-slate-200 dark:border-slate-700">
                <span className="text-slate-600 dark:text-slate-300">Net Amount</span>
                <span className="font-semibold text-slate-900 dark:text-slate-50">{formatCurrency(netAmount)}</span>
              </div>

              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Paid Amount (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.paid_amount}
                  onChange={(e) => setForm({ ...form, paid_amount: e.target.value })}
                  placeholder="0.00"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100"
                />
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => setForm({ ...form, paid_amount: String(netAmount) })}
                    className="text-[11px] px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700">Pay full</button>
                  <button type="button" onClick={() => setForm({ ...form, paid_amount: '' })}
                    className="text-[11px] px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700">Clear</button>
                </div>
              </label>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Paid</span>
                  <span className="font-medium text-emerald-700 dark:text-emerald-300">{formatCurrency(paidAmount)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-100">Due Amount</span>
                  <span className={`text-xl font-bold ${dueAmount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'}`}>
                    {formatCurrency(dueAmount)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Status: <span className={`font-semibold ${dueAmount <= 0 ? 'text-emerald-700 dark:text-emerald-300' : paidAmount > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-rose-700 dark:text-rose-300'}`}>
                    {dueAmount <= 0 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Pending'}
                  </span>
                </p>
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60 shadow-sm shadow-brand-600/20 transition-colors"
                >
                  <ReceiptIndianRupee size={17} />
                  {saving ? 'Saving...' : 'Generate Bill'}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>

      {receiptBill && <Receipt bill={receiptBill} onClose={() => setReceiptBill(null)} />}
    </div>
  );
}
