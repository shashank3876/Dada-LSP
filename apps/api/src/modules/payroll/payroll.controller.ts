import { Controller, Get, Post, Param, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { PayrollService } from './payroll.service';
import { GeneratePayrollBatchDto } from '../../common/dto/request-dtos';
import { PaginationQuery } from '../../common/pagination';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Corporate Payroll Batches')
@Controller('payroll')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PayrollController {
  constructor(private readonly service: PayrollService) {}

  @Get('batches')
  @ApiOperation({ summary: 'List payroll deduction batches (paginated & sortable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | batchNumber | year | month | totalDuePaise | status' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'List of payroll batches' })
  getBatches(@CurrentUser() user: any, @Query() query?: PaginationQuery) {
    const orgId = user.role.startsWith('HR_') ? user.organizationId : undefined;
    return this.service.getBatches(orgId, query);
  }

  @Get('batches/:id')
  @ApiOperation({ summary: 'Get details of specific batch with items (Tenant Scoped)' })
  @ApiParam({ name: 'id', description: 'PayrollBatch UUID' })
  @ApiOkResponse({ description: 'Payroll batch details' })
  getBatchById(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.getBatchById(id, user);
  }

  @Post('batches/generate')
  @ApiOperation({ summary: 'Generate new payroll deduction batch at cutoff (Tenant Scoped)' })
  @ApiCreatedResponse({ description: 'Generated payroll batch' })
  generateBatch(@CurrentUser() user: any, @Body() body: GeneratePayrollBatchDto) {
    // Multi-tenant check: HR cannot generate for other organizations
    const orgId = user.role.startsWith('HR_') ? user.organizationId : (body.organizationId || user.organizationId);
    return this.service.generateBatch(orgId, body.month || 11, body.year || 2026, user);
  }

  @Get('batches/:id/export')
  @ApiOperation({ summary: 'Export batch deduction ledger to CSV (Tenant Scoped)' })
  @ApiParam({ name: 'id', description: 'PayrollBatch UUID' })
  @ApiOkResponse({ description: 'CSV export payload' })
  exportBatchCsv(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.getBatchById(id, user).then((batch) => {
      const headers = 'Employee Code,Employee Name,Department,Product Type,Loan Account No,Due Amount (INR)\n';
      const rows = batch.items
        .map(
          (item) =>
            `"${item.employee.employeeCode}","${item.employee.firstName} ${item.employee.lastName}","${item.employee.department}","${item.productType}","${item.loan.loanAccountNumber}",${item.dueAmountPaise / 100}`,
        )
        .join('\n');

      return {
        fileName: `Deductions_${batch.batchNumber}.csv`,
        csvData: headers + rows,
      };
    });
  }
}
