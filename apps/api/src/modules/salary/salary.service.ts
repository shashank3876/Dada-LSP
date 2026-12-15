import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { PaginationQuery, parsePagination, formatPaginatedResult } from '../../common/pagination';

@Injectable()
export class SalaryService {
  constructor(private prisma: PrismaService) {}

  async findAll(user: any, month = 11, year = 2026, query?: PaginationQuery) {
    const where: any = { month, year };
    if (user.role === 'EMPLOYEE') {
      where.employeeId = user.employeeId;
    } else if (user.role.startsWith('HR_')) {
      where.employee = { organizationId: user.organizationId };
    }

    const parsed = parsePagination(query, {
      allowedSortFields: [
        'createdAt',
        'updatedAt',
        'monthlyNetPaise',
        'monthlyGrossPaise',
        'year',
        'month',
      ],
      defaultSortBy: 'monthlyNetPaise',
      defaultSortOrder: 'desc',
    });

    const [rows, total] = await Promise.all([
      this.prisma.salaryRecord.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              firstName: true,
              lastName: true,
              department: true,
              designation: true,
            },
          },
        },
        orderBy: parsed.orderBy,
        ...(parsed.isPaginated ? { skip: parsed.skip, take: parsed.take } : {}),
      }),
      parsed.isPaginated ? this.prisma.salaryRecord.count({ where }) : Promise.resolve(0),
    ]);

    return formatPaginatedResult(rows, parsed.isPaginated ? total : rows.length, parsed);
  }

  async findByEmployee(employeeId: string, user: any, query?: PaginationQuery) {
    if (user.role === 'EMPLOYEE' && employeeId !== user.employeeId) {
      throw new ForbiddenException('Access denied: You can only view your own salary records.');
    }

    if (user.role.startsWith('HR_')) {
      const emp = await this.prisma.employee.findUnique({
        where: { id: employeeId },
        select: { organizationId: true },
      });
      if (!emp || emp.organizationId !== user.organizationId) {
        throw new ForbiddenException('Access denied: Employee belongs to another organization.');
      }
    }

    const where = { employeeId };
    const parsed = parsePagination(query, {
      allowedSortFields: ['year', 'month', 'monthlyNetPaise', 'monthlyGrossPaise', 'createdAt'],
      defaultSortBy: 'year',
      defaultSortOrder: 'desc',
    });

    const orderBy = query?.sortBy
      ? parsed.orderBy
      : [{ year: parsed.sortOrder }, { month: parsed.sortOrder }];

    const [rows, total] = await Promise.all([
      this.prisma.salaryRecord.findMany({
        where,
        orderBy,
        ...(parsed.isPaginated ? { skip: parsed.skip, take: parsed.take } : {}),
      }),
      parsed.isPaginated ? this.prisma.salaryRecord.count({ where }) : Promise.resolve(0),
    ]);

    return formatPaginatedResult(rows, parsed.isPaginated ? total : rows.length, parsed);
  }
}
