import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const org = await prisma.organization.findFirst({ where: { code: 'TECHCORP' } });
  if (!org) throw new Error('TECHCORP organization not found. Run db:seed first.');

  const emp = await prisma.employee.upsert({
    where: { officialEmail: 'dadatest@yopmail.com' },
    update: {},
    create: {
      organizationId: org.id,
      employeeCode: 'TC-2001',
      firstName: 'Dada',
      lastName: 'Test',
      officialEmail: 'dadatest@yopmail.com',
      mobileNumber: '+919820012001',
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
  const hasBank = await prisma.bankAccount.findFirst({ where: { employeeId: emp.id } });
  if (!hasBank) {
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
        beneficiaryName: 'Dada Test',
      },
    });
  }
  console.log('Employee ready:', emp.employeeCode, emp.officialEmail, 'org TECHCORP');
}

main().finally(() => prisma.$disconnect());
