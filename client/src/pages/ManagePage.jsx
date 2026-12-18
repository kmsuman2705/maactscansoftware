import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, X, Stethoscope, FlaskConical, Upload } from 'lucide-react';
import { api } from '../api';
import { formatCurrency } from '../utils/format';
import Modal from '../components/Modal';

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read signature image'));
    reader.readAsDataURL(file);
  });
}

const emptyDoctor = { id: null, name: '', phone: '', commission_percent: '' };
const emptyScan = { id: null, name: '', price: '' };

export default function ManagePage() {
  const [doctors, setDoctors] = useState([]);
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [doctorForm, setDoctorForm] = useState(null);
  const [scanForm, setScanForm] = useState(null);
  const [signatureUrl, setSignatureUrl] = useState('');
  const [signSaving, setSignSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [d, s, settings] = await Promise.all([api.getDoctors(), api.getScans(), api.getSettings()]);
      setDoctors(d);
      setScans(s);
      setSignatureUrl(settings.signature_url || '');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const uploadSignature = async (file) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError('Upload a PNG, JPG, or WEBP signature image.');
      return;
    }
    setSignSaving(true);
    setError('');
    try {
      const dataUrl = await fileToDataUrl(file);
      const data = await api.uploadSignature(dataUrl);
      setSignatureUrl(data.signature_url || '');
    } catch (e) {
      setError(e.message);
    } finally {
      setSignSaving(false);
    }
  };

  const removeSignature = async () => {
    setSignSaving(true);
    setError('');
    try {
      await api.deleteSignature();
      setSignatureUrl('');
    } catch (e) {
      setError(e.message);
    } finally {
      setSignSaving(false);
    }
  };

  useEffect(() => { load(); }, []);

  const saveDoctor = async () => {
    if (!doctorForm || !doctorForm.name.trim()) { setError('Doctor name is required.'); return; }
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: doctorForm.name.trim(),
        phone: doctorForm.phone.trim(),
        commission_percent: Number(doctorForm.commission_percent) || 0,
      };
      if (doctorForm.id) await api.updateDoctor(doctorForm.id, payload);
      else await api.createDoctor(payload);
      setDoctorForm(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteDoctor = async (doc) => {
    if (!confirm(`Delete doctor "${doc.name}"? Bills linked to this doctor will keep their record but lose the doctor reference.`)) return;
    setError('');
    try {
      await api.deleteDoctor(doc.id);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  const saveScan = async () => {
    if (!scanForm || !scanForm.name.trim()) { setError('Scan name is required.'); return; }
    setSaving(true);
    setError('');
    try {
      const payload = { name: scanForm.name.trim(), price: Number(scanForm.price) || 0 };
      if (scanForm.id) await api.updateScan(scanForm.id, payload);
      else await api.createScan(payload);
      setScanForm(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteScan = async (scan) => {
    if (!confirm(`Delete scan "${scan.name}"? Existing bills keep their recorded scan name and price.`)) return;
    setError('');
    try {
      await api.deleteScan(scan.id);
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Manage Doctors &amp; Scans</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Add, edit, or remove doctors and scan tests used across billing.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-start justify-between gap-3">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-rose-400 hover:text-rose-700 dark:hover:text-rose-300"><X size={16} /></button>
        </div>
      )}

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Bill Signature</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Upload signature to print on every bill. If not uploaded, the bill can be signed by hand.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-16 w-36 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-950 flex items-center justify-center overflow-hidden">
              {signatureUrl ? (
                <img src={signatureUrl} alt="Uploaded signature" className="max-h-14 max-w-[140px] object-contain" />
              ) : (
                <span className="text-xs text-slate-400">Manual sign</span>
              )}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">
              <Upload size={15} /> {signSaving ? 'Uploading...' : signatureUrl ? 'Change' : 'Upload'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={signSaving}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  uploadSignature(file);
                }}
              />
            </label>
            {signatureUrl ? (
              <button type="button" onClick={removeSignature} disabled={signSaving} className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                Remove
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Doctors */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300 flex items-center justify-center"><Stethoscope size={16} /></div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Doctors</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{doctors.length} doctor{doctors.length === 1 ? '' : 's'}</p>
              </div>
            </div>
            <button onClick={() => setDoctorForm({ ...emptyDoctor })} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">
              <Plus size={15} /> Add Doctor
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70/80 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Name</th>
                  <th className="px-4 py-3 text-left font-medium">Phone</th>
                  <th className="px-4 py-3 text-right font-medium">Commission</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">Loading...</td></tr>
                ) : doctors.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">No doctors yet.</td></tr>
                ) : doctors.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">{d.name}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{d.phone || <span className="text-slate-400 dark:text-slate-500">—</span>}</td>
                    <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">{Number(d.commission_percent || 0).toFixed(2)}%</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => setDoctorForm({ id: d.id, name: d.name, phone: d.phone || '', commission_percent: d.commission_percent ?? '' })} title="Edit doctor" className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-950"><Pencil size={16} /></button>
                        <button onClick={() => deleteDoctor(d)} title="Delete doctor" className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Scans */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300 flex items-center justify-center"><FlaskConical size={16} /></div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Scans / Tests</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{scans.length} item{scans.length === 1 ? '' : 's'}</p>
              </div>
            </div>
            <button onClick={() => setScanForm({ ...emptyScan })} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">
              <Plus size={15} /> Add Scan
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70/80 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Name</th>
                  <th className="px-4 py-3 text-right font-medium">Price</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">Loading...</td></tr>
                ) : scans.length === 0 ? (
                  <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">No scans yet.</td></tr>
                ) : scans.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">{s.name}</td>
                    <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">{formatCurrency(s.price)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => setScanForm({ id: s.id, name: s.name, price: s.price ?? '' })} title="Edit scan" className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-950"><Pencil size={16} /></button>
                        <button onClick={() => deleteScan(s)} title="Delete scan" className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <Modal open={!!doctorForm} onClose={() => setDoctorForm(null)} title={doctorForm?.id ? 'Edit Doctor' : 'Add Doctor'}>
        {doctorForm && (
          <div className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Name <span className="text-rose-500">*</span></span>
              <input value={doctorForm.name} onChange={(e) => setDoctorForm({ ...doctorForm, name: e.target.value })} placeholder="Doctor name" className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100" />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Phone</span>
                <input value={doctorForm.phone} onChange={(e) => setDoctorForm({ ...doctorForm, phone: e.target.value })} placeholder="Optional" className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100" />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Commission %</span>
                <input type="number" min="0" max="100" step="0.01" value={doctorForm.commission_percent} onChange={(e) => setDoctorForm({ ...doctorForm, commission_percent: e.target.value })} placeholder="0" className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setDoctorForm(null)} className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
              <button onClick={saveDoctor} disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-60">{saving ? 'Saving...' : 'Save Doctor'}</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!scanForm} onClose={() => setScanForm(null)} title={scanForm?.id ? 'Edit Scan' : 'Add Scan'}>
        {scanForm && (
          <div className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Scan Name <span className="text-rose-500">*</span></span>
              <input value={scanForm.name} onChange={(e) => setScanForm({ ...scanForm, name: e.target.value })} placeholder="e.g. MRI Brain" className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100" />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Price (₹)</span>
              <input type="number" min="0" step="0.01" value={scanForm.price} onChange={(e) => setScanForm({ ...scanForm, price: e.target.value })} placeholder="0" className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:bg-slate-950 dark:text-slate-100" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setScanForm(null)} className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
              <button onClick={saveScan} disabled={saving} className="px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-60">{saving ? 'Saving...' : 'Save Scan'}</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
