import { BadRequest } from './errors.js';
import { audit, needs, needsAny } from './permissions.js';
import {
  ATTENDANCE_STATUSES, LEAVE_TYPES, calcPayslip, daysOutsideEmployment, isBalanced, isMonth, monthRange, postingLines, round2, round3, runTotals, summarizeAttendance,
} from '../../shared/payroll.js';

const num = (v) => Number(v ?? 0);
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const utc = (ymd) => new Date(`${ymd}T00:00:00.000Z`);
const isYmd = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(utc(v).getTime());
const PAY_FIELDS = ['basicSalary', 'housingAllowance', 'transportAllowance', 'otherAllowance', 'socialSecurityPercent', 'payMethod', 'bankName', 'bankAccount'];

export function payrollRoutes(app, prisma, route) {
  const readEmployees = needsAny('employees.view', 'attendance.view', 'salary.view', 'payslips.view');
  const money = (v, what, max = 1_000_000) => {
    const n = round3(Number(v ?? 0));
    if (!Number.isFinite(n) || n < 0 || n > max) throw new BadRequest(`${what} must be a number from 0 to ${max}.`);
    return n;
  };
  const monthOr400 = (m) => {
    if (!isMonth(m)) throw new BadRequest('Choose a month.');
    return m;
  };

  // ============ Employee master ============
  const seesPay = (req) => req.permissions?.has('employees.view') || req.permissions?.has('salary.view');
  const employeeJson = (e, withPay) => {
    const out = {
      id: e.id, code: e.code, name: e.name, designation: e.designation || '', department: e.department || '', outletId: e.outletId ?? null,
      phone: e.phone || '', email: e.email || '', civilId: e.civilId || '', nationality: e.nationality || '',
      joinDate: day(e.joinDate), leaveDate: day(e.leaveDate), isActive: e.isActive,
    };
    if (withPay) {
      Object.assign(out, {
        basicSalary: num(e.basicSalary), housingAllowance: num(e.housingAllowance), transportAllowance: num(e.transportAllowance), otherAllowance: num(e.otherAllowance),
        socialSecurityPercent: num(e.socialSecurityPercent), payMethod: e.payMethod, bankName: e.bankName || '', bankAccount: e.bankAccount || '',
        fixedPay: round3(num(e.basicSalary) + num(e.housingAllowance) + num(e.transportAllowance) + num(e.otherAllowance)),
      });
    }
    return out;
  };
  const employeeData = async (b, { partial } = {}) => {
    const data = {};
    const has = (k) => b[k] !== undefined;
    if (!partial || has('name')) { data.name = text(b.name, 80); if (!data.name) throw new BadRequest('Enter the employee name.'); }
    if (!partial || has('joinDate')) { if (!isYmd(b.joinDate)) throw new BadRequest('Enter the joining date.'); data.joinDate = utc(b.joinDate); }
    if (has('leaveDate')) { if (b.leaveDate && !isYmd(b.leaveDate)) throw new BadRequest('Enter a valid leaving date.'); data.leaveDate = b.leaveDate ? utc(b.leaveDate) : null; }
    if (has('designation')) data.designation = text(b.designation, 60);
    if (has('department')) data.department = text(b.department, 60) || null;
    if (has('phone')) data.phone = text(b.phone, 30) || null;
    if (has('email')) data.email = text(b.email, 80) || null;
    if (has('civilId')) data.civilId = text(b.civilId, 30) || null;
    if (has('nationality')) data.nationality = text(b.nationality, 40) || null;
    if (has('isActive')) data.isActive = Boolean(b.isActive);
    if (has('outletId')) {
      if (b.outletId === null || b.outletId === '') data.outletId = null;
      else {
        const outlet = await prisma.outlet.findUnique({ where: { id: Number(b.outletId) || 0 } });
        if (!outlet) throw new BadRequest('Choose a valid outlet.');
        data.outletId = outlet.id;
      }
    }
    if (!partial || has('basicSalary')) data.basicSalary = money(b.basicSalary, 'Basic salary');
    if (has('housingAllowance')) data.housingAllowance = money(b.housingAllowance, 'Housing allowance');
    if (has('transportAllowance')) data.transportAllowance = money(b.transportAllowance, 'Transport allowance');
    if (has('otherAllowance')) data.otherAllowance = money(b.otherAllowance, 'Other allowance');
    if (has('socialSecurityPercent')) {
      const p = round2(Number(b.socialSecurityPercent ?? 0));
      if (!(p >= 0 && p <= 100)) throw new BadRequest('Social security must be from 0 to 100 percent.');
      data.socialSecurityPercent = p;
    }
    if (has('payMethod')) { if (!['BANK', 'CASH'].includes(b.payMethod)) throw new BadRequest('Pay by bank or cash.'); data.payMethod = b.payMethod; }
    if (has('bankName')) data.bankName = text(b.bankName, 60) || null;
    if (has('bankAccount')) data.bankAccount = text(b.bankAccount, 40) || null;
    return data;
  };

  app.get('/api/payroll/employees', readEmployees, route(async (req, res) => {
    const where = {};
    if (req.query.active === '1') where.isActive = true;
    const rows = await prisma.employee.findMany({ where, orderBy: { id: 'asc' } });
    const outlets = new Map((await prisma.outlet.findMany()).map((o) => [o.id, o.name]));
    const withPay = seesPay(req);
    res.json(rows.map((e) => ({ ...employeeJson(e, withPay), outlet: outlets.get(e.outletId) || '' })));
  }));

  app.post('/api/payroll/employees', needs('employees.edit'), route(async (req, res) => {
    const data = await employeeData(req.body || {});
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.employee.create({ data: { ...data, code: `NEW-${Date.now()}-${Math.floor(Math.random() * 1e6)}` } });
      return tx.employee.update({ where: { id: row.id }, data: { code: `EMP-${String(row.id).padStart(4, '0')}` } });
    });
    await audit(prisma, req, { action: 'EMPLOYEE_CREATED', entity: 'Employee', entityId: created.id, details: { name: created.name } });
    res.status(201).json(employeeJson(created, true));
  }));

  app.put('/api/payroll/employees/:id', needs('employees.edit'), route(async (req, res) => {
    const id = Number(req.params.id) || 0;
    const row = await prisma.employee.findUnique({ where: { id } });
    if (!row) throw new BadRequest('Employee not found.');
    const data = await employeeData(req.body || {}, { partial: true });
    const salaryChanged = PAY_FIELDS.some((k) => data[k] !== undefined && String(data[k]) !== String(row[k] ?? ''));
    const updated = await prisma.employee.update({ where: { id }, data });
    await audit(prisma, req, { action: salaryChanged ? 'EMPLOYEE_PAY_CHANGED' : 'EMPLOYEE_UPDATED', entity: 'Employee', entityId: id, details: { name: updated.name } });
    res.json(employeeJson(updated, true));
  }));

  // ============ Attendance and leave ============
  const attJson = (r) => ({ id: r.id, employeeId: r.employeeId, date: day(r.date), status: r.status, leaveType: r.leaveType || '', overtimeHours: num(r.overtimeHours), lateMinutes: r.lateMinutes || 0, note: r.note || '' });
  const monthRecords = async (month) => {
    const { start, end } = monthRange(month);
    return prisma.attendanceRecord.findMany({ where: { date: { gte: utc(start), lte: utc(end) } } });
  };
  // A month whose salary run is approved or paid is locked.
  const lockedRun = (month) => prisma.salaryRun.findFirst({ where: { month, status: { in: ['APPROVED', 'PAID'] } } });

  app.get('/api/payroll/attendance', needs('attendance.view'), route(async (req, res) => {
    const month = monthOr400(String(req.query.month || ''));
    const [records, employees, locked] = await Promise.all([monthRecords(month), prisma.employee.findMany({ orderBy: { id: 'asc' } }), lockedRun(month)]);
    const { start, end } = monthRange(month);
    const active = employees.filter((e) => day(e.joinDate) <= end && (!e.leaveDate || day(e.leaveDate) >= start));
    res.json({
      month, locked: Boolean(locked),
      employees: active.map((e) => {
        const mine = records.filter((r) => r.employeeId === e.id);
        return { id: e.id, code: e.code, name: e.name, designation: e.designation || '', isActive: e.isActive, summary: summarizeAttendance(mine), records: mine.map(attJson) };
      }),
    });
  }));

  // Mark a day for several people at once. status "CLEAR" removes the mark.
  app.post('/api/payroll/attendance', needs('attendance.mark'), route(async (req, res) => {
    const b = req.body || {};
    if (!isYmd(b.date)) throw new BadRequest('Choose a date.');
    if (b.date > new Date().toISOString().slice(0, 10)) throw new BadRequest('You cannot mark a day that has not come yet.');
    const month = b.date.slice(0, 7);
    if (await lockedRun(month)) throw new BadRequest('Salary for this month is already approved. Attendance is locked.');
    const entries = Array.isArray(b.entries) ? b.entries.slice(0, 500) : [];
    if (entries.length === 0) throw new BadRequest('Choose at least one employee.');
    let saved = 0;
    await prisma.$transaction(async (tx) => {
      for (const en of entries) {
        const employeeId = Number(en.employeeId) || 0;
        const emp = await tx.employee.findUnique({ where: { id: employeeId } });
        if (!emp) throw new BadRequest('An employee no longer exists.');
        if (b.date < day(emp.joinDate)) throw new BadRequest(`${emp.name} had not joined on ${b.date}.`);
        const existing = await tx.attendanceRecord.findFirst({ where: { employeeId, date: utc(b.date) } });
        if (en.status === 'CLEAR') { if (existing) await tx.attendanceRecord.delete({ where: { id: existing.id } }); continue; }
        if (!ATTENDANCE_STATUSES.includes(en.status)) throw new BadRequest('Choose a valid attendance status.');
        if (en.status === 'LEAVE' && !LEAVE_TYPES.includes(en.leaveType)) throw new BadRequest(`Choose the leave type for ${emp.name}.`);
        const overtimeHours = round2(Number(en.overtimeHours ?? 0));
        const lateMinutes = Math.round(Number(en.lateMinutes ?? 0));
        if (!(overtimeHours >= 0 && overtimeHours <= 16)) throw new BadRequest('Overtime must be from 0 to 16 hours.');
        if (!(lateMinutes >= 0 && lateMinutes <= 600)) throw new BadRequest('Late minutes must be from 0 to 600.');
        const data = {
          status: en.status, leaveType: en.status === 'LEAVE' ? en.leaveType : null, overtimeHours: ['PRESENT', 'HALF_DAY', 'WEEKLY_OFF', 'HOLIDAY'].includes(en.status) ? overtimeHours : 0,
          lateMinutes: ['PRESENT', 'HALF_DAY'].includes(en.status) ? lateMinutes : 0, note: text(en.note, 200) || null, username: req.user?.username ?? null, updatedAt: new Date(),
        };
        if (existing) await tx.attendanceRecord.update({ where: { id: existing.id }, data });
        else await tx.attendanceRecord.create({ data: { employeeId, date: utc(b.date), ...data } });
        saved += 1;
      }
    });
    await audit(prisma, req, { action: 'ATTENDANCE_MARKED', entity: 'AttendanceRecord', details: { date: b.date, people: entries.length } });
    res.json({ saved, cleared: entries.length - saved });
  }));

  // ============ Salary runs and payslips ============
  const slipJson = (p) => ({
    id: p.id, runId: p.runId, employeeId: p.employeeId, code: p.code, name: p.name, designation: p.designation || '', department: p.department || '',
    presentDays: num(p.presentDays), absentDays: num(p.absentDays), halfDays: num(p.halfDays), paidLeaveDays: num(p.paidLeaveDays), unpaidLeaveDays: num(p.unpaidLeaveDays), overtimeHours: num(p.overtimeHours),
    basic: num(p.basic), housing: num(p.housing), transport: num(p.transport), otherAllowance: num(p.otherAllowance), overtimePay: num(p.overtimePay), bonus: num(p.bonus), otherEarnings: num(p.otherEarnings), gross: num(p.gross),
    absenceDeduction: num(p.absenceDeduction), socialSecurity: num(p.socialSecurity), advanceDeduction: num(p.advanceDeduction), otherDeduction: num(p.otherDeduction),
    deductions: round3(num(p.absenceDeduction) + num(p.socialSecurity) + num(p.advanceDeduction) + num(p.otherDeduction)), netPay: num(p.netPay), negative: num(p.netPay) < 0, note: p.note || '',
  });
  const runJson = (r, slips) => ({
    id: r.id, number: `SAL-${r.month.replace('-', '')}-${String(r.id).padStart(3, '0')}`, month: r.month, status: r.status, employeeCount: r.employeeCount,
    totalGross: num(r.totalGross), totalDeductions: num(r.totalDeductions), totalNet: num(r.totalNet), payMethod: r.payMethod || '', paidDate: day(r.paidDate), note: r.note || '',
    username: r.username || '', approvedBy: r.approvedBy || '', paidBy: r.paidBy || '', createdAt: r.createdAt, approvedAt: r.approvedAt || null, paidAt: r.paidAt || null,
    ...(slips ? { payslips: slips.map(slipJson) } : {}),
  });
  const loadRun = async (id) => {
    const run = await prisma.salaryRun.findUnique({ where: { id }, include: { payslips: true } });
    if (!run) throw new BadRequest('Salary run not found.');
    return run;
  };
  const slipData = (emp, calc, note) => ({
    code: emp.code, name: emp.name, designation: emp.designation || '', department: emp.department || null,
    presentDays: calc.presentDays, absentDays: calc.absentDays, halfDays: calc.halfDays, paidLeaveDays: calc.paidLeaveDays, unpaidLeaveDays: calc.unpaidLeaveDays, overtimeHours: calc.overtimeHours,
    basic: calc.basic, housing: calc.housing, transport: calc.transport, otherAllowance: calc.otherAllowance, overtimePay: calc.overtimePay, bonus: calc.bonus, otherEarnings: calc.otherEarnings, gross: calc.gross,
    absenceDeduction: calc.absenceDeduction, socialSecurity: calc.socialSecurity, advanceDeduction: calc.advanceDeduction, otherDeduction: calc.otherDeduction, netPay: calc.netPay, ...(note !== undefined ? { note } : {}),
  });
  const saveTotals = async (tx, runId) => {
    const slips = await tx.payslip.findMany({ where: { runId } });
    const t = runTotals(slips.map(slipJson));
    await tx.salaryRun.update({ where: { id: runId }, data: { employeeCount: t.employeeCount, totalGross: t.gross, totalDeductions: t.deductions, totalNet: t.net } });
  };
  // Attendance counts plus the days the person was not yet (or no longer) employed.
  const summaryFor = (e, records, month) => ({ ...summarizeAttendance(records.filter((r) => r.employeeId === e.id)), outsideDays: daysOutsideEmployment(day(e.joinDate), day(e.leaveDate), month) });

  // Who is on the payroll for a month: joined by the month's end, and not left before its start. Inactive staff who left later are included.
  const payrollStaff = async (month) => {
    const { start, end } = monthRange(month);
    const all = await prisma.employee.findMany({ orderBy: { id: 'asc' } });
    return all.filter((e) => day(e.joinDate) <= end && (e.leaveDate ? day(e.leaveDate) >= start : e.isActive));
  };

  app.get('/api/payroll/runs', needsAny('salary.view', 'payslips.view', 'payroll_posting.view'), route(async (req, res) => {
    const rows = await prisma.salaryRun.findMany({ orderBy: { id: 'desc' }, take: 60 });
    res.json(rows.map((r) => runJson(r)));
  }));

  app.get('/api/payroll/runs/:id', needsAny('salary.view', 'payslips.view', 'payroll_posting.view'), route(async (req, res) => {
    const run = await loadRun(Number(req.params.id) || 0);
    const warnings = run.status === 'DRAFT' ? await draftWarnings(run) : [];
    res.json({ ...runJson(run, run.payslips.sort((a, b) => a.id - b.id)), warnings });
  }));

  // Things a person should look at before approving.
  const draftWarnings = async (run) => {
    const { days } = monthRange(run.month);
    const records = await monthRecords(run.month);
    const out = [];
    for (const p of run.payslips) {
      const marked = records.filter((r) => r.employeeId === p.employeeId).length;
      if (marked < days) out.push({ employeeId: p.employeeId, name: p.name, kind: 'UNMARKED', days: days - marked });
      if (num(p.netPay) < 0) out.push({ employeeId: p.employeeId, name: p.name, kind: 'NEGATIVE', days: 0 });
    }
    return out;
  };

  app.post('/api/payroll/runs', needs('salary.process'), route(async (req, res) => {
    const month = monthOr400(String((req.body || {}).month || ''));
    if (month > new Date().toISOString().slice(0, 7)) throw new BadRequest('You cannot run salary for a month that has not started.');
    if (await prisma.salaryRun.findFirst({ where: { month, status: { in: ['DRAFT', 'APPROVED', 'PAID'] } } })) throw new BadRequest(`There is already a salary run for ${month}. Cancel it first to start again.`);
    const staff = await payrollStaff(month);
    if (staff.length === 0) throw new BadRequest('There are no employees to pay for this month.');
    const records = await monthRecords(month);
    const created = await prisma.$transaction(async (tx) => {
      const run = await tx.salaryRun.create({ data: { month, status: 'DRAFT', note: text((req.body || {}).note, 300) || null, username: req.user?.username ?? null } });
      for (const e of staff) {
        const calc = calcPayslip(e, summaryFor(e, records, month));
        await tx.payslip.create({ data: { runId: run.id, employeeId: e.id, ...slipData(e, calc) } });
      }
      await saveTotals(tx, run.id);
      return run;
    });
    await audit(prisma, req, { action: 'SALARY_RUN_CREATED', entity: 'SalaryRun', entityId: created.id, details: { month, employees: staff.length } });
    const run = await loadRun(created.id);
    res.status(201).json({ ...runJson(run, run.payslips), warnings: await draftWarnings(run) });
  }));

  // Reads attendance and employee pay again; typed bonus / deductions stay.
  app.post('/api/payroll/runs/:id/recalculate', needs('salary.process'), route(async (req, res) => {
    const run = await loadRun(Number(req.params.id) || 0);
    if (run.status !== 'DRAFT') throw new BadRequest('Only a draft salary run can be recalculated.');
    const staff = await payrollStaff(run.month);
    const records = await monthRecords(run.month);
    await prisma.$transaction(async (tx) => {
      for (const e of staff) {
        const old = run.payslips.find((p) => p.employeeId === e.id);
        const calc = calcPayslip(e, summaryFor(e, records, run.month), old || {});
        if (old) await tx.payslip.update({ where: { id: old.id }, data: slipData(e, calc) });
        else await tx.payslip.create({ data: { runId: run.id, employeeId: e.id, ...slipData(e, calc) } });
      }
      for (const old of run.payslips) if (!staff.some((e) => e.id === old.employeeId)) await tx.payslip.delete({ where: { id: old.id } });
      await saveTotals(tx, run.id);
    });
    const fresh = await loadRun(run.id);
    res.json({ ...runJson(fresh, fresh.payslips), warnings: await draftWarnings(fresh) });
  }));

  // Type a bonus, advance recovery or other deduction on one payslip while the run is a draft.
  app.put('/api/payroll/runs/:id/payslips/:slipId', needs('salary.process'), route(async (req, res) => {
    const run = await loadRun(Number(req.params.id) || 0);
    if (run.status !== 'DRAFT') throw new BadRequest('Only a draft salary run can be changed.');
    const slip = run.payslips.find((p) => p.id === Number(req.params.slipId));
    if (!slip) throw new BadRequest('Payslip not found.');
    const b = req.body || {};
    const emp = await prisma.employee.findUnique({ where: { id: slip.employeeId } });
    const records = await monthRecords(run.month);
    const adjust = {
      bonus: b.bonus !== undefined ? money(b.bonus, 'Bonus', 100000) : num(slip.bonus), otherEarnings: b.otherEarnings !== undefined ? money(b.otherEarnings, 'Other earnings', 100000) : num(slip.otherEarnings),
      advanceDeduction: b.advanceDeduction !== undefined ? money(b.advanceDeduction, 'Advance recovery', 100000) : num(slip.advanceDeduction),
      otherDeduction: b.otherDeduction !== undefined ? money(b.otherDeduction, 'Other deduction', 100000) : num(slip.otherDeduction),
    };
    const calc = calcPayslip(emp, summaryFor(emp, records, run.month), adjust);
    await prisma.$transaction(async (tx) => {
      await tx.payslip.update({ where: { id: slip.id }, data: slipData(emp, calc, b.note !== undefined ? text(b.note, 200) || null : undefined) });
      await saveTotals(tx, run.id);
    });
    const fresh = await loadRun(run.id);
    res.json({ ...runJson(fresh, fresh.payslips), warnings: await draftWarnings(fresh) });
  }));

  app.post('/api/payroll/runs/:id/approve', needs('salary.approve'), route(async (req, res) => {
    const run = await loadRun(Number(req.params.id) || 0);
    if (run.status !== 'DRAFT') throw new BadRequest('Only a draft salary run can be approved.');
    if (run.payslips.length === 0) throw new BadRequest('This run has no payslips.');
    const negative = run.payslips.filter((p) => num(p.netPay) < 0);
    if (negative.length) throw new BadRequest(`Net pay is below zero for ${negative.map((p) => p.name).join(', ')}. Lower their deductions first.`);
    await prisma.salaryRun.update({ where: { id: run.id }, data: { status: 'APPROVED', approvedBy: req.user?.username ?? null, approvedAt: new Date() } });
    await audit(prisma, req, { action: 'SALARY_RUN_APPROVED', entity: 'SalaryRun', entityId: run.id, details: { month: run.month, net: num(run.totalNet) } });
    const fresh = await loadRun(run.id);
    res.json(runJson(fresh, fresh.payslips));
  }));

  app.post('/api/payroll/runs/:id/pay', needs('salary.pay'), route(async (req, res) => {
    const run = await loadRun(Number(req.params.id) || 0);
    if (run.status !== 'APPROVED') throw new BadRequest('Only an approved salary run can be marked as paid.');
    const b = req.body || {};
    if (!['BANK', 'CASH'].includes(b.payMethod)) throw new BadRequest('Choose bank or cash.');
    if (!isYmd(b.paidDate)) throw new BadRequest('Enter the payment date.');
    await prisma.salaryRun.update({ where: { id: run.id }, data: { status: 'PAID', payMethod: b.payMethod, paidDate: utc(b.paidDate), paidBy: req.user?.username ?? null, paidAt: new Date() } });
    await audit(prisma, req, { action: 'SALARY_RUN_PAID', entity: 'SalaryRun', entityId: run.id, details: { month: run.month, net: num(run.totalNet), method: b.payMethod } });
    const fresh = await loadRun(run.id);
    res.json(runJson(fresh, fresh.payslips));
  }));

  app.post('/api/payroll/runs/:id/cancel', needs('salary.process'), route(async (req, res) => {
    const run = await loadRun(Number(req.params.id) || 0);
    if (!['DRAFT', 'APPROVED'].includes(run.status)) throw new BadRequest('A paid or cancelled salary run cannot be cancelled.');
    if (await prisma.payrollPosting.findFirst({ where: { runId: run.id } })) throw new BadRequest('This run was already sent to Finance and cannot be cancelled.');
    await prisma.salaryRun.update({ where: { id: run.id }, data: { status: 'CANCELLED' } });
    await audit(prisma, req, { action: 'SALARY_RUN_CANCELLED', entity: 'SalaryRun', entityId: run.id, details: { month: run.month } });
    res.json(runJson(await loadRun(run.id)));
  }));

  // ---- payslips (approved or paid runs only) ----
  app.get('/api/payroll/payslips', needs('payslips.view'), route(async (req, res) => {
    const runs = (await prisma.salaryRun.findMany({ where: { status: { in: ['APPROVED', 'PAID'] } }, orderBy: { id: 'desc' }, take: 60 }));
    const month = req.query.month ? monthOr400(String(req.query.month)) : null;
    const chosen = runs.filter((r) => !month || r.month === month);
    const out = [];
    for (const r of chosen) {
      const slips = await prisma.payslip.findMany({ where: { runId: r.id } });
      for (const p of slips.sort((a, b) => a.id - b.id)) out.push({ ...slipJson(p), month: r.month, runStatus: r.status, paidDate: day(r.paidDate), payMethod: r.payMethod || '' });
    }
    res.json(out);
  }));

  // ---- posting to Finance ----
  const postingJson = (p) => ({ id: p.id, runId: p.runId, kind: p.kind, status: p.status, total: num(p.total), lines: p.lines, username: p.username || '', createdAt: p.createdAt });
  app.get('/api/payroll/postings', needs('payroll_posting.view'), route(async (req, res) => {
    const runs = await prisma.salaryRun.findMany({ where: { status: { in: ['APPROVED', 'PAID'] } }, orderBy: { id: 'desc' }, take: 60 });
    const out = [];
    for (const r of runs) {
      const posted = await prisma.payrollPosting.findMany({ where: { runId: r.id } });
      const slips = await prisma.payslip.findMany({ where: { runId: r.id } });
      const totals = runTotals(slips.map(slipJson));
      const kinds = [['ACCRUAL', true], ['PAYMENT', r.status === 'PAID']];
      for (const [kind, ready] of kinds) {
        const done = posted.find((p) => p.kind === kind);
        out.push({
          runId: r.id, number: runJson(r).number, month: r.month, kind, ready, status: done ? 'POSTED' : ready ? 'PENDING' : 'WAITING',
          total: kind === 'ACCRUAL' ? round3(totals.gross - totals.absence) : totals.net, lines: done ? done.lines : postingLines(kind, totals, r.payMethod || 'BANK'), postedBy: done?.username || '', postedAt: done?.createdAt || null,
        });
      }
    }
    res.json(out);
  }));

  app.post('/api/payroll/runs/:id/post', needs('payroll_posting.post'), route(async (req, res) => {
    const run = await loadRun(Number(req.params.id) || 0);
    const kind = (req.body || {}).kind;
    if (!['ACCRUAL', 'PAYMENT'].includes(kind)) throw new BadRequest('Choose which entry to send.');
    if (!['APPROVED', 'PAID'].includes(run.status)) throw new BadRequest('Only an approved salary run can be sent to Finance.');
    if (kind === 'PAYMENT' && run.status !== 'PAID') throw new BadRequest('Mark the salary as paid before sending the payment entry.');
    if (kind === 'PAYMENT' && !(await prisma.payrollPosting.findFirst({ where: { runId: run.id, kind: 'ACCRUAL' } }))) throw new BadRequest('Send the salary expense entry first.');
    if (await prisma.payrollPosting.findFirst({ where: { runId: run.id, kind } })) throw new BadRequest('This entry was already sent.');
    const totals = runTotals(run.payslips.map(slipJson));
    const lines = postingLines(kind, totals, run.payMethod || 'BANK');
    if (!isBalanced(lines)) throw new BadRequest('The entry does not balance. Recalculate the salary run.');
    const total = lines.reduce((s, l) => s + l.debit, 0);
    const row = await prisma.payrollPosting.create({ data: { runId: run.id, kind, status: 'POSTED', total: round3(total), lines, username: req.user?.username ?? null } });
    await audit(prisma, req, { action: 'PAYROLL_POSTED', entity: 'SalaryRun', entityId: run.id, details: { month: run.month, kind, total: round3(total) } });
    res.status(201).json(postingJson(row));
  }));
}
