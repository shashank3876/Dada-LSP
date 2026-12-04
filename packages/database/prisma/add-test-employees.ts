import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const PASSWORD = 'DadaTest@2026';

const people = [
  { code: 'TC-3101', first: 'Dada', last: 'Tester One', email: 'dadatest1@yopmail.com', phone: '+919820012002' },
  { code: 'TC-3102', first: 'Dada', last: 'Tester Two', email: 'dadatest2@yopmail.com', phone: '+919820012003' },
  { code: 'TC-3103', first: 'Dada', last: 'Tester Three', email: 'dadatest3@yopmail.com', phone: '+919820012004' },
];

async function main() {
  const org = await prisma.organization.findFirst({ where: { code: 'TECHCORP' } });
  if (!org) throw new Error('TECHCORP not found');
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  for (const p of people) {
    const emp = await prisma.employee.upsert({
      where: { officialEmail: p.email },
      update: {},
      create: {
        organizationId: org.id,
        employeeCode: p.code,
        firstName: p.first,
        lastName: p.last,
        officialEmail: p.email,
        mobileNumber: p.phone,
        panNumberMasked: 'ABXXXXX4F',
        aadhaarMasked: 'XXXX-XXXX-5566',
        dateOfBirth: '1993-01-15',
        gender: 'MALE',
        department: 'Engineering',
        designation: 'Software Engineer',
        dateOfJoining: new Date('2023-04-01'),
        employmentStatus: 'CONFIRMED',
      },
    });
    if (!(await prisma.user.findUnique({ where: { email: p.email } }))) {
      await prisma.user.create({
        data: {
          email: p.email,
          fullName: `${p.first} ${p.last}`,
          phoneNumber: p.phone,
          passwordHash,
          role: 'EMPLOYEE',
          organizationId: org.id,
          employeeId: emp.id,
          isActive: true,
        },
      });
    }
    if (!(await prisma.bankAccount.findFirst({ where: { employeeId: emp.id } }))) {
      await prisma.bankAccount.create({
        data: {
          employeeId: emp.id,
          accountNumber: 'XXXX-XXXX-4589',
          ifscCode: 'HDFC0000123',
          bankName: 'HDFC Bank Ltd',
          branchName: 'Kanjurmarg Mumbai',
          accountType: 'SALARY',
          isSalaryAccount: true,
          isPennyDropVerified: true,
          beneficiaryName: `${p.first} ${p.last}`,
        },
      });
    }
    console.log('Ready:', p.code, p.email);
  }
}

main().finally(() => prisma.$disconnect());
