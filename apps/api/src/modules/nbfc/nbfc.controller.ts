import { Controller, Get, Post, Body, Headers, Param, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiBody,
  ApiQuery,
} from '@nestjs/swagger';
import { NbfcService } from './nbfc.service';
import { PaginationQuery } from '../../common/pagination';
import {
  NbfcWebhookPayloadDto,
  SimulateNbfcActionDto,
  IncredSubmitDto,
  IncredWebhookPayloadDto,
} from '../../common/dto/request-dtos';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@dada/contracts';
import { IncredResidenceType, IncredWebhookPayload } from './providers/incred.types';

@ApiTags('NBFC Partners & Webhooks')
@Controller('nbfc')
export class NbfcController {
  constructor(private readonly service: NbfcService) {}

  @Get('partners')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List partner NBFC configurations (paginated & sortable)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'createdAt | name | code | isActive' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiOkResponse({ description: 'Configured partner NBFCs' })
  getPartners(@Query() query?: PaginationQuery) {
    return this.service.getPartners(query);
  }

  @Post('webhook')
  @ApiOperation({ summary: 'Signed Webhook receiver from partner NBFCs' })
  @ApiHeader({ name: 'x-nbfc-signature', required: false, description: 'HMAC-SHA256 webhook signature' })
  @ApiCreatedResponse({ description: 'Webhook processed or ignored via idempotency' })
  handleWebhook(@Body() payload: NbfcWebhookPayloadDto, @Headers('x-nbfc-signature') signature?: string) {
    if (process.env.NBFC_WEBHOOK_ASYNC === 'true') {
      return this.service.ingestWebhookAsync(payload, signature);
    }
    return this.service.processWebhook(payload, signature);
  }

  @Post('webhooks/incred')
  @ApiOperation({ summary: 'InCred PL_OMNI Application Events Webhook receiver (v3.2)' })
  @ApiHeader({ name: 'x-incred-webhook-token', required: false, description: 'Optional shared webhook token (fallback for non-whitelisted manual tests)' })
  @ApiBody({ type: IncredWebhookPayloadDto })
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

    if (process.env.NBFC_WEBHOOK_ASYNC === 'true') {
      return this.service.ingestIncredWebhookAsync(
        payload,
        tokenHeader || authHeader,
        undefined,
        clientIp,
      );
    }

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
  @ApiBody({ type: IncredSubmitDto })
  @ApiCreatedResponse({ description: 'InCred offer journey result with optional SSO login link' })
  submitToIncred(
    @Param('applicationId') applicationId: string,
    @Body() body: IncredSubmitDto,
    @CurrentUser() user: any,
  ) {
    return this.service.submitToIncred(
      applicationId,
      {
        ...body,
        residenceType: body.residenceType as IncredResidenceType | undefined,
      },
      user,
    );
  }

  @Post('incred/applications/:applicationId/submit-async')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enqueue a PAYROLL_LOAN application for durable async InCred Offer API processing' })
  @ApiBody({ type: IncredSubmitDto })
  @ApiCreatedResponse({ description: 'InCred background job enqueued' })
  submitToIncredAsync(
    @Param('applicationId') applicationId: string,
    @Body() body: IncredSubmitDto,
    @CurrentUser() user: any,
  ) {
    return this.service.enqueueIncredSubmit(
      applicationId,
      {
        ...body,
        residenceType: body.residenceType as IncredResidenceType | undefined,
      },
      user,
    );
  }

  @Get('incred/applications/:applicationId/status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get live InCred application and background queue status' })
  @ApiOkResponse({ description: 'Current InCred application & job status' })
  getIncredStatus(@Param('applicationId') applicationId: string, @CurrentUser() user: any) {
    return this.service.getIncredSubmitStatus(applicationId, user);
  }

  @Get('incred/applications/:applicationId/login-link')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate a fresh 180-second InCred Web Journey SSO login link' })
  @ApiOkResponse({ description: 'InCred direct web journey URL and TTL' })
  getIncredLoginLink(@Param('applicationId') applicationId: string, @CurrentUser() user: any) {
    return this.service.getIncredLoginLink(applicationId, user);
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
