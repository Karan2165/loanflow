import { getDb } from '../db/connection.js';
import type { CycleUnit, InterestMethod, RateBasis } from '../domain/calculator.js';

export interface AppSettings {
  organizationName: string;
  currencySymbol: string;
  currencyCode: string;
  reminderDaysBefore: number;
  defaultInterestRate: number;
  defaultInterestMethod: InterestMethod;
  defaultRateBasis: RateBasis;
  defaultCycleUnit: CycleUnit;
  defaultCycleInterval: number;
  defaultInstallmentCount: number;
}

export function getSettings(): AppSettings {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const method = map.get('default_interest_method');
  const basis = map.get('default_rate_basis');
  const unit = map.get('default_cycle_unit');

  const validBasis: RateBasis =
    basis === 'per_week' || basis === 'per_month' || basis === 'per_period' || basis === 'annual'
      ? basis
      : 'per_cycle';

  const validUnit: CycleUnit = unit === 'month' || unit === 'day' ? unit : 'week';

  return {
    organizationName: map.get('organization_name') || 'LoanFlow Finance',
    currencySymbol: map.get('currency_symbol') || '₹',
    currencyCode: map.get('currency_code') || 'INR',
    reminderDaysBefore: Math.max(0, Math.min(14, Number(map.get('reminder_days_before') ?? 2))),
    defaultInterestRate: Math.max(0, Number(map.get('default_interest_rate') ?? 10)),
    defaultInterestMethod: method === 'reducing' ? 'reducing' : 'flat',
    defaultRateBasis: validBasis,
    defaultCycleUnit: validUnit,
    defaultCycleInterval: Math.max(1, Number(map.get('default_cycle_interval') ?? 1)),
    defaultInstallmentCount: Math.max(
      1,
      Math.min(120, Number(map.get('default_installment_count') ?? 10))
    ),
  };
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);

  const pairs: Array<[string, string | undefined]> = [
    ['organization_name', patch.organizationName],
    ['currency_symbol', patch.currencySymbol],
    ['currency_code', patch.currencyCode],
    [
      'reminder_days_before',
      patch.reminderDaysBefore !== undefined ? String(patch.reminderDaysBefore) : undefined,
    ],
    [
      'default_interest_rate',
      patch.defaultInterestRate !== undefined ? String(patch.defaultInterestRate) : undefined,
    ],
    ['default_interest_method', patch.defaultInterestMethod],
    ['default_rate_basis', patch.defaultRateBasis],
    ['default_cycle_unit', patch.defaultCycleUnit],
    [
      'default_cycle_interval',
      patch.defaultCycleInterval !== undefined ? String(patch.defaultCycleInterval) : undefined,
    ],
    [
      'default_installment_count',
      patch.defaultInstallmentCount !== undefined ? String(patch.defaultInstallmentCount) : undefined,
    ],
  ];

  for (const [k, v] of pairs) {
    if (v !== undefined) {
      stmt.run(k, v);
    }
  }

  return getSettings();
}
