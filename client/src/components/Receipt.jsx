import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, Phone, Share2, Smartphone, Upload, X } from 'lucide-react';
import { api } from '../api';
import {
  CENTER,
  BRAND_NAME,
  billShareText,
  formatBillNo,
  formatCurrency,
  formatDateTime,
  normalizeMobile,
  printWithTitle,
} from '../utils/format';

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read signature image'));
    reader.readAsDataURL(file);
  });
}

function BillCopy({ bill, copyLabel, signatureUrl, onUpload, onRemove, uploading }) {
  const billNo = formatBillNo(bill);
  const net = Math.max(0, (Number(bill.total_amount) || 0) - (Number(bill.discount) || 0));

  return (
    <div className="bill-copy bg-white text-slate-900">
      <div className="flex items-center justify-between gap-3 border-b-2 border-slate-800 pb-3 mb-3">
        <img
          src={CENTER.logo}
          alt={CENTER.short}
          className="h-16 w-16 object-contain bill-logo bg-black rounded-lg"
        />
        <div className="flex-1 text-center">
          <h1 className="text-xl font-bold tracking-tight leading-tight">{CENTER.name}</h1>
          <p className="text-xs mt-1">{CENTER.address}</p>
          <p className="text-xs mt-0.5">Mobile: {CENTER.phones}</p>
          <p className="text-xs mt-0.5">Email: {CENTER.email}</p>
        </div>
        <div className="text-right text-xs font-semibold uppercase tracking-wider w-24">
          {copyLabel}
        </div>
      </div>

      <div className="flex items-start justify-between gap-4 mb-3 text-sm">
        <div>
          <p><span className="font-medium">Patient:</span> {bill.patient_name}</p>
          <p><span className="font-medium">Age / Gender:</span> {bill.age ?? '-'} {bill.gender ? `• ${bill.gender}` : ''}</p>
          <p><span className="font-medium">Mobile:</span> {bill.patient_mobile || '—'}</p>
          <p><span className="font-medium">Referred By:</span> {bill.doctor_name || 'Self'}</p>
        </div>
        <div className="text-right">
          <p><span className="font-medium">Bill No:</span> {billNo}</p>
          <p><span className="font-medium">Date:</span> {formatDateTime(bill.created_at)}</p>
          <p className="mt-1">
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
              bill.payment_status === 'Paid' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' :
              bill.payment_status === 'Partial' ? 'bg-amber-50 text-amber-700 ring-amber-200' :
              bill.payment_status === 'Cancelled' ? 'bg-slate-100 text-slate-600 ring-slate-300' :
              'bg-rose-50 text-rose-700 ring-rose-200'
            }`}>{bill.payment_status}</span>
          </p>
        </div>
      </div>

      <table className="w-full text-sm mb-3">
        <thead>
          <tr className="border-y border-slate-800 text-left">
            <th className="py-1.5 font-semibold w-10">#</th>
            <th className="py-1.5 font-semibold">Investigation</th>
            <th className="py-1.5 font-semibold text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {(bill.items || []).map((item, idx) => (
            <tr key={item.id || idx} className="border-b border-slate-200">
              <td className="py-1.5">{idx + 1}</td>
              <td className="py-1.5">{item.scan_name}</td>
              <td className="py-1.5 text-right">{formatCurrency(item.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><span>Total</span><span>{formatCurrency(bill.total_amount)}</span></div>
        <div className="flex justify-between"><span>Discount</span><span>- {formatCurrency(bill.discount)}</span></div>
        <div className="flex justify-between font-semibold border-t border-slate-300 pt-1"><span>Final Amount</span><span>{formatCurrency(net)}</span></div>
        <div className="flex justify-between"><span>Paid</span><span>{formatCurrency(bill.paid_amount)}</span></div>
        <div className="flex justify-between font-bold border-t border-slate-800 pt-1">
          <span>Due</span>
          <span>{formatCurrency(bill.due_amount)}</span>
        </div>
      </div>

      {bill.notes ? (
        <p className="mt-2 text-xs"><span className="font-medium">Notes:</span> {bill.notes}</p>
      ) : null}

      <div className="mt-4 pt-3 border-t border-dashed border-slate-400 flex items-end justify-between gap-4 text-xs">
        <div>
          <p className="font-medium">धन्यवाद। आपके शीघ्र स्वस्थ होने की कामना करते हैं।</p>
          <p className="mt-0.5">रिपोर्ट लेते समय कृपया यह बिल साथ लाएं।</p>
          <p className="mt-1">{CENTER.address}</p>
          <p>मोबाइल: {CENTER.phones}</p>
          <p>ईमेल: {CENTER.email}</p>
        </div>
        <div className="text-right min-w-[150px]">
          <p>निदेशक: {CENTER.director}</p>
          <div className="mt-1 h-14 flex items-end justify-end">
            {signatureUrl ? (
              <img src={signatureUrl} alt="Signature" className="max-h-14 max-w-[150px] object-contain" />
            ) : (
              <div className="h-14 w-36" />
            )}
          </div>
          <div className="no-print mt-1 flex items-center justify-end gap-1">
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
              <Upload size={12} />
              {uploading ? 'Uploading...' : signatureUrl ? 'Change' : 'Upload signature'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onUpload(file);
                }}
              />
            </label>
            {signatureUrl ? (
              <button type="button" onClick={onRemove} className="inline-flex items-center rounded-md border border-slate-300 p-1 text-slate-600 hover:bg-slate-50" title="Remove signature">
                <X size={12} />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Receipt({ bill, onClose }) {
  const [signatureUrl, setSignatureUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [signError, setSignError] = useState('');

  useEffect(() => {
    if (!bill) return;
    document.body.classList.add('receipt-open');
    api.getSettings()
      .then((data) => setSignatureUrl(data.signature_url || ''))
      .catch(() => setSignatureUrl(''));
    return () => document.body.classList.remove('receipt-open');
  }, [bill]);

  const handleUpload = async (file) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setSignError('Upload a PNG, JPG, or WEBP signature image.');
      return;
    }
    setUploading(true);
    setSignError('');
    try {
      const dataUrl = await fileToDataUrl(file);
      const data = await api.uploadSignature(dataUrl);
      setSignatureUrl(data.signature_url || '');
    } catch (e) {
      setSignError(e.message);
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    setUploading(true);
    setSignError('');
    try {
      await api.deleteSignature();
      setSignatureUrl('');
    } catch (e) {
      setSignError(e.message);
    } finally {
      setUploading(false);
    }
  };

  if (!bill) return null;

  const billNo = formatBillNo(bill);
  const shareText = billShareText(bill);
  const mobile = normalizeMobile(bill.patient_mobile);
  const waLink = mobile ? `https://wa.me/91${mobile}?text=${encodeURIComponent(shareText)}` : '';
  const smsLink = mobile ? `sms:${mobile}?body=${encodeURIComponent(shareText)}` : '';
  const telLink = mobile ? `tel:${mobile}` : '';

  const handlePrint = () => {
    printWithTitle(`${BRAND_NAME} - ${billNo}`);
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: `${BRAND_NAME} - ${billNo}`, text: shareText });
        return;
      }
    } catch {
      /* user cancelled or share failed */
    }
    if (waLink) window.open(waLink, '_blank');
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:static print:p-0 print:block">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] no-print" onClick={onClose} />
      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto print:shadow-none print:border-none print:max-h-none print:rounded-none print:max-w-none">
        <div className="no-print flex flex-col gap-2 px-4 py-3 border-b border-slate-100 sticky top-0 bg-white/95 backdrop-blur z-10">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-800">Bill Preview</h3>
            <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100">Close</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={handlePrint} className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">
              Print Bill
            </button>
            <button onClick={handleShare} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <Share2 size={15} /> Share
            </button>
            {waLink && (
              <a href={waLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700">
                <MessageCircle size={15} /> WhatsApp
              </a>
            )}
            {smsLink && (
              <a href={smsLink} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <Smartphone size={15} /> SMS
              </a>
            )}
            {telLink && (
              <a href={telLink} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <Phone size={15} /> Call
              </a>
            )}
          </div>
          {signError ? <p className="text-xs text-rose-600">{signError}</p> : (
            <p className="text-xs text-slate-500">Signature upload optional. If not uploaded, bill will be signed by hand.</p>
          )}
        </div>

        <div className="p-5 print-area print:p-0" id="receipt-print">
          <BillCopy bill={bill} copyLabel="Patient Copy" signatureUrl={signatureUrl} onUpload={handleUpload} onRemove={handleRemove} uploading={uploading} />
          <div className="flex items-center gap-2 my-3 text-[10px] text-slate-500">
            <span className="flex-1 border-t border-dashed border-slate-400" />
            कट / Cut here
            <span className="flex-1 border-t border-dashed border-slate-400" />
          </div>
          <BillCopy bill={bill} copyLabel="Office Copy" signatureUrl={signatureUrl} onUpload={handleUpload} onRemove={handleRemove} uploading={uploading} />
        </div>
      </div>
    </div>,
    document.body
  );
}
