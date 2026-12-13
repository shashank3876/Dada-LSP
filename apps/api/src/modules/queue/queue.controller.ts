import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@dada/contracts';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { EmptyActionDto } from '../../common/dto/request-dtos';
import { OutboxQueueService } from './outbox-queue.service';

@ApiTags('Queue & Dead-Letter Operations')
@Controller('queue')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DADA_ADMIN, UserRole.DADA_SUPER_ADMIN)
@ApiBearerAuth()
export class QueueController {
  constructor(private readonly outboxQueue: OutboxQueueService) {}

  @Get('health')
  @ApiOperation({ summary: 'Get outbox queue and webhook backlog health metrics' })
  @ApiOkResponse({ description: 'Queue counts by status' })
  getHealth() {
    return this.outboxQueue.getQueueHealth();
  }

  @Post('dead-letter/:eventId/replay')
  @ApiOperation({ summary: 'Re-queue a DEAD_LETTER outbox event for immediate processing' })
  @ApiBody({ type: EmptyActionDto, required: false })
  @ApiOkResponse({ description: 'Outbox event re-queued to PENDING' })
  reprocessDeadLetter(@Param('eventId') eventId: string) {
    return this.outboxQueue.reprocessDeadLetter(eventId);
  }

  @Post('webhooks/:webhookEventId/replay')
  @ApiOperation({ summary: 'Replay a failed or pending NBFC webhook event' })
  @ApiBody({ type: EmptyActionDto, required: false })
  @ApiOkResponse({ description: 'Webhook event replayed' })
  replayWebhook(@Param('webhookEventId') webhookEventId: string) {
    return this.outboxQueue.replayWebhook(webhookEventId);
  }
}
