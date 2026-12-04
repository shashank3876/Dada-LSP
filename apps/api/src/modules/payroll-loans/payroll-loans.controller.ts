import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiCreatedResponse } from '@nestjs/swagger';
import { PayrollLoansService } from './payroll-loans.service';
import { ApplyPayrollLoanDto, CalculateEmiDto } from '../../common/dto/request-dtos';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Corporate Payroll Loans')
@Controller('payroll-loans')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PayrollLoansController {
  constructor(private readonly service: PayrollLoansService) {}

  @Post('calculate-emi')
  @ApiOperation({ summary: 'Calculate reducing balance EMI' })
  @ApiCreatedResponse({ description: 'EMI calculation breakdown in paise' })
  calculateEmi(@Body() body: CalculateEmiDto) {
    return this.service.calculateEmi(body);
  }

  @Post('apply')
  @ApiOperation({ summary: 'Submit payroll personal loan application' })
  @ApiCreatedResponse({ description: 'Payroll loan application submitted' })
  apply(
    @CurrentUser() user: any,
    @Body() body: ApplyPayrollLoanDto,
  ) {
    // Multi-tenant security: Employees can only submit for themselves
    let targetEmployeeId = user.employeeId;
    if (user.role.startsWith('HR_') || user.role.startsWith('DADA_')) {
      targetEmployeeId = body.employeeId || user.employeeId;
    }
    return this.service.apply(targetEmployeeId, body, user);
  }
}
