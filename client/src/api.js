const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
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
  deleteBill: (id) => request(`/bills/${id}`, { method: 'DELETE' }),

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
};
