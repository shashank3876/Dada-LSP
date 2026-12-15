import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiQuery, ApiParam } from '@nestjs/swagger';
import { SalaryService } from './salary.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationQuery } from '../../common/pagination';

@ApiTags('Salary')
@Controller('salary')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SalaryController {
  constructor(private readonly service: SalaryService) {}

  @Get()
  @ApiOperation({ summary: 'List salary records (Tenant Scoped, paginated & sortable)' })
  @ApiQuery({ name: 'month', required: false, type: Number })
  @ApiQuery({ name: 'year', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | updatedAt | monthlyNetPaise | monthlyGrossPaise | year | month' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Monthly salary ledger' })
  findAll(
    @CurrentUser() user: any,
    @Query('month') month?: string,
    @Query('year') year?: string,
    @Query() query?: PaginationQuery,
  ) {
    return this.service.findAll(user, month ? Number(month) : 11, year ? Number(year) : 2026, query);
  }

  @Get('employee/:employeeId')
  @ApiOperation({ summary: 'Get salary records for specific employee (Tenant Scoped, paginated & sortable)' })
  @ApiParam({ name: 'employeeId', description: 'Employee UUID' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'year | month | monthlyNetPaise | monthlyGrossPaise | createdAt' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Employee salary records' })
  findByEmployee(
    @Param('employeeId') employeeId: string,
    @CurrentUser() user: any,
    @Query() query?: PaginationQuery,
  ) {
    return this.service.findByEmployee(employeeId, user, query);
  }
}
