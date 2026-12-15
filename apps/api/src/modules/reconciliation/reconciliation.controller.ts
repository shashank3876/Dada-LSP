import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { ReconciliationService } from './reconciliation.service';
import { ResolveExceptionDto, UploadRemittanceDto } from '../../common/dto/request-dtos';
import { PaginationQuery } from '../../common/pagination';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Payroll Deduction Reconciliation')
@Controller('reconciliation')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ReconciliationController {
  constructor(private readonly service: ReconciliationService) {}

  @Get('remittances')
  @ApiOperation({ summary: 'List remittances and UTR confirmations (paginated & sortable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | remittedAmountPaise | remittedAt | status' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'List of employer remittances' })
  getRemittances(@CurrentUser() user: any, @Query() query?: PaginationQuery) {
    const orgId = user.role.startsWith('HR_') ? user.organizationId : undefined;
    return this.service.getRemittances(orgId, query);
  }

  @Get('exceptions')
  @ApiOperation({ summary: 'List all open and resolved reconciliation exceptions (paginated & sortable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | resolvedAt | status | exceptionType' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'List of reconciliation exceptions' })
  getExceptions(@CurrentUser() user: any, @Query() query?: PaginationQuery) {
    const orgId = user?.role?.startsWith('HR_') ? user.organizationId : undefined;
    return this.service.getExceptions(orgId, query);
  }

  @Post('upload-remittance')
  @ApiOperation({ summary: 'Upload employer remittance information with UTR (Tenant Scoped)' })
  @ApiCreatedResponse({ description: 'Remittance recorded and reconciled' })
  uploadRemittance(
    @CurrentUser() user: any,
    @Body() body: UploadRemittanceDto,
  ) {
    return this.service.uploadRemittance(body, user);
  }

  @Post('exceptions/:id/resolve')
  @ApiOperation({ summary: 'Resolve a reconciliation exception' })
  @ApiParam({ name: 'id', description: 'ReconciliationException UUID' })
  @ApiCreatedResponse({ description: 'Exception marked resolved' })
  resolveException(@Param('id') id: string, @Body() body: ResolveExceptionDto) {
    return this.service.resolveException(id, body.notes);
  }
}
