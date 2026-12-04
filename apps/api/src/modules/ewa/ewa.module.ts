import { Module } from '@nestjs/common';
import { EwaService } from './ewa.service';
import { EwaController } from './ewa.controller';
import { EligibilityModule } from '../eligibility/eligibility.module';
import { BreModule } from '../bre/bre.module';
import { PrismaService } from '../../common/prisma.service';

@Module({
  imports: [EligibilityModule, BreModule],
  controllers: [EwaController],
  providers: [EwaService, PrismaService],
  exports: [EwaService],
})
export class EwaModule {}
