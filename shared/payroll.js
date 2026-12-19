// Payroll rules shared by the server and the screens. Money is OMR with 3 decimals.
// Pay basis (Oman labour-law style): a month is always 30 pay days, so one day = monthly fixed pay / 30.
// Overtime = hours x (basic / 30 / 8) x 1.25. Absent, unpaid leave and half days are deducted; paid leave, weekly off,
// holidays and days nobody marked are paid.
export const PAY_DAYS = 30;
export const WORK_HOURS = 8;
export const OVERTIME_MULTIPLIER = 1.25;

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LEAVE', 'HALF_DAY', 'WEEKLY_OFF', 'HOLIDAY'];
export const LEAVE_TYPES = ['ANNUAL', 'SICK', 'UNPAID', 'OTHER'];

export const round3 = (n) => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const num = (v) => Number(v ?? 0) || 0;

export const isMonth = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));

// First and last day of "YYYY-MM" as YYYY-MM-DD strings, and the number of calendar days.
export function monthRange(month) {
  if (!isMonth(month)) throw new Error('Month must look like 2026-12.');
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(days).padStart(2, '0')}`, days };
}

// Calendar days of a month when the person was not employed yet (before joining) or no longer (after leaving).
// Both ends are YYYY-MM-DD. These days are not paid.
export function daysOutsideEmployment(joinDate, leaveDate, month) {
  const { start, end, days } = monthRange(month);
  const d = (ymd) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10));
  const DAY = 86400000;
  let outside = 0;
  if (joinDate && joinDate > start) outside += Math.min(days, Math.round((d(joinDate) - d(start)) / DAY));
  if (leaveDate && leaveDate < end) outside += Math.min(days, Math.round((d(end) - d(leaveDate)) / DAY));
  return Math.min(days, outside);
}

// Counts what happened in a month. `records` have status, leaveType, overtimeHours, lateMinutes.
export function summarizeAttendance(records) {
  const s = { present: 0, absent: 0, halfDays: 0, paidLeave: 0, unpaidLeave: 0, weeklyOff: 0, holidays: 0, overtimeHours: 0, lateMinutes: 0, marked: 0 };
  for (const r of records || []) {
    s.marked += 1;
    s.overtimeHours += num(r.overtimeHours);
    s.lateMinutes += num(r.lateMinutes);
    if (r.status === 'PRESENT') s.present += 1;
    else if (r.status === 'ABSENT') s.absent += 1;
    else if (r.status === 'HALF_DAY') s.halfDays += 1;
    else if (r.status === 'WEEKLY_OFF') s.weeklyOff += 1;
    else if (r.status === 'HOLIDAY') s.holidays += 1;
    else if (r.status === 'LEAVE') { if (r.leaveType === 'UNPAID') s.unpaidLeave += 1; else s.paidLeave += 1; }
  }
  s.overtimeHours = round2(s.overtimeHours);
  return s;
}

export const fixedPay = (e) => round3(num(e.basicSalary) + num(e.housingAllowance) + num(e.transportAllowance) + num(e.otherAllowance));
export const dayRate = (e) => fixedPay(e) / PAY_DAYS;
export const overtimeRate = (e) => (num(e.basicSalary) / PAY_DAYS / WORK_HOURS) * OVERTIME_MULTIPLIER;

// One payslip. `summary.outsideDays` (optional) are days before joining / after leaving, deducted like unpaid leave. `adjust` holds what a person types in: bonus, otherEarnings, advanceDeduction, otherDeduction.
export function calcPayslip(employee, summary, adjust = {}) {
  const basic = round3(num(employee.basicSalary));
  const housing = round3(num(employee.housingAllowance));
  const transport = round3(num(employee.transportAllowance));
  const otherAllowance = round3(num(employee.otherAllowance));
  const bonus = round3(Math.max(0, num(adjust.bonus)));
  const otherEarnings = round3(Math.max(0, num(adjust.otherEarnings)));
  const advanceDeduction = round3(Math.max(0, num(adjust.advanceDeduction)));
  const otherDeduction = round3(Math.max(0, num(adjust.otherDeduction)));
  const outsideDays = num(summary.outsideDays);
  const absentDays = round2(summary.absent + summary.halfDays * 0.5 + summary.unpaidLeave + outsideDays);
  const overtimePay = round3(num(summary.overtimeHours) * overtimeRate(employee));
  const gross = round3(basic + housing + transport + otherAllowance + overtimePay + bonus + otherEarnings);
  const absenceDeduction = round3(Math.min(fixedPay(employee), absentDays * dayRate(employee)));
  const socialSecurity = round3(((basic + housing) * num(employee.socialSecurityPercent)) / 100);
  const deductions = round3(absenceDeduction + socialSecurity + advanceDeduction + otherDeduction);
  const netPay = round3(gross - deductions);
  return {
    presentDays: summary.present, absentDays: round2(summary.absent), halfDays: summary.halfDays, paidLeaveDays: summary.paidLeave, unpaidLeaveDays: round2(summary.unpaidLeave + outsideDays),
    overtimeHours: summary.overtimeHours, basic, housing, transport, otherAllowance, overtimePay, bonus, otherEarnings, gross,
    absenceDeduction, socialSecurity, advanceDeduction, otherDeduction, deductions, netPay, negative: netPay < 0,
  };
}

// Totals for a whole run from its payslips.
export function runTotals(slips) {
  const t = { employeeCount: slips.length, gross: 0, deductions: 0, net: 0, socialSecurity: 0, absence: 0, advances: 0, otherDeductions: 0 };
  for (const p of slips) {
    t.gross += num(p.gross);
    t.deductions += num(p.absenceDeduction) + num(p.socialSecurity) + num(p.advanceDeduction) + num(p.otherDeduction);
    t.net += num(p.netPay);
    t.socialSecurity += num(p.socialSecurity); t.absence += num(p.absenceDeduction); t.advances += num(p.advanceDeduction); t.otherDeductions += num(p.otherDeduction);
  }
  for (const k of ['gross', 'deductions', 'net', 'socialSecurity', 'absence', 'advances', 'otherDeductions']) t[k] = round3(t[k]);
  return t;
}

// Finance entries for a salary run, balanced. ACCRUAL when the run is approved, PAYMENT when it is paid.
// Wages expense is what was actually earned (gross less the absence deduction).
export function postingLines(kind, totals, payMethod = 'BANK') {
  const lines = [];
  if (kind === 'ACCRUAL') {
    const expense = round3(totals.gross - totals.absence);
    lines.push({ account: 'Salaries & Wages Expense', debit: expense, credit: 0 });
    lines.push({ account: 'Salaries Payable', debit: 0, credit: totals.net });
    if (totals.socialSecurity > 0) lines.push({ account: 'Social Security Payable', debit: 0, credit: totals.socialSecurity });
    if (totals.advances > 0) lines.push({ account: 'Employee Advances', debit: 0, credit: totals.advances });
    if (totals.otherDeductions > 0) lines.push({ account: 'Other Payroll Deductions Payable', debit: 0, credit: totals.otherDeductions });
  } else {
    lines.push({ account: 'Salaries Payable', debit: totals.net, credit: 0 });
    lines.push({ account: payMethod === 'CASH' ? 'Cash' : 'Bank', debit: 0, credit: totals.net });
  }
  return lines.map((l) => ({ ...l, debit: round3(l.debit), credit: round3(l.credit) }));
}
export const isBalanced = (lines) => round3(lines.reduce((s, l) => s + l.debit, 0)) === round3(lines.reduce((s, l) => s + l.credit, 0));
