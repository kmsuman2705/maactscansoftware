const BASE = '/api';

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getDoctors: () => request('/doctors'),
  createDoctor: (payload) => request('/doctors', { method: 'POST', body: JSON.stringify(payload) }),
  updateDoctor: (id, payload) => request(`/doctors/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteDoctor: (id) => request(`/doctors/${id}`, { method: 'DELETE' }),
  payDoctorCommission: (id, payload) => request(`/doctors/${id}/commission-pay`, { method: 'POST', body: JSON.stringify(payload) }),

  getScans: () => request('/scans'),
  createScan: (payload) => request('/scans', { method: 'POST', body: JSON.stringify(payload) }),
  updateScan: (id, payload) => request(`/scans/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteScan: (id) => request(`/scans/${id}`, { method: 'DELETE' }),

  getBills: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== null) qs.set(k, v); });
    const q = qs.toString();
    return request(`/bills${q ? `?${q}` : ''}`);
  },
  getBill: (id) => request(`/bills/${id}`),
  createBill: (payload) => request('/bills', { method: 'POST', body: JSON.stringify(payload) }),
  updateBill: (id, payload) => request(`/bills/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateBillPayment: (id, paid_amount) => request(`/bills/${id}/payment`, { method: 'PATCH', body: JSON.stringify({ paid_amount }) }),
  cancelBill: (id) => request(`/bills/${id}/cancel`, { method: 'POST' }),

  getExpenses: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== null) qs.set(k, v); });
    const q = qs.toString();
    return request(`/expenses${q ? `?${q}` : ''}`);
  },
  createExpense: (payload) => request('/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  updateExpense: (id, payload) => request(`/expenses/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteExpense: (id) => request(`/expenses/${id}`, { method: 'DELETE' }),

  getDoctorReport: (params) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== null) qs.set(k, v); });
    return request(`/reports/doctor?${qs.toString()}`);
  },
  getSummary: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v) qs.set(k, v); });
    const q = qs.toString();
    return request(`/reports/summary${q ? `?${q}` : ''}`);
  },
  getSettings: () => request('/settings'),
  uploadSignature: (dataUrl) => request('/settings/signature', { method: 'POST', body: JSON.stringify({ dataUrl }) }),
  deleteSignature: () => request('/settings/signature', { method: 'DELETE' }),

  getExpenseReport: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== null) qs.set(k, v); });
    const q = qs.toString();
    return request(`/reports/expenses${q ? `?${q}` : ''}`);
  },
};
