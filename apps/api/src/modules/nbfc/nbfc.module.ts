import { Module } from '@nestjs/common';
import { NbfcService } from './nbfc.service';
import { NbfcController } from './nbfc.controller';
import { PrismaService } from '../../common/prisma.service';
import { IncredNbfcAdapter } from './providers/incred-nbfc.adapter';

@Module({
  controllers: [NbfcController],
  providers: [NbfcService, IncredNbfcAdapter, PrismaService],
  exports: [NbfcService, IncredNbfcAdapter],
})
export class NbfcModule {}
