export type AdminRole = 'owner' | 'staff';

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
}

export interface AdminUserRow {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  is_active: number;
  created_at: string;
  last_login_at: string | null;
}

export type CycleUnit = 'week' | 'month' | 'day';
export type InterestMethod = 'flat' | 'reducing';
export type RateBasis = 'per_cycle' | 'per_week' | 'per_month' | 'per_period' | 'annual';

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

export type InstallmentStatus = 'paid' | 'upcoming' | 'due_soon' | 'overdue';
export type LoanStatus = 'active' | 'overdue' | 'completed';

export interface CalendarPreviewItem {
  week_number: number;
  due_date: string;
  installment_amount: number;
  amount_paid: number;
  remaining_amount: number;
  status: InstallmentStatus;
}

export interface PersonSummary {
  id: number;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  photo_path: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  total_loans_count: number;
  active_loans_count: number;
  overdue_loans_count: number;
  completed_loans_count: number;
  total_principal: number;
  total_interest: number;
  total_repayment: number;
  total_paid: number;
  pending_balance: number;
  next_due_date: string | null;
  next_due_amount: number;
  next_due_status: InstallmentStatus | null;
  next_due_days: number | null;
  overall_status: 'no_loans' | 'overdue' | 'due_soon' | 'active' | 'completed';
  featured_loan_id: number | null;
  featured_loan_title: string | null;
  featured_loan_cycle_unit: CycleUnit | null;
  featured_loan_cycle_label: string | null;
  featured_loan_installment_count: number | null;
  calendar_preview: CalendarPreviewItem[];
}

export interface PaymentRecord {
  id: number;
  loan_id: number;
  person_id: number;
  installment_id: number | null;
  week_number: number;
  amount: number;
  payment_date: string;
  payment_method: string;
  balance_after: number;
  status: 'completed' | 'partial';
  reference_no: string | null;
  notes: string | null;
  created_at: string;
  person_name?: string;
  loan_title?: string;
  person_photo?: string | null;
  cycle_unit?: CycleUnit;
  cycle_label?: string;
}

export interface InstallmentRow {
  id: number;
  loan_id: number;
  week_number: number;
  due_date: string;
  opening_balance: number;
  principal_component: number;
  interest_component: number;
  installment_amount: number;
  amount_paid: number;
  remaining_amount: number;
  status: InstallmentStatus;
  paid_at: string | null;
  days_until_due?: number;
  payments?: PaymentRecord[];
}

export interface LoanRow {
  id: number;
  person_id: number;
  person_name?: string;
  person_photo?: string | null;
  title: string;
  principal_amount: number;
  start_date: string;
  end_date: string;
  interest_rate: number;
  interest_method: InterestMethod;
  rate_basis: RateBasis;
  cycle_unit: CycleUnit;
  cycle_interval: number;
  installment_count: number;
  cycle_label: string;
  total_interest: number;
  total_repayment: number;
  weekly_installment: number;
  amount_paid: number;
  remaining_balance: number;
  status: LoanStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  installments?: InstallmentRow[];
  next_due_date?: string | null;
  next_due_amount?: number;
  next_due_status?: InstallmentStatus | null;
  paid_weeks?: number;
  overdue_weeks?: number;
}

export interface ReminderItem {
  id: number;
  loan_id: number;
  person_id: number;
  installment_id: number;
  week_number: number;
  reminder_type: 'due_soon' | 'due_today' | 'overdue';
  due_date: string;
  amount_due: number;
  message: string;
  status: 'active' | 'acknowledged' | 'resolved';
  triggered_at: string;
  resolved_at: string | null;
  person_name: string;
  person_phone: string;
  person_photo: string | null;
  loan_title: string;
  cycle_unit?: CycleUnit;
  cycle_label?: string;
  days_until_due: number;
}

export interface ReminderCounts {
  overdue: number;
  dueToday: number;
  dueSoon: number;
  total: number;
}

export interface DashboardData {
  kpis: {
    totalPersons: number;
    totalLoans: number;
    activeLoans: number;
    overdueLoans: number;
    completedLoans: number;
    totalPrincipal: number;
    totalInterest: number;
    totalRepayment: number;
    totalCollected: number;
    totalPending: number;
    collectionRate: number;
  };
  reminderCounts: ReminderCounts;
  reminders: ReminderItem[];
  statusBreakdown: Array<{ status: string; label: string; count: number; amount: number }>;
  weeklyTrend: Array<{ label: string; range: string; collected: number; scheduled: number }>;
  upcomingInstallments: Array<{
    installment_id: number;
    loan_id: number;
    week_number: number;
    due_date: string;
    installment_amount: number;
    amount_paid: number;
    remaining_amount: number;
    status: InstallmentStatus;
    person_id: number;
    loan_title: string;
    cycle_unit?: CycleUnit;
    cycle_label?: string;
    installment_count?: number;
    person_name: string;
    person_phone: string;
    person_photo: string | null;
    days_until_due: number;
  }>;
  recentPayments: PaymentRecord[];
}

export interface BackupFileInfo {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export interface AuditLogRow {
  id: number;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  details: string | null;
  created_at: string;
  admin_name: string | null;
  admin_email: string | null;
}
