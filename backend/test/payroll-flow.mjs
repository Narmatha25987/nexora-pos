// Payroll through the real routes, with a stand-in database. Run: npm run test:payroll
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { ROLE_KEYS } from '../../shared/permissions.js';

const db = {
  setting: { id: 1, shopName: 'Shop', currencyCode: 'OMR', decimals: 3, taxName: 'VAT', taxPercent: 5, tableCount: 12 },
  users: ROLE_KEYS.map((role, i) => ({ id: i + 1, username: role.toLowerCase(), name: role, role, isActive: true, outletId: null, createdAt: new Date() })),
  outlets: [{ id: 1, code: 'MAIN', name: 'Main', isMain: true, isActive: true }],
  employees: [], att: [], runs: [], slips: [], postings: [], audit: [],
};
const cmp = (a, b) => (a instanceof Date ? a.getTime() - b.getTime() : a < b ? -1 : a > b ? 1 : 0);
const inWhere = (r, where = {}) => Object.entries(where).every(([k, v]) => {
  if (v instanceof Date) return r[k] instanceof Date && r[k].getTime() === v.getTime();
  if (v && typeof v === 'object') {
    if ('in' in v) return v.in.includes(r[k]);
    if ('gte' in v && cmp(r[k], v.gte) < 0) return false;
    if ('lte' in v && cmp(r[k], v.lte) > 0) return false;
    return true;
  }
  return r[k] === v;
});
const find = (rows, where) => rows.find((r) => inWhere(r, where)) || null;
const ids = { e: 1, a: 1, r: 1, s: 1, p: 1 };
const table = (rows, key, defaults = {}, kids = {}) => ({
  create: async ({ data }) => { const r = { id: ids[key]++, createdAt: new Date(), ...defaults, ...data }; rows.push(r); return { ...r }; },
  update: async ({ where, data }) => { const r = find(rows, where); Object.assign(r, data); return { ...r }; },
  delete: async ({ where }) => { rows.splice(rows.indexOf(find(rows, where)), 1); },
  findFirst: async ({ where } = {}) => { const r = find(rows, where); return r && { ...r }; },
  findUnique: async ({ where, include }) => { const r = find(rows, where); return r && { ...r, ...(include ? Object.fromEntries(Object.entries(kids).map(([n, [list, fk]]) => [n, list.filter((c) => c[fk] === r.id).map((c) => ({ ...c }))])) : {}) }; },
  findMany: async ({ where, take } = {}) => rows.filter((r) => inWhere(r, where)).map((r) => ({ ...r })).slice(0, take || 100000),
});
const prisma = {
  user: { findUnique: async ({ where }) => db.users.find((u) => (where.id ? u.id === where.id : u.username === where.username)) || null },
  rolePermission: { findUnique: async () => null, findMany: async () => [] },
  auditLog: { create: async ({ data }) => { db.audit.push(data); return data; } },
  outlet: { findMany: async () => db.outlets, findUnique: async ({ where }) => find(db.outlets, where), findFirst: async ({ where }) => find(db.outlets, where) },
  employee: table(db.employees, 'e', { isActive: true, outletId: null, leaveDate: null }),
  attendanceRecord: table(db.att, 'a'),
  salaryRun: table(db.runs, 'r', { status: 'DRAFT', employeeCount: 0, totalGross: 0, totalDeductions: 0, totalNet: 0 }, { payslips: [db.slips, 'runId'] }),
  payslip: table(db.slips, 's'),
  payrollPosting: table(db.postings, 'p'),
  $transaction: async (fn) => fn(prisma),
};
// the table() sort order of findMany does not matter for these checks; employees are listed oldest first

const secret = 'x'.repeat(32);
const server = createApp(prisma, { express, cors, jwtSecret: secret }).listen(0);
const base = `http://localhost:${server.address().port}`;
const as = (role) => jwt.sign({ sub: db.users.find((u) => u.role === role).id }, secret);
const call = async (role, method, url, body) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${as(role)}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const status = async (...a) => (await call(...a)).status;

