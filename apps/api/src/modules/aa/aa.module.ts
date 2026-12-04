import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { AccountAggregatorController } from './aa.controller';
import { AccountAggregatorService } from './aa.service';

@Module({
  controllers: [AccountAggregatorController],
  providers: [AccountAggregatorService, PrismaService],
  exports: [AccountAggregatorService],
})
export class AccountAggregatorModule {}
