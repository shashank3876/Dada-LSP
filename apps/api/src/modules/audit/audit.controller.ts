import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiQuery } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationQuery } from '../../common/pagination';
import { UserRole } from '@dada/contracts';

@ApiTags('Audit Trail')
@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  UserRole.HR_ADMIN,
  UserRole.HR_OPERATOR,
  UserRole.DADA_ADMIN,
  UserRole.DADA_SUPER_ADMIN,
  UserRole.DADA_OPERATIONS,
  UserRole.NBFC_ADMIN,
  UserRole.NBFC_UNDERWRITER,
  UserRole.NBFC_OPERATIONS,
  UserRole.NBFC_NODAL,
)
@ApiBearerAuth()
export class AuditController {
  constructor(private readonly service: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'View immutable audit events (RBAC & tenant scoped, paginated & sortable)' })
  @ApiQuery({ name: 'organizationId', required: false, type: String })
  @ApiQuery({ name: 'resourceType', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | action | resourceType' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Audit trail events' })
  findAll(
    @CurrentUser() user: any,
    @Query('organizationId') organizationId?: string,
    @Query('resourceType') resourceType?: string,
    @Query() query?: PaginationQuery,
  ) {
    const scopedOrgId = user.role.startsWith('HR_') ? user.organizationId : organizationId;
    return this.service.findAll(scopedOrgId, query, resourceType);
  }
}
