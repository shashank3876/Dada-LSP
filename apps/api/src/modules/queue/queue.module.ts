import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { OutboxQueueService } from './outbox-queue.service';
import { QueueController } from './queue.controller';

@Global()
@Module({
  controllers: [QueueController],
  providers: [OutboxQueueService, PrismaService],
  exports: [OutboxQueueService],
})
export class QueueModule {}
