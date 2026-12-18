const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'data.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS doctors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT '',
    commission_percent REAL NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS scans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    price REAL NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_no TEXT UNIQUE,
    patient_name TEXT NOT NULL,
    patient_mobile TEXT DEFAULT '',
    age INTEGER,
    gender TEXT DEFAULT '',
    doctor_id INTEGER,
    total_amount REAL NOT NULL DEFAULT 0,
    discount REAL NOT NULL DEFAULT 0,
    paid_amount REAL NOT NULL DEFAULT 0,
    due_amount REAL NOT NULL DEFAULT 0,
    payment_status TEXT DEFAULT 'Pending',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS bill_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bill_id INTEGER NOT NULL,
    scan_id INTEGER,
    scan_name TEXT NOT NULL,
    price REAL NOT NULL DEFAULT 0,
    FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE,
    FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE SET NULL
  );
`);

// Safe migration: add commission_percent to older databases
const doctorColumns = db.prepare('PRAGMA table_info(doctors)').all();
if (!doctorColumns.some((c) => c.name === 'commission_percent')) {
  db.exec('ALTER TABLE doctors ADD COLUMN commission_percent REAL NOT NULL DEFAULT 0');
}

// Soft-cancel: cancelled bills stay in history but drop out of totals
const billColumns = db.prepare('PRAGMA table_info(bills)').all();
if (!billColumns.some((c) => c.name === 'is_cancelled')) {
  db.exec('ALTER TABLE bills ADD COLUMN is_cancelled INTEGER NOT NULL DEFAULT 0');
}
if (!billColumns.some((c) => c.name === 'patient_mobile')) {
  db.exec("ALTER TABLE bills ADD COLUMN patient_mobile TEXT DEFAULT ''");
}
if (!billColumns.some((c) => c.name === 'bill_no')) {
  db.exec('ALTER TABLE bills ADD COLUMN bill_no TEXT');
}

// Backfill serial numbers for older bills
const missingBillNos = db.prepare('SELECT id FROM bills WHERE bill_no IS NULL OR bill_no = \'\'').all();
if (missingBillNos.length) {
  const setNo = db.prepare('UPDATE bills SET bill_no = ? WHERE id = ?');
  const backfill = db.transaction((rows) => {
    for (const row of rows) {
      setNo.run(`MCS-${String(row.id).padStart(5, '0')}`, row.id);
    }
  });
  backfill(missingBillNos);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT ''
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    category TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    expense_date TEXT NOT NULL DEFAULT (date('now','localtime')),
    doctor_id INTEGER,
    source TEXT DEFAULT 'manual',
    created_at TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE SET NULL
  );
`);

const expenseColumns = db.prepare('PRAGMA table_info(expenses)').all();
if (!expenseColumns.some((c) => c.name === 'doctor_id')) {
  db.exec('ALTER TABLE expenses ADD COLUMN doctor_id INTEGER');
}
if (!expenseColumns.some((c) => c.name === 'source')) {
  db.exec("ALTER TABLE expenses ADD COLUMN source TEXT DEFAULT 'manual'");
}

// Seed / ensure CT rate-chart scans exist
const ctScans = [
  ['CT Brain', 3000],
  ['CT Orbit', 4500],
  ['CT Brain + Orbit', 6000],
  ['CT PNS', 4000],
  ['CT Mastoid + Inner Ear', 4500],
  ['CT Neck', 5000],
  ['CT Brain + Face', 6000],
  ['CT Face', 4000],
  ['CT LS Spine', 5500],
  ['CT DL Spine', 6000],
  ['CT Cervical Spine', 5500],
  ['CECT Abdomen', 7500],
  ['HRCT Chest', 4000],
  ['CT Knee Joint', 4500],
  ['CT Pelvis', 4500],
  ['CT Hip Joint', 4500],
  ['CT Foot', 4500],
  ['CT Leg', 4500],
  ['CT Elbow', 4500],
  ['CT Shoulder', 4500],
  ['CT Lower Abdomen', 6500],
  ['CT Upper Abdomen', 6500],
];
{
  const findScan = db.prepare('SELECT id FROM scans WHERE lower(name) = lower(?)');
  const insertScan = db.prepare('INSERT INTO scans (name, price) VALUES (?, ?)');
  const seedCt = db.transaction((items) => {
    for (const [name, price] of items) {
      if (!findScan.get(name)) insertScan.run(name, price);
    }
  });
  seedCt(ctScans);
}

// Seed a couple of doctors if empty
const docCount = db.prepare('SELECT COUNT(*) as c FROM doctors').get().c;
if (docCount === 0) {
  const insert = db.prepare('INSERT INTO doctors (name, phone) VALUES (?, ?)');
  const defaults = [
    ['Self', ''],
    ['Dr. Sharma', ''],
    ['Dr. Patel', ''],
  ];
  const seed = db.transaction((items) => {
    for (const [name, phone] of items) insert.run(name, phone);
  });
  seed(defaults);
}

// Ensure mandatory fallback doctor "Self" always exists
const selfDoctor = db.prepare("SELECT id, name FROM doctors WHERE lower(name) = 'self'").get();
if (!selfDoctor) {
  const legacy = db.prepare("SELECT id FROM doctors WHERE name LIKE '%Self%' OR name LIKE '%Walk-in%' LIMIT 1").get();
  if (legacy) {
    db.prepare("UPDATE doctors SET name = 'Self' WHERE id = ?").run(legacy.id);
  } else {
    db.prepare("INSERT INTO doctors (name, phone, commission_percent) VALUES ('Self', '', 0)").run();
  }
}

module.exports = db;
