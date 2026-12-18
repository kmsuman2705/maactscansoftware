export const CENTER = {
  name: 'MAA C.T. SCAN & DIAGNOSTIC CENTRE',
  short: 'MAA CT Scan',
  address: 'Nahar Chowk, Bypass Road, Godda, Jharkhand - 814133',
  phones: '9631460860, 7488696265',
  email: 'maactdiagnosticcentre@gmail.com',
  director: 'Govinda Kumar',
  logo: '/maa-logo.png',
};

export const BRAND_NAME = CENTER.name;
export const BRAND_SHORT = CENTER.short;

export function formatCurrency(amount) {
  const n = Number(amount || 0);
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatBillNo(billOrId) {
  if (billOrId && typeof billOrId === 'object') {
    if (billOrId.bill_no) return billOrId.bill_no;
    if (billOrId.id != null) return `MCS-${String(billOrId.id).padStart(5, '0')}`;
    return '—';
  }
  if (billOrId == null || billOrId === '') return '—';
  return `MCS-${String(billOrId).padStart(5, '0')}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

export function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromLocalInputValue(val) {
  if (!val) return '';
  return val.replace('T', ' ') + ':00';
}

export function normalizeMobile(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function isValidMobile(value) {
  return /^[6-9]\d{9}$/.test(normalizeMobile(value));
}

export function escapeCsv(value) {
  const s = String(value ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function printWithTitle(title) {
  const previous = document.title;
  document.title = title || BRAND_NAME;
  const restore = () => {
    document.title = previous;
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  setTimeout(restore, 2000);
  window.print();
}

export function statusBadge(status) {
  switch (status) {
    case 'Paid': return 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900';
    case 'Partial': return 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-900';
    case 'Pending': return 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-900';
    case 'Cancelled': return 'bg-slate-100 text-slate-600 ring-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600';
    default: return 'bg-gray-50 text-gray-700 ring-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600';
  }
}

export function billShareText(bill) {
  const billNo = formatBillNo(bill);
  const scans = (bill.items || []).map((it) => it.scan_name).join(', ') || bill.scan_names || '';
  const net = Math.max(0, (Number(bill.total_amount) || 0) - (Number(bill.discount) || 0));
  const lines = [
    CENTER.name,
    CENTER.address,
    `Mobile: ${CENTER.phones}`,
    `Email: ${CENTER.email}`,
    '',
    `Bill No: ${billNo}`,
    `Date: ${formatDateTime(bill.created_at)}`,
    `Patient: ${bill.patient_name}`,
    `Mobile: ${bill.patient_mobile || '-'}`,
    `Age/Gender: ${bill.age ?? '-'} ${bill.gender || ''}`.trim(),
    `Referred By: ${bill.doctor_name || 'Self'}`,
    `Scans: ${scans}`,
    `Total: ${formatCurrency(bill.total_amount)}`,
    `Discount: ${formatCurrency(bill.discount)}`,
    `Final Amount: ${formatCurrency(net)}`,
    `Paid: ${formatCurrency(bill.paid_amount)}`,
    `Due: ${formatCurrency(bill.due_amount)}`,
    `Status: ${bill.payment_status}`,
  ];
  return lines.join('\n');
}