try {
  // ---- who may do what ----
  for (const role of ['CASHIER', 'KITCHEN_STAFF', 'INVENTORY_MANAGER']) {
    assert.equal(await status(role, 'GET', '/api/payroll/employees'), 403, `${role} cannot read employees`);
    assert.equal(await status(role, 'GET', '/api/payroll/runs'), 403);
  }
  assert.equal(await status('ACCOUNTANT', 'POST', '/api/payroll/employees', {}), 403);
  assert.equal(await status('ACCOUNTANT', 'POST', '/api/payroll/attendance', {}), 403);

  // ---- employees ----
  const ali = { name: 'Ali Said', designation: 'Baker', joinDate: '2026-01-05', basicSalary: 300, housingAllowance: 90, transportAllowance: 30, socialSecurityPercent: 8 };
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/employees', { ...ali, name: '' }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/employees', { ...ali, joinDate: 'soon' }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/employees', { ...ali, basicSalary: -5 }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/employees', { ...ali, socialSecurityPercent: 120 }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/employees', { ...ali, outletId: 99 }), 400);
  const a = await call('MANAGER', 'POST', '/api/payroll/employees', ali);
  assert.equal(a.status, 201); assert.equal(a.body.code, 'EMP-0001'); assert.equal(a.body.fixedPay, 420);
  const s = await call('MANAGER', 'POST', '/api/payroll/employees', { name: 'Sara Nasser', designation: 'Cashier', joinDate: '2026-11-16', basicSalary: 450, socialSecurityPercent: 0, outletId: 1, payMethod: 'CASH' });
  assert.equal(s.body.code, 'EMP-0002');
  const late = await call('MANAGER', 'POST', '/api/payroll/employees', { name: 'Hamad Future', joinDate: '2026-12-01', basicSalary: 200 });
  assert.equal(late.status, 201);
  const edited = await call('MANAGER', 'PUT', `/api/payroll/employees/${a.body.id}`, { designation: 'Head baker' });
  assert.equal(edited.status, 200); assert.equal(edited.body.designation, 'Head baker'); assert.equal(edited.body.basicSalary, 300, 'a partial update keeps the pay');
  await call('MANAGER', 'PUT', `/api/payroll/employees/${a.body.id}`, { housingAllowance: 90 });
  assert.equal(db.audit.some((x) => x.action === 'EMPLOYEE_PAY_CHANGED'), false, 'same pay is not a pay change');
  // pay is hidden from people who may only mark attendance
  assert.equal((await call('MANAGER', 'GET', '/api/payroll/employees')).body[0].basicSalary, 300);
  assert.equal((await call('ACCOUNTANT', 'GET', '/api/payroll/employees')).body[0].basicSalary, 300, 'salary.view sees pay');

  // ---- attendance ----
  const mark = (entries, date = '2026-11-03') => call('MANAGER', 'POST', '/api/payroll/attendance', { date, entries });
  assert.equal((await mark([])).status, 400);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'LEAVE' }])).status, 400, 'leave needs a type');
  assert.equal((await mark([{ employeeId: a.body.id, status: 'SLEEPING' }])).status, 400);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'PRESENT' }], '2999-01-01')).status, 400, 'future days');
  assert.equal((await mark([{ employeeId: s.body.id, status: 'PRESENT' }], '2026-11-10')).status, 400, 'before joining');
  assert.equal((await mark([{ employeeId: a.body.id, status: 'PRESENT', overtimeHours: 40 }])).status, 400);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'ABSENT' }, { employeeId: s.body.id, status: 'PRESENT', overtimeHours: 8 }], '2026-11-20')).status, 200);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'HALF_DAY' }], '2026-11-21')).status, 200);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'LEAVE', leaveType: 'UNPAID' }], '2026-11-22')).status, 200);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'LEAVE', leaveType: 'ANNUAL' }], '2026-11-23')).status, 200);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'PRESENT' }], '2026-11-24')).status, 200);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'CLEAR' }], '2026-11-24')).status, 200);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'ABSENT' }, { employeeId: a.body.id, status: 'PRESENT' }], '2026-11-25')).status, 200); // last one wins, one row
  assert.equal(db.att.filter((r) => r.employeeId === a.body.id && r.date.toISOString().startsWith('2026-11-25')).length, 1);
  const grid = (await call('MANAGER', 'GET', '/api/payroll/attendance?month=2026-11')).body;
  assert.equal(grid.employees.length, 2, 'Hamad joined in December so he is not in November');
  const aliRow = grid.employees.find((e) => e.id === a.body.id);
  assert.deepEqual([aliRow.summary.absent, aliRow.summary.halfDays, aliRow.summary.unpaidLeave, aliRow.summary.paidLeave, aliRow.summary.present], [1, 1, 1, 1, 1]);
  assert.equal(await status('MANAGER', 'GET', '/api/payroll/attendance?month=nope'), 400);

  // ---- salary run ----
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/runs', { month: '2999-01' }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/runs', { month: 'x' }), 400);
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/runs', { month: '2020-01' }), 400, 'nobody was employed yet');
  const run = await call('ACCOUNTANT', 'POST', '/api/payroll/runs', { month: '2026-11' });
  assert.equal(run.status, 201); assert.equal(run.body.number, 'SAL-202611-001'); assert.equal(run.body.employeeCount, 2);
  assert.equal(await status('MANAGER', 'POST', '/api/payroll/runs', { month: '2026-11' }), 400, 'one run per month');
  const pa = run.body.payslips.find((p) => p.employeeId === a.body.id);
  // Ali: fixed 420; absent 1 + half 0.5 + unpaid 1 = 2.5 days x 14 = 35; social security 8% of 390 = 31.2
  assert.equal(pa.absenceDeduction, 35); assert.equal(pa.socialSecurity, 31.2); assert.equal(pa.netPay, 353.8); assert.equal(pa.paidLeaveDays, 1);
  const ps = run.body.payslips.find((p) => p.employeeId === s.body.id);
  // Sara joined 16 Nov: 15 days not employed = 15 x 15 (450 / 30) = 225; overtime 8 h x 450 / 30 / 8 x 1.25 = 18.75
  assert.equal(ps.absenceDeduction, 225); assert.equal(ps.overtimePay, 18.75); assert.equal(ps.netPay, 243.75);
  assert.equal(run.body.totalNet, 597.55);
  assert.ok(run.body.warnings.some((w) => w.kind === 'UNMARKED'));

  // adjustments
  const slipUrl = (id) => `/api/payroll/runs/${run.body.id}/payslips/${id}`;
  assert.equal(await status('MANAGER', 'PUT', slipUrl(pa.id), { bonus: -4 }), 400);
  assert.equal(await status('CASHIER', 'PUT', slipUrl(pa.id), { bonus: 4 }), 403);
  const adj = await call('MANAGER', 'PUT', slipUrl(pa.id), { bonus: 20, advanceDeduction: 15, note: 'Eid bonus' });
  assert.equal(adj.status, 200);
  assert.equal(adj.body.payslips.find((p) => p.id === pa.id).netPay, 358.8); // 353.8 + 20 - 15
  assert.equal(adj.body.totalNet, 602.55);
  // attendance changes flow in on recalculate, typed amounts stay
  await mark([{ employeeId: a.body.id, status: 'ABSENT' }], '2026-11-26');
  const re = await call('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/recalculate`);
  assert.equal(re.body.payslips.find((p) => p.id === pa.id).absenceDeduction, 49); // 3.5 days x 14
  assert.equal(re.body.payslips.find((p) => p.id === pa.id).bonus, 20);
  // a deduction larger than the pay blocks approval
  await call('MANAGER', 'PUT', slipUrl(pa.id), { otherDeduction: 900 });
  assert.equal((await call('MANAGER', 'GET', `/api/payroll/runs/${run.body.id}`)).body.warnings.some((w) => w.kind === 'NEGATIVE'), true);
  assert.equal(await status('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/approve`), 400);
  await call('MANAGER', 'PUT', slipUrl(pa.id), { otherDeduction: 5 });

  // payslips and posting are closed until approval
  assert.equal((await call('MANAGER', 'GET', '/api/payroll/payslips')).body.length, 0);
  assert.equal(await status('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/post`, { kind: 'ACCRUAL' }), 400);
  assert.equal(await status('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/pay`, { payMethod: 'BANK', paidDate: '2026-12-01' }), 400, 'approve first');
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/approve`), 403, 'approval is the manager');
  const appr = await call('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/approve`);
  assert.equal(appr.status, 200); assert.equal(appr.body.status, 'APPROVED'); assert.equal(appr.body.approvedBy, 'manager');
  assert.equal(await status('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/approve`), 400);
  assert.equal(await status('MANAGER', 'PUT', slipUrl(pa.id), { bonus: 1 }), 400, 'locked after approval');
  assert.equal(await status('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/recalculate`), 400);
  assert.equal((await mark([{ employeeId: a.body.id, status: 'PRESENT' }], '2026-11-27')).status, 400, 'attendance is locked once approved');
  const slips = (await call('MANAGER', 'GET', '/api/payroll/payslips?month=2026-11')).body;
  assert.equal(slips.length, 2); assert.equal(slips[0].runStatus, 'APPROVED');
  assert.equal(await status('KITCHEN_STAFF', 'GET', '/api/payroll/payslips'), 403);

  // ---- payment and posting ----
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/pay`, { payMethod: 'CHEQUE', paidDate: '2026-12-01' }), 400);
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/pay`, { payMethod: 'BANK' }), 400);
  const list = (await call('ACCOUNTANT', 'GET', '/api/payroll/postings')).body;
  assert.deepEqual(list.map((p) => [p.kind, p.status]), [['ACCRUAL', 'PENDING'], ['PAYMENT', 'WAITING']]);
  const debit = (lines) => Math.round(lines.reduce((t, l) => t + l.debit, 0) * 1000) / 1000;
  const credit = (lines) => Math.round(lines.reduce((t, l) => t + l.credit, 0) * 1000) / 1000;
  assert.equal(debit(list[0].lines), credit(list[0].lines), 'the entry balances');
  assert.equal(await status('CASHIER', 'POST', `/api/payroll/runs/${run.body.id}/post`, { kind: 'ACCRUAL' }), 403);
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/post`, { kind: 'PAYMENT' }), 400, 'payment entry needs a paid run');
  const acc = await call('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/post`, { kind: 'ACCRUAL' });
  assert.equal(acc.status, 201);
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/post`, { kind: 'ACCRUAL' }), 400, 'sent once only');
  assert.equal(await status('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/cancel`), 400, 'sent to Finance, so it cannot be cancelled');
  const paid = await call('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/pay`, { payMethod: 'BANK', paidDate: '2026-12-01' });
  assert.equal(paid.status, 200); assert.equal(paid.body.status, 'PAID'); assert.equal(paid.body.paidDate, '2026-12-01');
  assert.equal(await status('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/pay`, { payMethod: 'BANK', paidDate: '2026-12-01' }), 400);
  const pay = await call('ACCOUNTANT', 'POST', `/api/payroll/runs/${run.body.id}/post`, { kind: 'PAYMENT' });
  assert.equal(pay.status, 201); assert.equal(pay.body.total, paid.body.totalNet); assert.equal(pay.body.lines[1].account, 'Bank');
  assert.deepEqual((await call('ACCOUNTANT', 'GET', '/api/payroll/postings')).body.map((p) => p.status), ['POSTED', 'POSTED']);

  // ---- cancelling a draft frees the month ----
  const d2 = await call('MANAGER', 'POST', '/api/payroll/runs', { month: '2026-12' });
  assert.equal(d2.status, 201); assert.equal(d2.body.employeeCount, 3);
  assert.equal((await call('MANAGER', 'POST', `/api/payroll/runs/${d2.body.id}/cancel`)).body.status, 'CANCELLED');
  assert.equal((await call('MANAGER', 'POST', '/api/payroll/runs', { month: '2026-12' })).status, 201);
  assert.equal(await status('MANAGER', 'POST', `/api/payroll/runs/${run.body.id}/cancel`), 400, 'paid runs stay');

  assert.ok(db.audit.some((x) => x.action === 'SALARY_RUN_PAID'));
  console.log('payroll-flow: all checks passed');
} finally {
  server.close();
}
