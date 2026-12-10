import { useEffect, useState } from 'react';
import { FileSpreadsheet, Printer, Search, CalendarRange, UserRound, TrendingUp, Wallet, BadgePercent, ReceiptText } from 'lucide-react';
import { api } from '../api';
import { formatCurrency, formatDate, todayISO, downloadCsv, statusBadge } from '../utils/format';

function monthStart() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

export default function ReportsPage() {
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState('');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayISO());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);

  useEffect(() => {
    api.getDoctors().then((d) => {
      setDoctors(d);
      // pick the first non-self doctor if available, else first
      if (d.length > 0) {
        const preferred = d.find((x) => !/self|walk/i.test(x.name)) || d[0];
        setDoctorId(String(preferred.id));
      }
    }).catch((e) => setError(e.message));
  }, []);

  const loadReport = async () => {
    if (!doctorId) { setReport(null); return; }
    setLoading(true);
    setError('');
    try {
      const data = await api.getDoctorReport({ doctor_id: doctorId, startDate: from, endDate: to });
      setReport(data);
    } catch (e) {
      setError(e.message);
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (doctorId) loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctorId, from, to]);

  const summary = report?.summary || { total_patients: 0, total_bills: 0, total_amount: 0, total_discount: 0, total_paid: 0, total_due: 0, commission_percent: 0, commission_amount: 0 };
  const bills = report?.bills || [];

  const handleExportCsv = () => {
    if (!report) return;
    const docName = report.doctor?.name || 'Doctor';
    const header = ['Bill No', 'Date', 'Patient Name', 'Age', 'Gender', 'Scans', 'Total Amount', 'Discount', 'Paid Amount', 'Due Amount', 'Status'];
    const rows = bills.map((b) => [
      `#${String(b.id).padStart(5, '0')}`,
      formatDate(b.created_at),
      b.patient_name,
      b.age ?? '',
      b.gender ?? '',
      b.scan_names || '',
      Number(b.total_amount).toFixed(2),
      Number(b.discount).toFixed(2),
      Number(b.paid_amount).toFixed(2),
      Number(b.due_amount).toFixed(2),
      b.payment_status,
    ]);
    const totalsRow = ['TOTAL', '', '', '', '', `${summary.total_patients} patients`,
      Number(summary.total_amount).toFixed(2),
      Number(summary.total_discount).toFixed(2),
      Number(summary.total_paid).toFixed(2),
      Number(summary.total_due).toFixed(2),
      ''
    ];
    const meta = [
      [`Doctor Report - ${docName}`],
      [`Period: ${from || 'Start'} to ${to || 'End'}`],
      [`Total Referred Amount: ${Number(summary.total_amount).toFixed(2)}`],
      [`Commission: ${Number(summary.commission_percent).toFixed(2)}%  |  Commission Payable: ${Number(summary.commission_amount).toFixed(2)}`],
      [],
      header,
      ...rows,
      [],
      totalsRow,
    ];
    const safeName = docName.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    downloadCsv(`doctor_report_${safeName}_${from || 'all'}_${to || 'all'}.csv`, meta);
  };

  const handlePrint = () => {
    window.print();
  };

  const netCollected = Number(summary.total_paid) || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between no-print">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Doctor-Wise Report</h1>
          <p className="text-sm text-slate-500 mt-1">Track referrals, revenue, discounts, and dues by doctor.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCsv}
            disabled={!report || bills.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileSpreadsheet size={16} className="text-emerald-600" />
            Export CSV
          </button>
          <button
            onClick={handlePrint}
            disabled={!report}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50 shadow-sm shadow-brand-600/20"
          >
            <Printer size={16} />
            Print / Save PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="no-print rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 no-print">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <label className="block md:col-span-2">
            <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5"><UserRound size={14} className="text-slate-400" /> Refer Doctor</span>
            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">Select a doctor</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5"><CalendarRange size={14} className="text-slate-400" /> Start Date</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5"><CalendarRange size={14} className="text-slate-400" /> End Date</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <QuickRange label="Today" onClick={() => { const t = todayISO(); setFrom(t); setTo(t); }} />
          <QuickRange label="This Month" onClick={() => { setFrom(monthStart()); setTo(todayISO()); }} />
          <QuickRange label="Last 30 Days" onClick={() => {
            const end = new Date();
            const start = new Date();
            start.setDate(end.getDate() - 30);
            const pad = (n) => String(n).padStart(2, '0');
            const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
            setFrom(fmt(start)); setTo(fmt(end));
          }} />
          <QuickRange label="All Time" onClick={() => { setFrom(''); setTo(''); }} />
        </div>
      </div>

      {/* Print header */}
      <div className="hidden print:block mb-4">
        <h1 className="text-2xl font-bold text-slate-900">Doctor Referral Report</h1>
        <p className="text-sm text-slate-600 mt-1">Doctor: <span className="font-semibold">{report?.doctor?.name || '-'}</span></p>
        <p className="text-sm text-slate-600">Period: {from || 'Start'} to {to || 'End'}</p>
        <p className="text-sm text-slate-600">Generated: {new Date().toLocaleString('en-IN')}</p>
      </div>

      {!doctorId ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-10 text-center text-slate-500">
          <Search size={28} className="mx-auto text-slate-300 mb-3" />
          <p className="font-medium text-slate-700">Select a doctor to view the report</p>
          <p className="text-sm text-slate-400 mt-1">Choose a referring doctor and date range above.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard icon={ReceiptText} label="Total Patients" value={summary.total_patients} color="bg-sky-50 text-sky-700" />
            <StatCard icon={TrendingUp} label="Total Amount" value={formatCurrency(summary.total_amount)} color="bg-violet-50 text-violet-700" />
            <StatCard icon={BadgePercent} label="Total Discount" value={formatCurrency(summary.total_discount)} color="bg-amber-50 text-amber-700" />
            <StatCard icon={Wallet} label="Collected" value={formatCurrency(netCollected)} color="bg-emerald-50 text-emerald-700" />
            <StatCard icon={Wallet} label="Total Due" value={formatCurrency(summary.total_due)} color={Number(summary.total_due) > 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'} />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center gap-2 mb-4">
              <div className="h-8 w-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center">
                <BadgePercent size={16} />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Referral Commission</h2>
                <p className="text-xs text-slate-500">{report?.doctor?.name || '—'}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Referred Amount</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">{formatCurrency(summary.total_amount)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Commission %</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">{Number(summary.commission_percent).toFixed(2)}%</p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">Commission Payable</p>
                <p className="mt-1 text-xl font-semibold text-emerald-700">{formatCurrency(summary.commission_amount)}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden print-area">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Referred Patients {report?.doctor ? <span className="text-slate-400 font-normal">— {report.doctor.name}</span> : ''}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {from || 'Start'} to {to || 'End'} • {bills.length} record{bills.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[900px]">
                <thead className="bg-slate-50/80 border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-slate-500">Bill #</th>
                    <th className="px-4 py-3 text-left font-medium text-slate-500">Date</th>
                    <th className="px-4 py-3 text-left font-medium text-slate-500">Patient</th>
                    <th className="px-4 py-3 text-left font-medium text-slate-500">Scans</th>
                    <th className="px-4 py-3 text-right font-medium text-slate-500">Total</th>
                    <th className="px-4 py-3 text-right font-medium text-slate-500">Discount</th>
                    <th className="px-4 py-3 text-right font-medium text-slate-500">Paid</th>
                    <th className="px-4 py-3 text-right font-medium text-slate-500">Due</th>
                    <th className="px-4 py-3 text-left font-medium text-slate-500">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={9} className="px-4 py-14 text-center text-slate-500">Loading report...</td></tr>
                  ) : bills.length === 0 ? (
                    <tr><td colSpan={9} className="px-4 py-14 text-center">
                      <p className="text-slate-600 font-medium">No records for this filter</p>
                      <p className="text-slate-400 text-sm mt-1">Try a different date range or doctor.</p>
                    </td></tr>
                  ) : (
                    bills.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">#{String(b.id).padStart(5, '0')}</td>
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDate(b.created_at)}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{b.patient_name}</div>
                          <div className="text-xs text-slate-400">{b.age ? `${b.age} yrs` : ''}{b.age && b.gender ? ' • ' : ''}{b.gender || ''}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-[260px]"><div className="truncate" title={b.scan_names || ''}>{b.scan_names || '—'}</div></td>
                        <td className="px-4 py-3 text-right text-slate-800 whitespace-nowrap">{formatCurrency(b.total_amount)}</td>
                        <td className="px-4 py-3 text-right text-slate-600 whitespace-nowrap">{formatCurrency(b.discount)}</td>
                        <td className="px-4 py-3 text-right text-emerald-700 whitespace-nowrap">{formatCurrency(b.paid_amount)}</td>
                        <td className="px-4 py-3 text-right font-medium whitespace-nowrap">
                          <span className={Number(b.due_amount) > 0 ? 'text-rose-600' : 'text-emerald-600'}>{formatCurrency(b.due_amount)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusBadge(b.payment_status)}`}>
                            {b.payment_status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {bills.length > 0 && (
                  <tfoot className="bg-slate-50 border-t border-slate-200">
                    <tr className="font-semibold text-slate-800">
                      <td className="px-4 py-3" colSpan={4}>Total ({summary.total_patients} patients)</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(summary.total_amount)}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(summary.total_discount)}</td>
                      <td className="px-4 py-3 text-right text-emerald-700">{formatCurrency(summary.total_paid)}</td>
                      <td className="px-4 py-3 text-right text-rose-600">{formatCurrency(summary.total_due)}</td>
                      <td className="px-4 py-3"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          <p className="text-xs text-slate-400 no-print">
            Tip: Use "Print / Save PDF" and choose "Save as PDF" in the print dialog to export a PDF report.
          </p>
        </>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
        </div>
        <div className={`h-9 w-9 rounded-xl flex items-center justify-center ${color}`}>
          <Icon size={18} />
        </div>
      </div>
    </div>
  );
}

function QuickRange({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 hover:text-slate-900 transition-colors"
    >
      {label}
    </button>
  );
}
