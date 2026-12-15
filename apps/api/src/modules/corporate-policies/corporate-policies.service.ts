import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { PaginationQuery, parsePagination, formatPaginatedResult } from '../../common/pagination';

@Injectable()
export class CorporatePoliciesService {
  constructor(private prisma: PrismaService) {}

  async findByOrganization(organizationId: string) {
    const policy = await this.prisma.corporatePolicy.findFirst({
      where: { organizationId, isActive: true },
      include: { organization: true },
    });
    if (!policy) throw new NotFoundException('Corporate policy not configured');
    return policy;
  }

  async findAll(query?: PaginationQuery) {
    const parsed = parsePagination(query, {
      allowedSortFields: [
        'createdAt',
        'updatedAt',
        'maxEwaPercentage',
        'annualInterestRatePercent',
        'isActive',
      ],
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
    });

    const [rows, total] = await Promise.all([
      this.prisma.corporatePolicy.findMany({
        include: { organization: true },
        orderBy: parsed.orderBy,
        ...(parsed.isPaginated ? { skip: parsed.skip, take: parsed.take } : {}),
      }),
      parsed.isPaginated ? this.prisma.corporatePolicy.count() : Promise.resolve(0),
    ]);

    return formatPaginatedResult(rows, parsed.isPaginated ? total : rows.length, parsed);
  }

  async updatePolicy(organizationId: string, data: any) {
    const existing = await this.prisma.corporatePolicy.findFirst({
      where: { organizationId },
    });
    if (existing) {
      return this.prisma.corporatePolicy.update({
        where: { id: existing.id },
        data,
      });
    }
    return this.prisma.corporatePolicy.create({
      data: { ...data, organizationId },
    });
  }
}
