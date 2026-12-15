import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ErrorResponseDto } from '../../common/dto/swagger-responses.dto';
import { BreService } from './bre.service';
import { BreEvaluationResponseDto, EvaluateBreRequestDto } from './dto/bre.dto';
import { PaginationQuery } from '../../common/pagination';

@ApiTags('Business Rules Engine (BRE)')
@Controller('bre')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ErrorResponseDto })
export class BreController {
  constructor(private readonly service: BreService) {}

  @Post('evaluate')
  @ApiOperation({
    summary: 'Execute 4-stage In-House BRE evaluation and persist immutable decision trace',
    description:
      'Replaces FinBox BRE by evaluating Stage 1 Knockouts (status, vintage, KYC, Aadhaar-PAN link, bureau cutoff), Stage 2 Identity & Fraud Cross-Match (HRMS vs PAN vs DigiLocker vs Penny-Drop + AA consistency), Stage 3 FOIR/Earned-Wage Affordability in paise, and Stage 4 Risk-Tier Pricing & Multi-NBFC Routing.',
  })
  @ApiCreatedResponse({
    description: 'Deterministic BRE decision and rule-by-rule trace',
    type: BreEvaluationResponseDto,
  })
  evaluate(@CurrentUser() user: any, @Body() body: EvaluateBreRequestDto) {
    return this.service.evaluateForEmployee({
      employeeId: body.employeeId || user.employeeId,
      productType: body.productType,
      requestedAmountPaise: body.requestedAmountPaise,
      creditBureauScore: body.creditBureauScore,
    });
  }

  @Get('decisions')
  @ApiOperation({
    summary: 'List immutable BRE decision audit logs (tenant and role isolated, paginated & sortable)',
  })
  @ApiQuery({ name: 'employeeId', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | outcome | riskTier | requestedAmountPaise' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'BRE decision logs' })
  listDecisions(
    @CurrentUser() user: any,
    @Query('employeeId') employeeId?: string,
    @Query() query?: PaginationQuery,
  ) {
    if (user.role === 'EMPLOYEE') {
      return this.service.listDecisionLogs({ employeeId: user.employeeId, ...query });
    }
    const orgId = user.role.startsWith('HR_') ? user.organizationId : undefined;
    return this.service.listDecisionLogs({ organizationId: orgId, employeeId, ...query });
  }
}
