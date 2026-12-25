import { initializeSchema } from './schema.js';
import { getDb } from './connection.js';
import { ensureDefaultAdmin } from '../services/authService.js';
import { createPerson } from '../services/personService.js';
import { createLoan } from '../services/loanService.js';
import { recordPayment } from '../services/paymentService.js';
import { syncReminders } from '../services/reminderService.js';
import { addDays, todayDateString } from '../domain/calculator.js';

export function seedIfEmpty(): void {
  initializeSchema();
  ensureDefaultAdmin();

  const db = getDb();
  const count = db.prepare('SELECT COUNT(*) as c FROM persons').get() as { c: number };
  if (count.c > 0) {
    return;
  }

  console.log('[Seed] Populating realistic demo borrowers, 10-week loans, payments, and reminders...');
  const today = todayDateString();

  // 1. Aarav Sharma — Active loan, on track, Week 5 due in 2 days (Blue: Due Soon)
  const aarav = createPerson({
    fullName: 'Aarav Sharma',
    phone: '+91 98765 43210',
    email: 'aarav.sharma@example.com',
    address: '14 MG Road, Indiranagar, Bengaluru',
    notes: 'Retail shop owner. Always pays via UPI.',
  });
  const aaravLoan = createLoan({
    personId: aarav.id,
    title: 'Shop Expansion Loan',
    principalAmount: 20000,
    startDate: addDays(today, -33), // Week 5 due in +2 days
    interestRate: 10,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
    notes: '10% flat for 10 weeks',
  });
  for (let w = 1; w <= 4; w++) {
    recordPayment({
      loanId: aaravLoan.id,
      weekNumber: w,
      amount: 2200,
      paymentDate: addDays(today, -33 + w * 7),
      paymentMethod: 'UPI',
      referenceNo: `UPI-AS-W${w}`,
      notes: `Week ${w} on-time installment`,
    });
  }

  // 2. Priya Patel — Multiple loans (1 completed, 1 active reducing balance)
  const priya = createPerson({
    fullName: 'Priya Patel',
    phone: '+91 98201 55443',
    email: 'priya.patel@example.com',
    address: '22 Satellite Road, Ahmedabad',
    notes: 'Tailoring boutique. Excellent repayment track record.',
  });
  const priyaCompleted = createLoan({
    personId: priya.id,
    title: 'Sewing Machine Loan',
    principalAmount: 10000,
    startDate: addDays(today, -95),
    interestRate: 8,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
  });
  for (let w = 1; w <= 10; w++) {
    recordPayment({
      loanId: priyaCompleted.id,
      weekNumber: w,
      amount: 1080,
      paymentDate: addDays(today, -95 + w * 7),
      paymentMethod: 'Bank Transfer',
      referenceNo: `NEFT-PP1-W${w}`,
    });
  }
  const priyaActive = createLoan({
    personId: priya.id,
    title: 'Fabric Inventory Loan',
    principalAmount: 30000,
    startDate: addDays(today, -16), // Week 3 due in +5 days (Yellow: Upcoming)
    interestRate: 15,
    interestMethod: 'reducing',
    rateBasis: 'per_cycle',
    notes: 'Reducing balance interest — lower weekly interest cost.',
  });
  const priyaInsts = db
    .prepare('SELECT week_number, installment_amount FROM loan_installments WHERE loan_id = ? ORDER BY week_number')
    .all(priyaActive.id) as Array<{ week_number: number; installment_amount: number }>;
  for (let w = 1; w <= 2; w++) {
    recordPayment({
      loanId: priyaActive.id,
      weekNumber: w,
      amount: priyaInsts[w - 1].installment_amount,
      paymentDate: addDays(today, -16 + w * 7),
      paymentMethod: 'UPI',
      referenceNo: `UPI-PP2-W${w}`,
    });
  }

  // 3. Rohan Verma — Overdue loan (Week 4 overdue by 5 days, Week 5 due soon!)
  const rohan = createPerson({
    fullName: 'Rohan Verma',
    phone: '+91 99100 77889',
    email: 'rohan.verma@example.com',
    address: '88 Civil Lines, Jaipur',
    notes: 'Delivery fleet partner. Call before collecting.',
  });
  const rohanLoan = createLoan({
    personId: rohan.id,
    title: 'Vehicle Repair Loan',
    principalAmount: 15000,
    startDate: addDays(today, -33), // Week 4 was due 5 days ago
    interestRate: 12,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
  });
  for (let w = 1; w <= 3; w++) {
    recordPayment({
      loanId: rohanLoan.id,
      weekNumber: w,
      amount: 1680,
      paymentDate: addDays(today, -33 + w * 7),
      paymentMethod: 'Cash',
    });
  }
  // Partial payment on Week 4
  recordPayment({
    loanId: rohanLoan.id,
    weekNumber: 4,
    amount: 700,
    paymentDate: addDays(today, -2),
    paymentMethod: 'Cash',
    notes: 'Partial payment; balance promised tomorrow.',
  });

  // 4. Meera Nair — Due TODAY! (Week 2 due today)
  const meera = createPerson({
    fullName: 'Meera Nair',
    phone: '+91 94471 22334',
    email: 'meera.nair@example.com',
    address: '45 Marine Drive, Kochi',
    notes: 'Home bakery business.',
  });
  const meeraLoan = createLoan({
    personId: meera.id,
    title: 'Bakery Oven Loan',
    principalAmount: 25000,
    startDate: addDays(today, -14), // Week 2 due today (0 days!)
    interestRate: 10,
    interestMethod: 'reducing',
    rateBasis: 'per_cycle',
  });
  const meeraW1 = db
    .prepare('SELECT installment_amount FROM loan_installments WHERE loan_id = ? AND week_number = 1')
    .get(meeraLoan.id) as { installment_amount: number };
  recordPayment({
    loanId: meeraLoan.id,
    weekNumber: 1,
    amount: meeraW1.installment_amount,
    paymentDate: addDays(today, -7),
    paymentMethod: 'UPI',
    referenceNo: 'UPI-MN-W1',
  });

  // 5. Vikram Singh — Overdue on 2 weeks
  const vikram = createPerson({
    fullName: 'Vikram Singh',
    phone: '+91 98111 66554',
    email: 'vikram.singh@example.com',
    address: '101 Model Town, Ludhiana',
    notes: 'Hardware store working capital.',
  });
  const vikramLoan = createLoan({
    personId: vikram.id,
    title: 'Working Capital Loan',
    principalAmount: 40000,
    startDate: addDays(today, -45), // Week 5 overdue 10 days, Week 6 overdue 3 days
    interestRate: 10,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
  });
  for (let w = 1; w <= 4; w++) {
    recordPayment({
      loanId: vikramLoan.id,
      weekNumber: w,
      amount: 4400,
      paymentDate: addDays(today, -45 + w * 7),
      paymentMethod: 'Bank Transfer',
      referenceNo: `IMPS-VS-W${w}`,
    });
  }

  // 6. Ananya Desai — Fresh new loan (Upcoming)
  const ananya = createPerson({
    fullName: 'Ananya Desai',
    phone: '+91 97654 11220',
    email: 'ananya.desai@example.com',
    address: '19 Koregaon Park, Pune',
    notes: 'Organic produce stall.',
  });
  createLoan({
    personId: ananya.id,
    title: 'Festival Stock Loan',
    principalAmount: 12000,
    startDate: addDays(today, -2), // Week 1 due in +5 days
    interestRate: 10,
    interestMethod: 'flat',
    rateBasis: 'per_cycle',
  });

  syncReminders();
  console.log('[Seed] Demo data ready.');
}

// Allow running directly via `npm run seed`
const isDirect = process.argv[1]?.includes('seed');
if (isDirect) {
  seedIfEmpty();
  console.log('Seed check complete.');
}
