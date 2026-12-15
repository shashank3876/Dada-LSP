import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { EmployeesService } from './employees.service';
import { BatchImportEmployeesDto } from '../../common/dto/request-dtos';
import { PaginationQuery } from '../../common/pagination';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@dada/contracts';

@ApiTags('Employees')
@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class EmployeesController {
  constructor(private readonly service: EmployeesService) {}

  @Get()
  @ApiOperation({ summary: 'List employees for organization or all (tenant isolated, paginated & sortable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | firstName | lastName | employeeCode | department | dateOfJoining | employmentStatus' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Employee directory' })
  findAll(@CurrentUser() user: any, @Query() query: PaginationQuery) {
    return this.service.findAll(user, query);
  }

  @Post('import')
  @Roles(UserRole.HR_ADMIN, UserRole.HR_OPERATOR, UserRole.DADA_ADMIN, UserRole.DADA_SUPER_ADMIN)
  @ApiOperation({ summary: 'Batch import employees with validation and rejected-row reporting (tenant isolated)' })
  @ApiCreatedResponse({ description: 'Batch import summary with valid and rejected rows' })
  importEmployees(@Body() body: BatchImportEmployeesDto, @CurrentUser() user: any) {
    return this.service.importEmployees(user, body.employees);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get employee details with masked PII (tenant isolated)' })
  @ApiParam({ name: 'id', description: 'Employee UUID' })
  @ApiOkResponse({ description: 'Employee details with masked PII' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.findOne(id, user);
  }
}
