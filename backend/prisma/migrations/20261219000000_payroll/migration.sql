-- Payroll: employees, attendance and leave, salary runs, payslips, and entries waiting for Finance.

CREATE TABLE "Employee" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL DEFAULT '',
    "department" TEXT,
    "outletId" INTEGER,
    "phone" TEXT,
    "email" TEXT,
    "civilId" TEXT,
    "nationality" TEXT,
    "joinDate" TIMESTAMP(3) NOT NULL,
    "leaveDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "basicSalary" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "housingAllowance" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "transportAllowance" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "otherAllowance" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "socialSecurityPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "payMethod" TEXT NOT NULL DEFAULT 'BANK',
    "bankName" TEXT,
    "bankAccount" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AttendanceRecord" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "leaveType" TEXT,
    "overtimeHours" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "lateMinutes" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "username" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SalaryRun" (
    "id" SERIAL NOT NULL,
    "month" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "employeeCount" INTEGER NOT NULL DEFAULT 0,
    "totalGross" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "totalDeductions" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "totalNet" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "payMethod" TEXT,
    "paidDate" TIMESTAMP(3),
    "note" TEXT,
    "username" TEXT,
    "approvedBy" TEXT,
    "paidBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "SalaryRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payslip" (
    "id" SERIAL NOT NULL,
    "runId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL DEFAULT '',
    "department" TEXT,
    "presentDays" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "absentDays" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "halfDays" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "paidLeaveDays" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "unpaidLeaveDays" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "overtimeHours" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "basic" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "housing" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "transport" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "otherAllowance" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "overtimePay" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "bonus" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "otherEarnings" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "gross" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "absenceDeduction" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "socialSecurity" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "advanceDeduction" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "otherDeduction" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "netPay" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "note" TEXT,

    CONSTRAINT "Payslip_pkey" PRIMARY KEY ("id")
);

-- kind: ACCRUAL (run approved) or PAYMENT (run paid). One of each per run. lines is the balanced debit / credit list.
CREATE TABLE "PayrollPosting" (
    "id" SERIAL NOT NULL,
    "runId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'POSTED',
    "total" DECIMAL(14,3) NOT NULL,
    "lines" JSONB NOT NULL,
    "username" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollPosting_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Employee_code_key" ON "Employee"("code");
CREATE INDEX "Employee_isActive_idx" ON "Employee"("isActive");
CREATE UNIQUE INDEX "AttendanceRecord_employeeId_date_key" ON "AttendanceRecord"("employeeId", "date");
CREATE INDEX "AttendanceRecord_date_idx" ON "AttendanceRecord"("date");
CREATE INDEX "SalaryRun_month_idx" ON "SalaryRun"("month");
CREATE UNIQUE INDEX "Payslip_runId_employeeId_key" ON "Payslip"("runId", "employeeId");
CREATE UNIQUE INDEX "PayrollPosting_runId_kind_key" ON "PayrollPosting"("runId", "kind");

ALTER TABLE "Employee" ADD CONSTRAINT "Employee_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SalaryRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PayrollPosting" ADD CONSTRAINT "PayrollPosting_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SalaryRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
