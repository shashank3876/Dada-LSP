import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from '../../common/dto/request-dtos';
import { PaginationQuery } from '../../common/pagination';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@dada/contracts';

@ApiTags('Organizations')
@Controller('organizations')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class OrganizationsController {
  constructor(private readonly service: OrganizationsService) {}

  @Get()
  @Roles(UserRole.DADA_ADMIN, UserRole.DADA_OPERATIONS, UserRole.DADA_SUPER_ADMIN)
  @ApiOperation({ summary: 'List all corporate organizations (Admin only, paginated & sortable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | name | code | isActive' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'List of onboarded corporate organizations' })
  findAll(@Query() query?: PaginationQuery) {
    return this.service.findAll(query);
  }

  @Post()
  @Roles(UserRole.DADA_ADMIN, UserRole.DADA_SUPER_ADMIN)
  @ApiOperation({ summary: 'Onboard a new corporate organization (Admin only)' })
  @ApiCreatedResponse({ description: 'Organization onboarded with default lending policy' })
  create(@Body() body: CreateOrganizationDto) {
    return this.service.create(body);
  }

  @Get(':id')
  @Roles(UserRole.DADA_ADMIN, UserRole.HR_ADMIN, UserRole.HR_OPERATOR)
  @ApiOperation({ summary: 'Get details of a specific organization' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiOkResponse({ description: 'Organization details' })
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
}
