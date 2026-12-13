import { Module } from '@nestjs/common';
import { HrmsService } from './hrms.service';
import { HrmsController } from './hrms.controller';
import { KnitHrmsAdapter } from './providers/knit-hrms.adapter';
import { PrismaService } from '../../common/prisma.service';

@Module({
  controllers: [HrmsController],
  providers: [HrmsService, KnitHrmsAdapter, PrismaService],
  exports: [HrmsService, KnitHrmsAdapter],
})
export class HrmsModule {}
