import { Global, Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { GupshupWhatsappAdapter } from './providers/gupshup-whatsapp.adapter';
import { PrismaService } from '../../common/prisma.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, GupshupWhatsappAdapter, PrismaService],
  exports: [NotificationsService, GupshupWhatsappAdapter],
})
export class NotificationsModule {}
