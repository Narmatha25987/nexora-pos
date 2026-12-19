import test from 'node:test';
import assert from 'node:assert/strict';
import { monthRange, daysOutsideEmployment, summarizeAttendance, calcPayslip, runTotals, postingLines, isBalanced, isMonth, fixedPay } from './payroll.js';

const emp = { basicSalary: 300, housingAllowance: 90, transportAllowance: 30, otherAllowance: 0, socialSecurityPercent: 8 };

test('month range and validation', () => {
  assert.deepEqual(monthRange('2026-12'), { start: '2026-12-01', end: '2026-12-31', days: 31 });
  assert.equal(monthRange('2028-02').days, 29);
  assert.equal(isMonth('2026-13'), false);
  assert.throws(() => monthRange('12-2026'));
});

test('attendance summary counts each kind', () => {
  const s = summarizeAttendance([
    { status: 'PRESENT', overtimeHours: 2, lateMinutes: 10 }, { status: 'PRESENT' }, { status: 'ABSENT' }, { status: 'HALF_DAY' },
    { status: 'LEAVE', leaveType: 'ANNUAL' }, { status: 'LEAVE', leaveType: 'UNPAID' }, { status: 'WEEKLY_OFF' }, { status: 'HOLIDAY', overtimeHours: 1.5 },
  ]);
  assert.deepEqual(s, { present: 2, absent: 1, halfDays: 1, paidLeave: 1, unpaidLeave: 1, weeklyOff: 1, holidays: 1, overtimeHours: 3.5, lateMinutes: 10, marked: 8 });
});

test('payslip with no absence: fixed pay less social security', () => {
  const p = calcPayslip(emp, summarizeAttendance([]));
  assert.equal(fixedPay(emp), 420);
  assert.equal(p.gross, 420);
  assert.equal(p.absenceDeduction, 0);
  assert.equal(p.socialSecurity, 31.2); // 8% of basic + housing = 390
  assert.equal(p.netPay, 388.8);
});

test('absence, half day and unpaid leave are deducted at fixed pay / 30', () => {
  const s = summarizeAttendance([{ status: 'ABSENT' }, { status: 'HALF_DAY' }, { status: 'LEAVE', leaveType: 'UNPAID' }, { status: 'LEAVE', leaveType: 'SICK' }]);
  const p = calcPayslip(emp, s);
  assert.equal(p.absentDays, 1);
  assert.equal(p.absenceDeduction, 35); // 2.5 days x 14 (420 / 30)
});

test('overtime pays 125% of the hourly basic rate', () => {
  const p = calcPayslip(emp, summarizeAttendance([{ status: 'PRESENT', overtimeHours: 8 }]));
  assert.equal(p.overtimePay, 12.5); // 300 / 30 / 8 = 1.25 an hour, x 1.25 x 8
});

test('bonus, advance and other deductions; negative net is flagged', () => {
  const p = calcPayslip(emp, summarizeAttendance([]), { bonus: 20, advanceDeduction: 500 });
  assert.equal(p.gross, 440);
  assert.equal(p.negative, true);
  assert.equal(p.netPay, round(440 - 31.2 - 500));
});
function round(n) { return Math.round(n * 1000) / 1000; }

test('absence deduction never exceeds fixed pay', () => {
  const s = summarizeAttendance(Array.from({ length: 31 }, () => ({ status: 'ABSENT' })));
  assert.equal(calcPayslip(emp, s).absenceDeduction, 420);
});

test('posting entries balance', () => {
  const slips = [calcPayslip(emp, summarizeAttendance([{ status: 'ABSENT' }]), { advanceDeduction: 10, otherDeduction: 5 }), calcPayslip({ ...emp, basicSalary: 500, socialSecurityPercent: 0 }, summarizeAttendance([{ status: 'PRESENT', overtimeHours: 3 }]), { bonus: 12.345 })];
  const t = runTotals(slips);
  assert.equal(t.employeeCount, 2);
  assert.ok(isBalanced(postingLines('ACCRUAL', t)));
  assert.ok(isBalanced(postingLines('PAYMENT', t, 'CASH')));
  assert.equal(postingLines('PAYMENT', t, 'CASH')[1].account, 'Cash');
});

test('days before joining or after leaving are not paid', () => {
  assert.equal(daysOutsideEmployment('2026-11-01', null, '2026-11'), 0);
  assert.equal(daysOutsideEmployment('2026-11-16', null, '2026-11'), 15);
  assert.equal(daysOutsideEmployment('2026-01-01', '2026-11-20', '2026-11'), 10);
  assert.equal(daysOutsideEmployment('2026-12-01', null, '2026-11'), 30);
  const p = calcPayslip(emp, { ...summarizeAttendance([]), outsideDays: 15 });
  assert.equal(p.absenceDeduction, 210); // 15 x 14
  assert.equal(p.unpaidLeaveDays, 15);
});
