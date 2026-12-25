import { getDb } from './connection.js';
import { config } from '../config.js';

function tableColumns(tableName: string): Set<string> {
  const db = getDb();
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function getTableSql(tableName: string): string {
  const db = getDb();
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName) as { sql: string } | undefined;
  return row?.sql || '';
}

function runMigrations(): void {
  const db = getDb();

  // 1. Migrate admins table to support multi-user roles (owner / staff) & active toggle
  const adminCols = tableColumns('admins');
  if (!adminCols.has('role')) {
    db.exec("ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'owner';");
  }
  if (!adminCols.has('is_active')) {
    db.exec('ALTER TABLE admins ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;');
  }
  if (!adminCols.has('created_by')) {
    db.exec('ALTER TABLE admins ADD COLUMN created_by INTEGER;');
  }

  // 2. Migrate loans table to support flexible repayment cycles (10 weeks, 1 month, 3/6/12 months, custom days)
  const loansSql = getTableSql('loans');
  const loanCols = tableColumns('loans');
  const needsLoansRebuild =
    loansSql.includes("('per_cycle', 'per_week', 'annual')") &&
    !loansSql.includes('per_period');

  if (needsLoansRebuild) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      const hasCycleUnit = loanCols.has('cycle_unit');
      const hasCycleInterval = loanCols.has('cycle_interval');
      const hasInstCount = loanCols.has('installment_count');
      const hasCycleLabel = loanCols.has('cycle_label');

      db.exec(`
        CREATE TABLE loans_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          person_id INTEGER NOT NULL,
          title TEXT NOT NULL DEFAULT 'Loan',
          principal_amount REAL NOT NULL CHECK (principal_amount > 0),
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          interest_rate REAL NOT NULL CHECK (interest_rate >= 0),
          interest_method TEXT NOT NULL CHECK (interest_method IN ('flat', 'reducing')),
          rate_basis TEXT NOT NULL DEFAULT 'per_cycle' CHECK (rate_basis IN ('per_cycle', 'per_week', 'per_month', 'per_period', 'annual')),
          cycle_unit TEXT NOT NULL DEFAULT 'week' CHECK (cycle_unit IN ('week', 'month', 'day')),
          cycle_interval INTEGER NOT NULL DEFAULT 1 CHECK (cycle_interval >= 1),
          installment_count INTEGER NOT NULL DEFAULT 10 CHECK (installment_count BETWEEN 1 AND 120),
          cycle_label TEXT NOT NULL DEFAULT '10 Weeks',
          total_interest REAL NOT NULL,
          total_repayment REAL NOT NULL,
          weekly_installment REAL NOT NULL,
          amount_paid REAL NOT NULL DEFAULT 0,
          remaining_balance REAL NOT NULL,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'overdue', 'completed')),
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE
        );
      `);

      db.exec(`
        INSERT INTO loans_new (
          id, person_id, title, principal_amount, start_date, end_date,
          interest_rate, interest_method, rate_basis,
          cycle_unit, cycle_interval, installment_count, cycle_label,
          total_interest, total_repayment, weekly_installment,
          amount_paid, remaining_balance, status, notes, created_at, updated_at
        )
        SELECT
          id, person_id, title, principal_amount, start_date, end_date,
          interest_rate, interest_method, rate_basis,
          ${hasCycleUnit ? 'cycle_unit' : "'week'"},
          ${hasCycleInterval ? 'cycle_interval' : '1'},
          ${hasInstCount ? 'installment_count' : '10'},
          ${hasCycleLabel ? 'cycle_label' : "'10 Weeks'"},
          total_interest, total_repayment, weekly_installment,
          amount_paid, remaining_balance, status, notes, created_at, updated_at
        FROM loans;
      `);

      db.exec('DROP TABLE loans;');
      db.exec('ALTER TABLE loans_new RENAME TO loans;');
      db.exec('CREATE INDEX IF NOT EXISTS idx_loans_person_status ON loans(person_id, status);');
      db.exec('COMMIT;');
      console.log('[DB] Migrated loans table to flexible cycles.');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // 3. Migrate loan_installments table to remove old BETWEEN 1 AND 10 constraint
  const instSql = getTableSql('loan_installments');
  if (instSql.includes('BETWEEN 1 AND 10')) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE loan_installments_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          loan_id INTEGER NOT NULL,
          week_number INTEGER NOT NULL CHECK (week_number BETWEEN 1 AND 120),
          due_date TEXT NOT NULL,
          opening_balance REAL NOT NULL,
          principal_component REAL NOT NULL,
          interest_component REAL NOT NULL,
          installment_amount REAL NOT NULL,
          amount_paid REAL NOT NULL DEFAULT 0,
          remaining_amount REAL NOT NULL,
          status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('paid', 'upcoming', 'due_soon', 'overdue')),
          paid_at TEXT,
          UNIQUE (loan_id, week_number),
          FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE
        );
      `);
      db.exec(`
        INSERT INTO loan_installments_new (
          id, loan_id, week_number, due_date, opening_balance,
          principal_component, interest_component, installment_amount,
          amount_paid, remaining_amount, status, paid_at
        )
        SELECT
          id, loan_id, week_number, due_date, opening_balance,
          principal_component, interest_component, installment_amount,
          amount_paid, remaining_amount, status, paid_at
        FROM loan_installments;
      `);
      db.exec('DROP TABLE loan_installments;');
      db.exec('ALTER TABLE loan_installments_new RENAME TO loan_installments;');
      db.exec('CREATE INDEX IF NOT EXISTS idx_installments_due_status ON loan_installments(due_date, status);');
      db.exec('CREATE INDEX IF NOT EXISTS idx_installments_loan ON loan_installments(loan_id);');
      db.exec('COMMIT;');
      console.log('[DB] Migrated loan_installments table to support 1–120 installments.');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}

export function initializeSchema(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      address TEXT,
      photo_path TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS loans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      title TEXT NOT NULL DEFAULT 'Loan',
      principal_amount REAL NOT NULL CHECK (principal_amount > 0),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      interest_rate REAL NOT NULL CHECK (interest_rate >= 0),
      interest_method TEXT NOT NULL CHECK (interest_method IN ('flat', 'reducing')),
      rate_basis TEXT NOT NULL DEFAULT 'per_cycle' CHECK (rate_basis IN ('per_cycle', 'per_week', 'per_month', 'per_period', 'annual')),
      cycle_unit TEXT NOT NULL DEFAULT 'week' CHECK (cycle_unit IN ('week', 'month', 'day')),
      cycle_interval INTEGER NOT NULL DEFAULT 1 CHECK (cycle_interval >= 1),
      installment_count INTEGER NOT NULL DEFAULT 10 CHECK (installment_count BETWEEN 1 AND 120),
      cycle_label TEXT NOT NULL DEFAULT '10 Weeks',
      total_interest REAL NOT NULL,
      total_repayment REAL NOT NULL,
      weekly_installment REAL NOT NULL,
      amount_paid REAL NOT NULL DEFAULT 0,
      remaining_balance REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'overdue', 'completed')),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS loan_installments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      loan_id INTEGER NOT NULL,
      week_number INTEGER NOT NULL CHECK (week_number BETWEEN 1 AND 120),
      due_date TEXT NOT NULL,
      opening_balance REAL NOT NULL,
      principal_component REAL NOT NULL,
      interest_component REAL NOT NULL,
      installment_amount REAL NOT NULL,
      amount_paid REAL NOT NULL DEFAULT 0,
      remaining_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('paid', 'upcoming', 'due_soon', 'overdue')),
      paid_at TEXT,
      UNIQUE (loan_id, week_number),
      FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      loan_id INTEGER NOT NULL,
      person_id INTEGER NOT NULL,
      installment_id INTEGER,
      week_number INTEGER NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_date TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      balance_after REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'partial')),
      reference_no TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE,
      FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
      FOREIGN KEY (installment_id) REFERENCES loan_installments(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      loan_id INTEGER NOT NULL,
      person_id INTEGER NOT NULL,
      installment_id INTEGER NOT NULL,
      week_number INTEGER NOT NULL,
      reminder_type TEXT NOT NULL CHECK (reminder_type IN ('due_soon', 'due_today', 'overdue')),
      due_date TEXT NOT NULL,
      amount_due REAL NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved')),
      triggered_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      UNIQUE (installment_id, reminder_type),
      FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE,
      FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
      FOREIGN KEY (installment_id) REFERENCES loan_installments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_loans_person_status ON loans(person_id, status);
    CREATE INDEX IF NOT EXISTS idx_installments_due_status ON loan_installments(due_date, status);
    CREATE INDEX IF NOT EXISTS idx_installments_loan ON loan_installments(loan_id);
    CREATE INDEX IF NOT EXISTS idx_payments_person_date ON payments(person_id, payment_date);
    CREATE INDEX IF NOT EXISTS idx_payments_loan ON payments(loan_id);
    CREATE INDEX IF NOT EXISTS idx_reminders_status_due ON reminders(status, due_date);
  `);

  runMigrations();

  // Default application settings
  const defaultSettings: Record<string, string> = {
    organization_name: 'LoanFlow Finance',
    currency_symbol: '₹',
    currency_code: 'INR',
    reminder_days_before: String(config.defaultReminderDaysBefore),
    default_interest_rate: '10',
    default_interest_method: 'flat',
    default_rate_basis: 'per_cycle',
    default_cycle_unit: 'week',
    default_cycle_interval: '1',
    default_installment_count: '10',
  };

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)
  `);
  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value);
  }
}
