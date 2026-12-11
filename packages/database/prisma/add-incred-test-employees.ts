import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const PASSWORD = 'DadaTest@2026';

const newEmployees = [
  {
    code: 'TC-3201',
    firstName: 'Aarav',
    lastName: 'Mehta',
    email: 'aarav.m@techcorp.in',
    phone: '+919820055101',
    dob: '1992-05-14',
    gender: 'M',
    pincode: '400001',
    department: 'Engineering',
    designation: 'Senior Software Engineer',
    netMonthlyInr: 75000,
    grossMonthlyInr: 90000,
    panMasked: 'EEXXXXX3H',
  },
  {
    code: 'TC-3202',
    firstName: 'Neha',
    lastName: 'Kapoor',
    email: 'neha.k@techcorp.in',
    phone: '+919820055102',
    dob: '1994-09-22',
    gender: 'F',
    pincode: '560001',
    department: 'Product',
    designation: 'Product Manager',
    netMonthlyInr: 95000,
    grossMonthlyInr: 115000,
    panMasked: 'EEXXXXX6H',
  },
  {
    code: 'TC-3203',
    firstName: 'Rohan',
    lastName: 'Deshmukh',
    email: 'rohan.d@techcorp.in',
    phone: '+919820055103',
    dob: '1991-11-08',
    gender: 'M',
    pincode: '411001',
    department: 'Finance',
    designation: 'Senior Analyst',
    netMonthlyInr: 60000,
    grossMonthlyInr: 72000,
    panMasked: 'EEXXXXX3H',
  },
  {
    code: 'TC-3204',
    firstName: 'Kavya',
    lastName: 'Iyer',
    email: 'kavya.i@techcorp.in',
    phone: '+919820055104',
    dob: '1995-03-19',
    gender: 'F',
    pincode: '600001',
    department: 'Design',
    designation: 'Lead UX Designer',
    netMonthlyInr: 82000,
    grossMonthlyInr: 98000,
    panMasked: 'EEXXXXX4H',
  },
  {
    code: 'TC-3205',
    firstName: 'Vikram',
    lastName: 'Joshi',
    email: 'vikram.j@techcorp.in',
    phone: '+919820055105',
    dob: '1996-07-30',
    gender: 'M',
    pincode: '400001',
    department: 'Operations',
    designation: 'Operations Associate (InCred Reject Test <15k)',
    netMonthlyInr: 12000,
    grossMonthlyInr: 14000,
    panMasked: 'EEXXXXX2H',
  },
];

async function main() {
  const org = await prisma.organization.findFirst({ where: { code: 'TECHCORP' } });
  if (!org) throw new Error('TECHCORP organization not found in database.');

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  // Seed last 3 months of salary records (including current month)
  const salaryMonths: Array<{ year: number; month: number }> = [];
  for (let offset = 0; offset < 3; offset++) {
    const d = new Date(currentYear, currentMonth - 1 - offset, 1);
    salaryMonths.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }

  for (const p of newEmployees) {
    const emp = await prisma.employee.upsert({
      where: { officialEmail: p.email },
      update: {
        pincode: p.pincode,
        employmentStatus: 'CONFIRMED',
      },
      create: {
        organizationId: org.id,
        employeeCode: p.code,
        firstName: p.firstName,
        lastName: p.lastName,
        officialEmail: p.email,
        mobileNumber: p.phone,
        panNumberMasked: p.panMasked,
        aadhaarMasked: 'XXXX-XXXX-8899',
        dateOfBirth: p.dob,
        gender: p.gender,
        pincode: p.pincode,
        residenceType: 'RENTED_SELF_ALONE',
        department: p.department,
        designation: p.designation,
        dateOfJoining: new Date('2023-06-01'),
        employmentStatus: 'CONFIRMED',
      },
    });

    const existingUser = await prisma.user.findUnique({ where: { email: p.email } });
    if (!existingUser) {
      await prisma.user.create({
        data: {
          email: p.email,
          fullName: `${p.firstName} ${p.lastName}`,
          phoneNumber: p.phone,
          passwordHash,
          role: 'EMPLOYEE',
          organizationId: org.id,
          employeeId: emp.id,
          isActive: true,
        },
      });
    }

    if (!(await prisma.employmentRecord.findFirst({ where: { employeeId: emp.id } }))) {
      await prisma.employmentRecord.create({
        data: {
          employeeId: emp.id,
          designation: p.designation,
          department: p.department,
          startDate: new Date('2023-06-01'),
          isCurrent: true,
        },
      });
    }

    if (!(await prisma.bankAccount.findFirst({ where: { employeeId: emp.id } }))) {
      await prisma.bankAccount.create({
        data: {
          employeeId: emp.id,
          accountNumber: `XXXX-XXXX-${p.code.slice(-4)}`,
          ifscCode: 'HDFC0000123',
          bankName: 'HDFC Bank Ltd',
          branchName: 'Mumbai Main',
          accountType: 'SALARY',
          isSalaryAccount: true,
          isPennyDropVerified: true,
          beneficiaryName: `${p.firstName} ${p.lastName}`,
        },
      });
    }

    for (const sm of salaryMonths) {
      const grossPaise = p.grossMonthlyInr * 100;
      const netPaise = p.netMonthlyInr * 100;
      const basicPaise = Math.round(grossPaise * 0.5);
      const hraPaise = Math.round(grossPaise * 0.25);
      const allowancesPaise = grossPaise - basicPaise - hraPaise;
      const pfPaise = Math.min(180000, Math.round(basicPaise * 0.12));
      const taxPaise = Math.max(0, grossPaise - netPaise - pfPaise);

      await prisma.salaryRecord.upsert({
        where: {
          employeeId_year_month: { employeeId: emp.id, year: sm.year, month: sm.month },
        },
        update: {
          monthlyGrossPaise: grossPaise,
          monthlyNetPaise: netPaise,
        },
        create: {
          employeeId: emp.id,
          year: sm.year,
          month: sm.month,
          monthlyGrossPaise: grossPaise,
          monthlyNetPaise: netPaise,
          basicPayPaise: basicPaise,
          hraPaise,
          allowancesPaise,
          pfDeductionPaise: pfPaise,
          taxDeductionPaise: taxPaise,
          otherDeductionsPaise: 0,
        },
      });
    }

    await prisma.attendanceRecord.upsert({
      where: {
        employeeId_year_month: { employeeId: emp.id, year: currentYear, month: currentMonth },
      },
      update: {},
      create: {
        employeeId: emp.id,
        year: currentYear,
        month: currentMonth,
        totalPayableDays: 30,
        daysPresent: 11,
        paidLeaveDays: 0,
        lossOfPayDays: 0,
        totalApprovedWorkedDays: 11,
        isFinalized: false,
      },
    });

    const existingKyc = await prisma.kYCRecord.findFirst({ where: { employeeId: emp.id } });
    if (!existingKyc) {
      await prisma.kYCRecord.createMany({
        data: [
          {
            employeeId: emp.id,
            documentType: 'PAN',
            status: 'VERIFIED',
            verifiedAt: new Date(),
            documentNumber: p.panMasked,
          },
          {
            employeeId: emp.id,
            documentType: 'AADHAAR',
            status: 'VERIFIED',
            verifiedAt: new Date(),
            documentNumber: 'XXXX-XXXX-8899',
          },
        ],
      });
    }

    console.log(`✅ Created/Ready: ${p.code} | ${p.firstName} ${p.lastName} | ${p.email} | Net ₹${p.netMonthlyInr}/mo`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
