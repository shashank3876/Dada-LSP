import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { BreController } from './bre.controller';
import { BreService } from './bre.service';

@Module({
  controllers: [BreController],
  providers: [BreService, PrismaService],
  exports: [BreService],
})
export class BreModule {}
