import { Controller, Get, Post, Body, Headers, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiHeader,
} from '@nestjs/swagger';
import { HrmsService } from './hrms.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '@dada/contracts';

@ApiTags('HRMS Integration (Knit SDK)')
@Controller('hrms')
export class HrmsController {
  constructor(private readonly service: HrmsService) {}

  @Get('status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(UserRole.HR_ADMIN, UserRole.HR_OPERATOR, UserRole.DADA_ADMIN, UserRole.DADA_SUPER_ADMIN)
  @ApiOperation({ summary: 'Get Knit HRMS connector configuration and live sync status (Tenant Scoped)' })
  @ApiOkResponse({ description: 'HRMS connector status' })
  getStatus(@CurrentUser() user: any) {
    return this.service.getStatus(user.organizationId);
  }

  @Post('knit/auth-session')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(UserRole.HR_ADMIN, UserRole.DADA_ADMIN, UserRole.DADA_SUPER_ADMIN)
  @ApiOperation({ summary: 'Generate a Knit Embedded Auth session token for HR portal onboarding' })
  @ApiCreatedResponse({ description: 'Knit authSessionToken generated' })
  createKnitAuthSession(@CurrentUser() user: any) {
    return this.service.createKnitAuthSession(user.organizationId, user);
  }

  @Post('knit/connect')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(UserRole.HR_ADMIN, UserRole.DADA_ADMIN, UserRole.DADA_SUPER_ADMIN)
  @ApiOperation({ summary: 'Persist Knit integrationId returned by <knit-auth> onFinish and queue initial sync' })
  @ApiCreatedResponse({ description: 'Knit HRMS integration connected and sync queued' })
  completeKnitConnection(
    @CurrentUser() user: any,
    @Body() body: { integrationId: string; appName?: string; category?: string },
  ) {
    return this.service.completeKnitConnection(user.organizationId, user, body);
  }

  @Post('sync')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(UserRole.HR_ADMIN, UserRole.HR_OPERATOR, UserRole.DADA_ADMIN, UserRole.DADA_SUPER_ADMIN)
  @ApiOperation({ summary: 'Trigger on-demand Knit HRIS & payroll synchronization' })
  @ApiCreatedResponse({ description: 'HRMS synchronization result' })
  triggerSync(@CurrentUser() user: any) {
    return this.service.triggerSync(user.organizationId, user);
  }

  @Post('knit/webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Knit Unified HRIS & Payroll webhook receiver (HMAC-SHA256 verified, HTTP 200)' })
  @ApiHeader({ name: 'x-knit-signature', required: false, description: 'Base64URL HMAC-SHA256 signature from Knit' })
  @ApiHeader({ name: 'x-knit-integration-id', required: false, description: 'Knit Integration ID' })
  @ApiOkResponse({ description: 'Knit webhook processed (HTTP 200)' })
  handleKnitWebhook(
    @Body() payload: any,
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-knit-signature') signature?: string,
    @Headers('x-knit-integration-id') integrationId?: string,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : undefined;
    return this.service.processKnitWebhook(payload, signature, rawBody, integrationId);
  }
}
