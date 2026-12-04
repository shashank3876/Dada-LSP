import { Controller, Get, Post, Body, Headers, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiHeader } from '@nestjs/swagger';
import { NbfcService } from './nbfc.service';
import { NbfcWebhookPayloadDto, SimulateNbfcActionDto } from '../../common/dto/request-dtos';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@dada/contracts';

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
