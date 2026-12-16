import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { PaginationQuery, parsePagination, formatPaginatedResult } from '../../common/pagination';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async findAll(organizationId?: string, query?: PaginationQuery, resourceType?: string) {
    const where: any = {};
    if (organizationId) where.organizationId = organizationId;
    if (resourceType) where.resourceType = resourceType;
    const parsed = parsePagination(query, {
      allowedSortFields: ['createdAt', 'action', 'resourceType'],
      defaultSortBy: 'createdAt',
      defaultSortOrder: 'desc',
      defaultLimit: 50,
    });

    const [rows, total] = await Promise.all([
      this.prisma.auditEvent.findMany({
        where,
        include: {
          user: { select: { fullName: true, email: true, role: true } },
          organization: { select: { name: true, code: true } },
        },
        orderBy: parsed.orderBy,
        skip: parsed.isPaginated ? parsed.skip : 0,
        take: parsed.isPaginated ? parsed.take : 50,
      }),
      parsed.isPaginated ? this.prisma.auditEvent.count({ where }) : Promise.resolve(0),
    ]);

    return formatPaginatedResult(rows, parsed.isPaginated ? total : rows.length, parsed);
  }
}
