import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatCurrency, formatDateTime, printWithTitle } from '../utils/format';

export default function Receipt({ bill, onClose }) {
  useEffect(() => {
    if (!bill) return;
    document.body.classList.add('receipt-open');
    return () => document.body.classList.remove('receipt-open');
  }, [bill]);

  const handlePrint = () => {
    const billNo = String(bill.id).padStart(5, '0');
    printWithTitle(`MAACT Scan - Bill #${billNo}`);
  };

  if (!bill) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:static print:p-0 print:block">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] no-print" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto print:shadow-none print:border-none print:max-h-none print:rounded-none print:max-w-none">
        <div className="no-print flex items-center justify-between px-5 py-3 border-b border-slate-100 sticky top-0 bg-white/95 backdrop-blur z-10">
          <h3 className="text-sm font-semibold text-slate-800">Receipt Preview</h3>
          <div className="flex items-center gap-2">
            <button onClick={handlePrint} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700 transition-colors">
              Print Receipt
            </button>
            <button onClick={onClose} className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">
              Close
            </button>
          </div>
        </div>

        <div className="p-8 print-area print:p-6" id="receipt-print">
          <div className="text-center border-b border-slate-200 pb-5 mb-5">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-brand-600 text-white font-bold text-lg mb-2">M</div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">MAACT Scan</h1>
            <p className="text-xs text-slate-400 mt-1">Phone: +91-XXXXXXXXXX • Email: info@maactscan.local</p>
          </div>

          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400 font-medium">Bill To</p>
              <p className="text-lg font-semibold text-slate-900 mt-1">{bill.patient_name}</p>
              <p className="text-sm text-slate-600">Age: {bill.age ?? '-'} {bill.gender ? `• ${bill.gender}` : ''}</p>
              {bill.patient_mobile ? (
                <p className="text-sm text-slate-600">Mobile: <span className="font-medium text-slate-800">{bill.patient_mobile}</span></p>
              ) : null}
              <p className="text-sm text-slate-600">Referred By: <span className="font-medium text-slate-800">{bill.doctor_name || '—'}</span></p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wider text-slate-400 font-medium">Invoice</p>
              <p className="text-lg font-semibold text-slate-900 mt-1">#{String(bill.id).padStart(5, '0')}</p>
              <p className="text-sm text-slate-600">{formatDateTime(bill.created_at)}</p>
              <p className="mt-2">
                <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                  bill.payment_status === 'Paid' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' :
                  bill.payment_status === 'Partial' ? 'bg-amber-50 text-amber-700 ring-amber-200' :
                  bill.payment_status === 'Cancelled' ? 'bg-slate-100 text-slate-600 ring-slate-300' :
                  'bg-rose-50 text-rose-700 ring-rose-200'
                }`}>{bill.payment_status}</span>
              </p>
            </div>
          </div>

          <table className="w-full text-sm mb-5">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-500">
                <th className="py-2.5 font-medium w-12">#</th>
                <th className="py-2.5 font-medium">Scan / Test</th>
                <th className="py-2.5 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(bill.items || []).map((item, idx) => (
                <tr key={item.id || idx}>
                  <td className="py-2.5 text-slate-500">{idx + 1}</td>
                  <td className="py-2.5 text-slate-800">{item.scan_name}</td>
                  <td className="py-2.5 text-right text-slate-800">{formatCurrency(item.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="ml-auto w-full max-w-xs space-y-2 text-sm border-t border-slate-200 pt-4">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-medium text-slate-800">{formatCurrency(bill.total_amount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span className="font-medium text-slate-800">- {formatCurrency(bill.discount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Paid Amount</span>
              <span className="font-medium text-emerald-700">{formatCurrency(bill.paid_amount)}</span>
            </div>
            <div className="flex justify-between text-base font-semibold text-slate-900 border-t border-slate-200 pt-2">
              <span>Due Amount</span>
              <span className={Number(bill.due_amount) > 0 ? 'text-rose-600' : 'text-emerald-600'}>{formatCurrency(bill.due_amount)}</span>
            </div>
          </div>

          {bill.notes ? (
            <div className="mt-5 p-3 bg-slate-50 rounded-lg text-sm text-slate-600">
              <span className="font-medium text-slate-700">Notes: </span>{bill.notes}
            </div>
          ) : null}

          <div className="mt-10 pt-5 border-t border-dashed border-slate-300 flex items-end justify-between text-xs text-slate-500">
            <div>
              <p>Thank you for choosing MAACT Scan.</p>
              <p className="mt-1">This is a computer-generated receipt.</p>
            </div>
            <div className="text-right">
              <div className="h-10"></div>
              <div className="border-t border-slate-300 pt-1 px-4">Authorized Signature</div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
