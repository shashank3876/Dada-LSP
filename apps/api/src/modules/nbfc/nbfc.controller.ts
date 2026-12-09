import { Controller, Get, Post, Body, Headers, Param, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiHeader } from '@nestjs/swagger';
import { NbfcService } from './nbfc.service';
import { NbfcWebhookPayloadDto, SimulateNbfcActionDto } from '../../common/dto/request-dtos';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@dada/contracts';
import { IncredResidenceType, IncredWebhookPayload } from './providers/incred.types';

@ApiTags('NBFC Partners & Webhooks')
@Controller('nbfc')
export class NbfcController {
  constructor(private readonly service: NbfcService) {}

  @Get('partners')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List partner NBFC configurations' })
  @ApiOkResponse({ description: 'Configured partner NBFCs' })
  getPartners() {
    return this.service.getPartners();
  }

  @Post('webhook')
  @ApiOperation({ summary: 'Signed Webhook receiver from partner NBFCs' })
  @ApiHeader({ name: 'x-nbfc-signature', required: false, description: 'HMAC-SHA256 webhook signature' })
  @ApiCreatedResponse({ description: 'Webhook processed or ignored via idempotency' })
  handleWebhook(@Body() payload: NbfcWebhookPayloadDto, @Headers('x-nbfc-signature') signature?: string) {
    return this.service.processWebhook(payload, signature);
  }

  @Post('webhooks/incred')
  @ApiOperation({ summary: 'InCred PL_OMNI Application Events Webhook receiver (v3.2)' })
  @ApiHeader({ name: 'x-incred-webhook-token', required: false, description: 'Optional shared webhook token (fallback for non-whitelisted manual tests)' })
  @ApiCreatedResponse({ description: 'InCred webhook event processed or ignored via idempotency' })
  handleIncredWebhook(
    @Body() payload: IncredWebhookPayload,
    @Req() req: Request,
    @Headers('x-incred-webhook-token') tokenHeader?: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const forwardedFor = req.headers['x-forwarded-for'];
    const rawForwarded = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
    const clientIp =
      (rawForwarded ? rawForwarded.split(',')[0].trim() : undefined) ||
      req.ip ||
      req.socket?.remoteAddress;

    return this.service.processIncredWebhook(
      payload,
      tokenHeader || authHeader,
      undefined,
      clientIp,
    );
  }

  @Post('incred/applications/:applicationId/submit')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a PAYROLL_LOAN application through InCred Offer API Journey (v3.2)' })
  @ApiCreatedResponse({ description: 'InCred offer journey result with optional SSO login link' })
  submitToIncred(
    @Param('applicationId') applicationId: string,
    @Body()
    body: {
      unmaskedPan: string;
      pincode?: string;
      residenceType?: IncredResidenceType;
      bureauConsentGranted: boolean;
      bureauConsentAt?: string;
      skipDedupe?: boolean;
    },
  ) {
    return this.service.submitToIncred(applicationId, body);
  }

  @Get('incred/applications/:applicationId/login-link')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate a fresh 180-second InCred Web Journey SSO login link' })
  @ApiOkResponse({ description: 'InCred direct web journey URL and TTL' })
  getIncredLoginLink(@Param('applicationId') applicationId: string) {
    return this.service.getIncredLoginLink(applicationId);
  }

  @Post('simulate-action')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    UserRole.DADA_ADMIN,
    UserRole.DADA_SUPER_ADMIN,
    UserRole.DADA_OPERATIONS,
    UserRole.NBFC_ADMIN,
    UserRole.NBFC_UNDERWRITER,
    UserRole.NBFC_OPERATIONS,
    UserRole.NBFC_NODAL,
    'NBFC_PARTNER',
  )
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Simulate partner NBFC underwriting action (Demo only)' })
  @ApiCreatedResponse({ description: 'Simulated NBFC action processed' })
  simulateAction(@Body() body: SimulateNbfcActionDto) {
    return this.service.simulateAction(body);
  }
}
