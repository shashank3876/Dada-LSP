import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ErrorResponseDto } from '../../common/dto/swagger-responses.dto';
import { AccountAggregatorService } from './aa.service';
import {
  AaWebhookPayloadDto,
  AccountAggregatorSessionResponseDto,
  InitAaSessionDto,
  SimulateAaAnalysisDto,
} from './dto/aa.dto';

@ApiTags('Account Aggregator (Cashflow)')
@Controller('aa')
export class AccountAggregatorController {
  constructor(private readonly service: AccountAggregatorService) {}

  @Post('sessions/init')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Initiate RBI Account Aggregator (Setu AA / Finvu) consent session',
    description:
      'Replaces FinBox BankConnect by creating a direct RBI Account Aggregator FIP consent request for trailing 6-month deposit statement analysis (used for Corporate Payroll Loans).',
  })
  @ApiCreatedResponse({
    description: 'AA consent session created with redirect webviewUrl',
    type: AccountAggregatorSessionResponseDto,
  })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  initSession(@CurrentUser() user: any, @Body() body: InitAaSessionDto) {
    return this.service.initConsentSession(body.employeeId || user.employeeId, body);
  }

  @Get('sessions/latest')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get latest RBI Account Aggregator cashflow session for employee',
  })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiOkResponse({ type: AccountAggregatorSessionResponseDto })
  getLatest(@CurrentUser() user: any, @Query('employeeId') employeeId?: string) {
    return this.service.getLatestSession(employeeId || user.employeeId);
  }

  @Post('webhook')
  @ApiOperation({
    summary: 'Webhook receiver for RBI Account Aggregator consent & FI_READY events',
  })
  @ApiHeader({ name: 'x-aa-signature', required: false, description: 'Detached JWS signature from AA' })
  @ApiCreatedResponse({ type: AccountAggregatorSessionResponseDto })
  handleWebhook(
    @Body() payload: AaWebhookPayloadDto,
    @Headers('x-aa-signature') _signature?: string,
  ) {
    return this.service.processWebhook(payload);
  }

  @Post('sessions/:id/simulate-complete')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '1-Click Sandbox FIP bank statement fetch & cashflow analyzer',
    description:
      'Simulates borrower approving AA consent in Finvu/OneMoney and runs the 6-month salary credit, external EMI, and NACH bounce analyzer.',
  })
  @ApiParam({ name: 'id', description: 'AccountAggregatorSession UUID' })
  @ApiCreatedResponse({ type: AccountAggregatorSessionResponseDto })
  simulateComplete(@Param('id') id: string, @Body() body: SimulateAaAnalysisDto) {
    return this.service.analyzeSessionCashflow(id, body);
  }
}
