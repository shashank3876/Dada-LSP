import { Controller, Get, Param, Query, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiQuery, ApiParam } from '@nestjs/swagger';
import { LoanApplicationsService } from './loan-applications.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ApplicationStatus, ProductType } from '@dada/contracts';
import { TransitionApplicationStatusDto } from '../../common/dto/request-dtos';
import { PaginationQuery } from '../../common/pagination';

@ApiTags('Loan Applications')
@Controller('loan-applications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class LoanApplicationsController {
  constructor(private readonly service: LoanApplicationsService) {}

  @Get()
  @ApiOperation({ summary: 'List loan applications with tenant and role filtering (paginated & sortable)' })
  @ApiQuery({ name: 'productType', required: false, enum: ProductType })
  @ApiQuery({ name: 'status', required: false, enum: ApplicationStatus })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiQuery({ name: 'organizationId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | updatedAt | requestedAmountPaise | approvedAmountPaise | status | applicationNumber' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Filtered list of loan applications' })
  findAll(
    @CurrentUser() user: any,
    @Query('productType') productType?: string,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
    @Query('organizationId') organizationId?: string,
    @Query() query?: PaginationQuery,
  ) {
    return this.service.findAll({ organizationId, employeeId, productType, status, ...query }, user);
  }

  @Get('my-loans')
  @ApiOperation({ summary: 'Get active loans and repayment schedules for current employee (paginated & sortable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | disbursedAt | principalPaise | outstandingPaise | status' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Active employee loans and schedules' })
  getMyLoans(@CurrentUser() user: any, @Query() query?: PaginationQuery) {
    return this.service.findEmployeeLoans(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get application details and status stepper (Tenant Scoped)' })
  @ApiParam({ name: 'id', description: 'LoanApplication UUID' })
  @ApiOkResponse({ description: 'Loan application details and KFS terms' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.findOne(id, user);
  }

  @Post(':id/transition')
  @ApiOperation({ summary: 'Transition application state (Validated State Machine)' })
  @ApiParam({ name: 'id', description: 'LoanApplication UUID' })
  @ApiCreatedResponse({ description: 'Transitioned loan application' })
  transition(
    @Param('id') id: string,
    @Body() body: TransitionApplicationStatusDto,
    @CurrentUser() user: any,
  ) {
    return this.service.transitionStatus(id, body.toStatus, user, body.remarks);
  }
}
