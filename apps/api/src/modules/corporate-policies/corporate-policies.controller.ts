import { Controller, Get, Put, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiQuery } from '@nestjs/swagger';
import { CorporatePoliciesService } from './corporate-policies.service';
import { UpdateCorporatePolicyDto } from '../../common/dto/request-dtos';
import { PaginationQuery } from '../../common/pagination';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@dada/contracts';

@ApiTags('Corporate Policies')
@Controller('policies')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CorporatePoliciesController {
  constructor(private readonly service: CorporatePoliciesService) {}

  @Get()
  @ApiOperation({ summary: 'Get current organization lending policies' })
  @ApiQuery({ name: 'organizationId', required: false })
  @ApiOkResponse({ description: 'Active corporate lending policy' })
  findPolicy(@CurrentUser() user: any, @Query('organizationId') organizationId?: string) {
    const targetOrgId =
      user.role?.startsWith('DADA_') && organizationId ? organizationId : user.organizationId;
    return this.service.findByOrganization(targetOrgId);
  }

  @Get('all')
  @Roles(UserRole.DADA_ADMIN, UserRole.DADA_SUPER_ADMIN, UserRole.DADA_OPERATIONS)
  @ApiOperation({ summary: 'List all corporate policies across organizations (Admin only, paginated & sortable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | updatedAt | maxEwaPercentage | annualInterestRatePercent | isActive' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'All corporate policies' })
  findAllPolicies(@Query() query?: PaginationQuery) {
    return this.service.findAll(query);
  }

  @Put()
  @Roles(UserRole.HR_ADMIN, UserRole.DADA_ADMIN)
  @ApiOperation({ summary: 'Update organization lending policies' })
  @ApiQuery({ name: 'organizationId', required: false })
  @ApiOkResponse({ description: 'Updated corporate lending policy' })
  updatePolicy(
    @CurrentUser() user: any,
    @Body() data: UpdateCorporatePolicyDto,
    @Query('organizationId') organizationId?: string,
  ) {
    const targetOrgId =
      user.role?.startsWith('DADA_') && organizationId ? organizationId : user.organizationId;
    return this.service.updatePolicy(targetOrgId, data);
  }
}
