const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '3mb' }));

const dataDir = path.dirname(process.env.DB_PATH || path.join(__dirname, 'data.db'));
const uploadDir = path.join(dataDir, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const SIGNATURE_EXTS = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' };

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : '';
}

function setSetting(key, value) {
  db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

function signatureFilePath() {
  const name = getSetting('signature_file');
  if (!name) return '';
  const filePath = path.join(uploadDir, path.basename(name));
  return fs.existsSync(filePath) ? filePath : '';
}

function signaturePublicUrl() {
  const filePath = signatureFilePath();
  if (!filePath) return '';
  const stamp = fs.statSync(filePath).mtimeMs;
  return `/api/uploads/${path.basename(filePath)}?v=${Math.round(stamp)}`;
}

// --- Doctors ---
app.get('/api/doctors', (req, res) => {
  const rows = db.prepare(`
    SELECT d.*, COUNT(b.id) as patient_count
    FROM doctors d
    LEFT JOIN bills b ON b.doctor_id = d.id AND b.is_cancelled = 0
    GROUP BY d.id
    ORDER BY d.name COLLATE NOCASE
  `).all();
  res.json(rows);
});

function clampPercent(value) {
  const n = Number(value);
  if (Number.isNaN(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

app.post('/api/doctors', (req, res) => {
  const { name, phone, commission_percent } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Doctor name is required' });
  const commission = clampPercent(commission_percent);
  try {
    const info = db.prepare('INSERT INTO doctors (name, phone, commission_percent) VALUES (?, ?, ?)').run(name.trim(), phone || '', commission);
    res.json({ id: info.lastInsertRowid, name: name.trim(), phone: phone || '', commission_percent: commission });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Doctor already exists' });
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/doctors/:id', (req, res) => {
  const { name, phone, commission_percent } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Doctor name is required' });
  const commission = clampPercent(commission_percent);
  const existing = db.prepare('SELECT id FROM doctors WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Doctor not found' });
  try {
    db.prepare('UPDATE doctors SET name = ?, phone = ?, commission_percent = ? WHERE id = ?').run(name.trim(), phone || '', commission, req.params.id);
    res.json({ ok: true, commission_percent: commission });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Doctor already exists' });
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/doctors/:id', (req, res) => {
  db.prepare('DELETE FROM doctors WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Scans ---
app.get('/api/scans', (req, res) => {
  const rows = db.prepare('SELECT * FROM scans ORDER BY name COLLATE NOCASE').all();
  res.json(rows);
});

app.post('/api/scans', (req, res) => {
  const { name, price } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Scan name is required' });
  try {
    const info = db.prepare('INSERT INTO scans (name, price) VALUES (?, ?)').run(name.trim(), Number(price) || 0);
    res.json({ id: info.lastInsertRowid, name: name.trim(), price: Number(price) || 0 });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Scan already exists' });
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/scans/:id', (req, res) => {
  const { name, price } = req.body;
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Scan name is required' });
  try {
    db.prepare('UPDATE scans SET name = ?, price = ? WHERE id = ?').run(String(name).trim(), Number(price) || 0, req.params.id);
    res.json({ ok: true });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Scan already exists' });
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/scans/:id', (req, res) => {
  db.prepare('DELETE FROM scans WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Bills ---
function computeStatus(total, discount, paid) {
  const due = Math.max(0, total - discount - paid);
  if (due <= 0) return 'Paid';
  if (paid > 0) return 'Partial';
  return 'Pending';
}

function getSelfDoctorId() {
  const self = db.prepare("SELECT id FROM doctors WHERE lower(name) = 'self'").get();
  if (self) return self.id;
  const info = db.prepare("INSERT INTO doctors (name, phone, commission_percent) VALUES ('Self', '', 0)").run();
  return info.lastInsertRowid;
}

function resolveDoctorId(doctorId) {
  if (doctorId) {
    const found = db.prepare('SELECT id FROM doctors WHERE id = ?').get(doctorId);
    if (found) return found.id;
  }
  return getSelfDoctorId();
}

function normalizeMobile(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function requireMobile(value) {
  const mobile = normalizeMobile(value);
  if (!/^[6-9]\d{9}$/.test(mobile)) return null;
  return mobile;
}

function netAmount(total, discount) {
  return Math.max(0, (Number(total) || 0) - (Number(discount) || 0));
}

app.get('/api/bills', (req, res) => {
  const { q, doctor_id, from, to, status } = req.query;
  const conditions = [];
  const params = [];
  if (q) {
    conditions.push('(b.patient_name LIKE ? OR b.patient_mobile LIKE ? OR b.bill_no LIKE ? OR d.name LIKE ? OR CAST(b.id AS TEXT) LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (doctor_id) {
    conditions.push('b.doctor_id = ?');
    params.push(doctor_id);
  }
  if (from) {
    conditions.push('date(b.created_at) >= date(?)');
    params.push(from);
  }
  if (to) {
    conditions.push('date(b.created_at) <= date(?)');
    params.push(to);
  }
  if (status) {
    if (status === 'Cancelled') {
      conditions.push('b.is_cancelled = 1');
    } else {
      conditions.push('b.payment_status = ? AND b.is_cancelled = 0');
      params.push(status);
    }
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT b.*, d.name as doctor_name,
      (SELECT group_concat(scan_name, ', ') FROM bill_items WHERE bill_id = b.id) as scan_names
    FROM bills b
    LEFT JOIN doctors d ON d.id = b.doctor_id
    ${where}
    ORDER BY b.created_at DESC, b.id DESC
  `).all(...params);
  res.json(rows);
});

app.get('/api/bills/:id', (req, res) => {
  const bill = db.prepare(`
    SELECT b.*, d.name as doctor_name
    FROM bills b LEFT JOIN doctors d ON d.id = b.doctor_id
    WHERE b.id = ?
  `).get(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  const items = db.prepare('SELECT * FROM bill_items WHERE bill_id = ?').all(req.params.id);
  res.json({ ...bill, items });
});

app.post('/api/bills', (req, res) => {
  const { patient_name, patient_mobile, age, gender, doctor_id, items, discount, paid_amount, notes, created_at } = req.body;
  if (!patient_name || !patient_name.trim()) return res.status(400).json({ error: 'Patient name is required' });
  const mobile = requireMobile(patient_mobile);
  if (!mobile) return res.status(400).json({ error: 'Valid 10-digit patient mobile number is required' });
  if (!items || !Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'At least one scan is required' });
  if (items.some((it) => !it || !it.scan_name || !String(it.scan_name).trim())) {
    return res.status(400).json({ error: 'Each scan must have a name' });
  }

  const resolvedDoctorId = resolveDoctorId(doctor_id);
  const total = items.reduce((s, it) => s + (Number(it.price) || 0), 0);
  const disc = Math.max(0, Number(discount) || 0);
  if (disc > total) return res.status(400).json({ error: 'Discount cannot exceed total amount' });
  const paid = Math.max(0, Number(paid_amount) || 0);
  const due = Math.max(0, total - disc - paid);
  const status = computeStatus(total, disc, paid);
  const when = created_at || new Date().toISOString().slice(0, 19).replace('T', ' ');

  const tx = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO bills (patient_name, patient_mobile, age, gender, doctor_id, total_amount, discount, paid_amount, due_amount, payment_status, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      patient_name.trim(),
      mobile,
      age ? Number(age) : null,
      gender || '',
      resolvedDoctorId,
      total, disc, paid, due, status, notes || '', when
    );
    const billId = info.lastInsertRowid;
    const billNo = `MCS-${String(billId).padStart(5, '0')}`;
    db.prepare('UPDATE bills SET bill_no = ? WHERE id = ?').run(billNo, billId);
    const insertItem = db.prepare('INSERT INTO bill_items (bill_id, scan_id, scan_name, price) VALUES (?, ?, ?, ?)');
    for (const it of items) {
      insertItem.run(billId, it.scan_id || null, it.scan_name, Number(it.price) || 0);
    }
    return billId;
  });

  try {
    const billId = tx();
    const bill = db.prepare('SELECT b.*, d.name as doctor_name FROM bills b LEFT JOIN doctors d ON d.id = b.doctor_id WHERE b.id = ?').get(billId);
    const billItems = db.prepare('SELECT * FROM bill_items WHERE bill_id = ?').all(billId);
    res.status(201).json({ ...bill, items: billItems });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/bills/:id', (req, res) => {
  const { patient_name, patient_mobile, age, gender, doctor_id, items, discount, paid_amount, notes, created_at } = req.body;
  const existing = db.prepare('SELECT * FROM bills WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Bill not found' });
  if (existing.is_cancelled) return res.status(400).json({ error: 'Cancelled bills cannot be edited' });
  if (!patient_name || !patient_name.trim()) return res.status(400).json({ error: 'Patient name is required' });
  const mobile = requireMobile(patient_mobile);
  if (!mobile) return res.status(400).json({ error: 'Valid 10-digit patient mobile number is required' });
  if (!items || !Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'At least one scan is required' });
  if (items.some((it) => !it || !it.scan_name || !String(it.scan_name).trim())) {
    return res.status(400).json({ error: 'Each scan must have a name' });
  }

  const resolvedDoctorId = resolveDoctorId(doctor_id);
  const total = items.reduce((s, it) => s + (Number(it.price) || 0), 0);
  const disc = Math.max(0, Number(discount) || 0);
  if (disc > total) return res.status(400).json({ error: 'Discount cannot exceed total amount' });
  const paid = Math.max(0, Number(paid_amount) || 0);
  const due = Math.max(0, total - disc - paid);
  const status = computeStatus(total, disc, paid);
  const when = created_at || existing.created_at;

  const tx = db.transaction(() => {
    db.prepare(`
      UPDATE bills SET patient_name=?, patient_mobile=?, age=?, gender=?, doctor_id=?, total_amount=?, discount=?, paid_amount=?, due_amount=?, payment_status=?, notes=?, created_at=?
      WHERE id=?
    `).run(
      patient_name.trim(), mobile, age ? Number(age) : null, gender || '', resolvedDoctorId,
      total, disc, paid, due, status, notes || '', when, req.params.id
    );
    db.prepare('DELETE FROM bill_items WHERE bill_id = ?').run(req.params.id);
    const insertItem = db.prepare('INSERT INTO bill_items (bill_id, scan_id, scan_name, price) VALUES (?, ?, ?, ?)');
    for (const it of items) {
      insertItem.run(req.params.id, it.scan_id || null, it.scan_name, Number(it.price) || 0);
    }
  });

  try {
    tx();
    const bill = db.prepare('SELECT b.*, d.name as doctor_name FROM bills b LEFT JOIN doctors d ON d.id = b.doctor_id WHERE b.id = ?').get(req.params.id);
    const billItems = db.prepare('SELECT * FROM bill_items WHERE bill_id = ?').all(req.params.id);
    res.json({ ...bill, items: billItems });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.patch('/api/bills/:id/payment', (req, res) => {
  const { paid_amount } = req.body;
  const bill = db.prepare('SELECT * FROM bills WHERE id = ?').get(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  if (bill.is_cancelled) return res.status(400).json({ error: 'Cancelled bills cannot be updated' });
  const paid = Math.max(0, Number(paid_amount) || 0);
  const due = Math.max(0, bill.total_amount - bill.discount - paid);
  const status = computeStatus(bill.total_amount, bill.discount, paid);
  db.prepare('UPDATE bills SET paid_amount = ?, due_amount = ?, payment_status = ? WHERE id = ?')
    .run(paid, due, status, req.params.id);
  const updated = db.prepare('SELECT b.*, d.name as doctor_name FROM bills b LEFT JOIN doctors d ON d.id = b.doctor_id WHERE b.id = ?').get(req.params.id);
  res.json(updated);
});

// Soft-cancel: keep bill history, zero out contribution to totals
app.post('/api/bills/:id/cancel', (req, res) => {
  const bill = db.prepare('SELECT * FROM bills WHERE id = ?').get(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  if (bill.is_cancelled) return res.status(400).json({ error: 'Bill is already cancelled' });
  db.prepare(`
    UPDATE bills
    SET is_cancelled = 1, payment_status = 'Cancelled', paid_amount = 0, due_amount = 0
    WHERE id = ?
  `).run(req.params.id);
  const updated = db.prepare('SELECT b.*, d.name as doctor_name FROM bills b LEFT JOIN doctors d ON d.id = b.doctor_id WHERE b.id = ?').get(req.params.id);
  res.json(updated);
});

// --- Reports ---
app.get('/api/reports/doctor', (req, res) => {
  const { doctor_id } = req.query;
  const from = req.query.from ?? req.query.startDate;
  const to = req.query.to ?? req.query.endDate;
  if (!doctor_id) return res.status(400).json({ error: 'doctor_id is required' });
  const conditions = ['b.doctor_id = ?', 'b.is_cancelled = 0'];
  const params = [doctor_id];
  if (from) { conditions.push('date(b.created_at) >= date(?)'); params.push(from); }
  if (to) { conditions.push('date(b.created_at) <= date(?)'); params.push(to); }
  const where = `WHERE ${conditions.join(' AND ')}`;

  const summary = db.prepare(`
    SELECT
      COUNT(DISTINCT patient_name) as total_patients,
      COUNT(*) as total_bills,
      COALESCE(SUM(total_amount), 0) as total_amount,
      COALESCE(SUM(discount), 0) as total_discount,
      COALESCE(SUM(paid_amount), 0) as total_paid,
      COALESCE(SUM(due_amount), 0) as total_due
    FROM bills b
    ${where}
  `).get(...params);

  const bills = db.prepare(`
    SELECT b.*, d.name as doctor_name,
      (SELECT group_concat(scan_name, ', ') FROM bill_items WHERE bill_id = b.id) as scan_names
    FROM bills b
    LEFT JOIN doctors d ON d.id = b.doctor_id
    ${where}
    ORDER BY b.created_at DESC, b.id DESC
  `).all(...params);

  const doctor = db.prepare('SELECT * FROM doctors WHERE id = ?').get(doctor_id);
  if (!doctor) return res.status(404).json({ error: 'Doctor not found' });

  const commission_percent = Number(doctor.commission_percent) || 0;
  const final_amount = netAmount(summary.total_amount, summary.total_discount);
  const commission_amount = final_amount * (commission_percent / 100);

  const paidConditions = ['e.source = ?', 'e.doctor_id = ?'];
  const paidParams = ['commission', doctor_id];
  if (from) { paidConditions.push('date(e.expense_date) >= date(?)'); paidParams.push(from); }
  if (to) { paidConditions.push('date(e.expense_date) <= date(?)'); paidParams.push(to); }
  const commission_paid = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total
    FROM expenses e
    WHERE ${paidConditions.join(' AND ')}
  `).get(...paidParams).total;
  const commission_pending = Math.max(0, commission_amount - (Number(commission_paid) || 0));

  res.json({
    doctor,
    summary: {
      ...summary,
      final_amount,
      commission_percent,
      commission_amount,
      commission_paid: Number(commission_paid) || 0,
      commission_pending,
    },
    bills,
  });
});

app.post('/api/doctors/:id/commission-pay', (req, res) => {
  const doctor = db.prepare('SELECT * FROM doctors WHERE id = ?').get(req.params.id);
  if (!doctor) return res.status(404).json({ error: 'Doctor not found' });
  if (/^self$/i.test(doctor.name)) return res.status(400).json({ error: 'Self referrals do not have commission' });
  const amount = Math.max(0, Number(req.body.amount) || 0);
  if (amount <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });
  const when = req.body.expense_date || new Date().toISOString().slice(0, 10);
  const notes = req.body.notes || `Commission paid to ${doctor.name}`;
  const info = db.prepare(`
    INSERT INTO expenses (title, amount, category, notes, expense_date, doctor_id, source)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(`Doctor Commission - ${doctor.name}`, amount, 'Doctor Commission', notes, when, doctor.id, 'commission');
  const row = db.prepare(`
    SELECT e.*, d.name as doctor_name
    FROM expenses e LEFT JOIN doctors d ON d.id = e.doctor_id
    WHERE e.id = ?
  `).get(info.lastInsertRowid);
  res.status(201).json(row);
});

app.get('/api/reports/expenses', (req, res) => {
  const from = req.query.from ?? req.query.startDate;
  const to = req.query.to ?? req.query.endDate;
  const conditions = [];
  const params = [];
  if (from) { conditions.push('date(e.expense_date) >= date(?)'); params.push(from); }
  if (to) { conditions.push('date(e.expense_date) <= date(?)'); params.push(to); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT e.*, d.name as doctor_name
    FROM expenses e
    LEFT JOIN doctors d ON d.id = e.doctor_id
    ${where}
    ORDER BY e.expense_date DESC, e.id DESC
  `).all(...params);

  const summary = rows.reduce((acc, row) => {
    const amt = Number(row.amount) || 0;
    acc.total += amt;
    if (row.source === 'commission' || row.category === 'Doctor Commission') {
      acc.commission_paid += amt;
      acc.commission_count += 1;
    } else {
      acc.other_expenses += amt;
      acc.other_count += 1;
    }
    return acc;
  }, { total: 0, commission_paid: 0, commission_count: 0, other_expenses: 0, other_count: 0, count: rows.length });

  res.json({ summary, expenses: rows });
});

app.get('/api/reports/summary', (req, res) => {
  const from = req.query.from ?? req.query.startDate;
  const to = req.query.to ?? req.query.endDate;
  const conditions = ['is_cancelled = 0'];
  const params = [];
  if (from) { conditions.push('date(created_at) >= date(?)'); params.push(from); }
  if (to) { conditions.push('date(created_at) <= date(?)'); params.push(to); }
  const where = `WHERE ${conditions.join(' AND ')}`;
  const summary = db.prepare(`
    SELECT
      COUNT(*) as total_bills,
      COUNT(DISTINCT patient_name) as total_patients,
      COALESCE(SUM(total_amount), 0) as total_amount,
      COALESCE(SUM(discount), 0) as total_discount,
      COALESCE(SUM(paid_amount), 0) as total_paid,
      COALESCE(SUM(due_amount), 0) as total_due
    FROM bills ${where}
  `).get(...params);
  res.json(summary);
});

// --- Expenses ---
app.get('/api/expenses', (req, res) => {
  const { from, to, q } = req.query;
  const conditions = [];
  const params = [];
  if (q) {
    conditions.push('(e.title LIKE ? OR e.category LIKE ? OR e.notes LIKE ? OR d.name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (from) { conditions.push('date(e.expense_date) >= date(?)'); params.push(from); }
  if (to) { conditions.push('date(e.expense_date) <= date(?)'); params.push(to); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT e.*, d.name as doctor_name
    FROM expenses e
    LEFT JOIN doctors d ON d.id = e.doctor_id
    ${where}
    ORDER BY e.expense_date DESC, e.id DESC
  `).all(...params);
  res.json(rows);
});

app.post('/api/expenses', (req, res) => {
  const { title, amount, category, notes, expense_date, doctor_id } = req.body;
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'Expense title is required' });
  const amt = Math.max(0, Number(amount) || 0);
  if (amt <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });
  const when = expense_date || new Date().toISOString().slice(0, 10);
  const source = doctor_id ? 'commission' : 'manual';
  const cat = source === 'commission' ? (category || 'Doctor Commission') : (category ? String(category).trim() : '');
  try {
    const info = db.prepare(`
      INSERT INTO expenses (title, amount, category, notes, expense_date, doctor_id, source)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(String(title).trim(), amt, cat, notes || '', when, doctor_id || null, source);
    const row = db.prepare(`
      SELECT e.*, d.name as doctor_name
      FROM expenses e LEFT JOIN doctors d ON d.id = e.doctor_id
      WHERE e.id = ?
    `).get(info.lastInsertRowid);
    res.status(201).json(row);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/expenses/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });
  const { title, amount, category, notes, expense_date, doctor_id } = req.body;
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'Expense title is required' });
  const amt = Math.max(0, Number(amount) || 0);
  if (amt <= 0) return res.status(400).json({ error: 'Amount must be greater than 0' });
  const when = expense_date || existing.expense_date;
  const source = doctor_id ? 'commission' : (existing.source || 'manual');
  const linkedDoctor = doctor_id || (source === 'commission' ? existing.doctor_id : null);
  db.prepare(`
    UPDATE expenses SET title = ?, amount = ?, category = ?, notes = ?, expense_date = ?, doctor_id = ?, source = ?
    WHERE id = ?
  `).run(
    String(title).trim(),
    amt,
    category ? String(category).trim() : '',
    notes || '',
    when,
    linkedDoctor || null,
    linkedDoctor ? 'commission' : 'manual',
    req.params.id
  );
  const row = db.prepare(`
    SELECT e.*, d.name as doctor_name
    FROM expenses e LEFT JOIN doctors d ON d.id = e.doctor_id
    WHERE e.id = ?
  `).get(req.params.id);
  res.json(row);
});

app.delete('/api/expenses/:id', (req, res) => {
  const existing = db.prepare('SELECT id FROM expenses WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });
  db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Center signature ---
app.get('/api/settings', (req, res) => {
  res.json({ signature_url: signaturePublicUrl() });
});

app.get('/api/uploads/:name', (req, res) => {
  const name = path.basename(req.params.name || '');
  if (!/^signature\.(png|jpg|jpeg|webp)$/i.test(name)) {
    return res.status(404).json({ error: 'File not found' });
  }
  const filePath = path.join(uploadDir, name);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found' });
  res.sendFile(filePath);
});

app.post('/api/settings/signature', (req, res) => {
  const dataUrl = String(req.body?.dataUrl || '');
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return res.status(400).json({ error: 'Upload a PNG, JPG, or WEBP signature image' });
  const mime = match[1];
  const buffer = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
  if (!buffer.length) return res.status(400).json({ error: 'Signature image is empty' });
  if (buffer.length > 1.5 * 1024 * 1024) return res.status(400).json({ error: 'Signature image must be under 1.5 MB' });

  const ext = SIGNATURE_EXTS[mime];
  const fileName = `signature${ext}`;
  for (const existing of fs.readdirSync(uploadDir)) {
    if (/^signature\./i.test(existing)) fs.unlinkSync(path.join(uploadDir, existing));
  }
  fs.writeFileSync(path.join(uploadDir, fileName), buffer);
  setSetting('signature_file', fileName);
  res.json({ signature_url: signaturePublicUrl() });
});

app.delete('/api/settings/signature', (req, res) => {
  for (const existing of fs.existsSync(uploadDir) ? fs.readdirSync(uploadDir) : []) {
    if (/^signature\./i.test(existing)) fs.unlinkSync(path.join(uploadDir, existing));
  }
  setSetting('signature_file', '');
  res.json({ signature_url: '' });
});

// --- Serve built frontend (production) ---
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'), (err) => {
      if (err) next(err);
    });
  });
}

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
