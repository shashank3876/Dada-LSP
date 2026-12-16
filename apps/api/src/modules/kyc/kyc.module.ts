import { Module } from '@nestjs/common';
import { KycController } from './kyc.controller';
import { KycService } from './kyc.service';
import { PrismaService } from '../../common/prisma.service';
import { KycVaultService } from './vault/kyc-vault.service';
import { SandboxKycAdapter } from './providers/sandbox-kyc.adapter';
import { SetuKycAdapter } from './providers/setu-kyc.adapter';
import { KarzaKycAdapter } from './providers/karza-kyc.adapter';
import { MeriPehchaanDigiLockerAdapter } from './providers/meripehchaan-digilocker.adapter';
import { DigioKycAdapter } from './providers/digio-kyc.adapter';
import { KycProviderRouterService } from './providers/kyc-provider-router.service';

@Module({
  controllers: [KycController],
  providers: [
    KycService,
    KycVaultService,
    SandboxKycAdapter,
    SetuKycAdapter,
    KarzaKycAdapter,
    MeriPehchaanDigiLockerAdapter,
    DigioKycAdapter,
    KycProviderRouterService,
    PrismaService,
  ],
  exports: [KycService, KycVaultService],
})
export class KycModule {}
