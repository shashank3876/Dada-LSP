import { Controller, Get, Post, Body, Param, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiQuery, ApiParam } from '@nestjs/swagger';
import { AttendanceService } from './attendance.service';
import { CorrectAttendanceDto } from '../../common/dto/request-dtos';
import { PaginationQuery } from '../../common/pagination';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@dada/contracts';

@ApiTags('Attendance')
@Controller('attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AttendanceController {
  constructor(private readonly service: AttendanceService) {}

  @Get()
  @ApiOperation({ summary: 'Get monthly attendance ledger (Tenant Scoped, paginated & sortable)' })
  @ApiQuery({ name: 'month', required: false, type: Number })
  @ApiQuery({ name: 'year', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'updatedAt | createdAt | daysPresent | totalApprovedWorkedDays | lossOfPayDays' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Monthly attendance ledger' })
  findAll(
    @CurrentUser() user: any,
    @Query('month') month?: string,
    @Query('year') year?: string,
    @Query() query?: PaginationQuery,
  ) {
    let orgId: string | undefined;
    if (user.role.startsWith('HR_')) {
      orgId = user.organizationId;
    }
    return this.service.findAll(orgId, month ? Number(month) : 11, year ? Number(year) : 2026, query);
  }

  @Post(':employeeId/correction')
  @Roles(UserRole.HR_ADMIN, UserRole.HR_OPERATOR, UserRole.DADA_ADMIN)
  @ApiOperation({ summary: 'Submit attendance correction with automated EWA eligibility recalculation' })
  @ApiParam({ name: 'employeeId', description: 'Employee UUID' })
  @ApiCreatedResponse({ description: 'Attendance corrected and EWA eligibility recalculated' })
  async correctAttendance(
    @Param('employeeId') employeeId: string,
    @Body() body: CorrectAttendanceDto,
    @CurrentUser() user: any,
  ) {
    // If HR user, ensure employee belongs to HR's organization
    if (user.role.startsWith('HR_')) {
      const emp = await this.service.findEmployeeOrg(employeeId);
      if (emp && emp.organizationId !== user.organizationId) {
        throw new ForbiddenException('Access denied: Employee belongs to another organization.');
      }
    }

    return this.service.correctAttendance(employeeId, {
      ...body,
      correctedByUserId: user.id,
    });
  }
}
