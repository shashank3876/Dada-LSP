import { Injectable, Logger, Optional } from '@nestjs/common';
import { KycProviderPort } from '../ports/kyc-provider.port';
import { SandboxKycAdapter } from './sandbox-kyc.adapter';
import { SetuKycAdapter } from './setu-kyc.adapter';
import { KarzaKycAdapter } from './karza-kyc.adapter';
import { MeriPehchaanDigiLockerAdapter } from './meripehchaan-digilocker.adapter';
import { DigioKycAdapter } from './digio-kyc.adapter';

/**
 * Multi-TSP Router with automatic circuit-breaker failover.
 * - Mode `sandbox` (default): Uses SandboxKycAdapter with zero external API calls.
 * - Mode `live`: Executes KYC_PROVIDER_PRIMARY (`setu` | `karza` | `digio` | `meripehchaan`) and automatically
 *   fails over to KYC_PROVIDER_FALLBACK on upstream 5xx/timeout errors.
 * - Direct DigiLocker (`DIGILOCKER_MODE=live` or `meripehchaan`): Routes `DIGILOCKER_INIT` &
 *   `DIGILOCKER_EXCHANGE` directly to Government MeriPehchaan OAuth 2.0 + PKCE even while other
 *   KYC steps remain in sandbox.
 * - Direct Digio BAV (`DIGIO_MODE=live` & `DIGIO_BAV_ENABLED!=false`): Routes `IMPS_PENNY_DROP` &
 *   `REVERSE_PENNY_DROP` directly to Digio with automatic failover.
 */
@Injectable()
export class KycProviderRouterService {
  private readonly logger = new Logger(KycProviderRouterService.name);

  constructor(
    private readonly sandboxAdapter: SandboxKycAdapter,
    private readonly setuAdapter: SetuKycAdapter,
    private readonly karzaAdapter: KarzaKycAdapter,
    @Optional() private readonly meriPehchaanAdapter?: MeriPehchaanDigiLockerAdapter,
    @Optional() private readonly digioAdapter?: DigioKycAdapter,
  ) {}

  get isSandboxMode(): boolean {
    return (process.env.KYC_PROVIDER_MODE || 'sandbox').toLowerCase() !== 'live';
  }

  get isDirectDigiLockerEnabled(): boolean {
    const mode = (process.env.DIGILOCKER_MODE || '').toLowerCase();
    return (
      (mode === 'live' || mode === 'meripehchaan') &&
      Boolean(process.env.DIGILOCKER_CLIENT_ID) &&
      Boolean(process.env.DIGILOCKER_CLIENT_SECRET)
    );
  }

  get isDigioBavEnabled(): boolean {
    const mode = (process.env.DIGIO_MODE || '').toLowerCase();
    const bavEnabled = (process.env.DIGIO_BAV_ENABLED || 'true').toLowerCase() !== 'false';
    return (
      bavEnabled &&
      mode === 'live' &&
      Boolean(process.env.DIGIO_CLIENT_ID) &&
      Boolean(process.env.DIGIO_CLIENT_SECRET)
    );
  }

  private resolveAdapter(name?: string): KycProviderPort {
    switch ((name || 'setu').toLowerCase()) {
      case 'karza':
        return this.karzaAdapter;
      case 'digio':
        return this.digioAdapter || this.setuAdapter;
      case 'meripehchaan':
      case 'digilocker':
        return this.meriPehchaanAdapter || this.setuAdapter;
      case 'setu':
        return this.setuAdapter;
      default:
        return this.sandboxAdapter;
    }
  }

  async executeWithFailover<T>(
    operationName: string,
    fn: (provider: KycProviderPort) => Promise<T>,
  ): Promise<T> {
    if (
      (operationName === 'DIGILOCKER_INIT' || operationName === 'DIGILOCKER_EXCHANGE') &&
      this.isDirectDigiLockerEnabled &&
      this.meriPehchaanAdapter
    ) {
      return fn(this.meriPehchaanAdapter);
    }

    if (
      (operationName === 'IMPS_PENNY_DROP' || operationName === 'REVERSE_PENNY_DROP') &&
      this.isDigioBavEnabled &&
      this.digioAdapter
    ) {
      try {
        return await fn(this.digioAdapter);
      } catch (digioErr: any) {
        this.logger.warn(
          `[KYC Failover] Digio BAV failed on ${operationName}: ${digioErr.message}. Failing over...`,
        );
        if (this.isSandboxMode) {
          return fn(this.sandboxAdapter);
        }
        const fallback = this.resolveAdapter(process.env.KYC_PROVIDER_FALLBACK || 'setu');
        if (fallback.providerName === this.digioAdapter.providerName) {
          throw digioErr;
        }
        return fn(fallback);
      }
    }

    if (this.isSandboxMode) {
      return fn(this.sandboxAdapter);
    }

    const primary = this.resolveAdapter(process.env.KYC_PROVIDER_PRIMARY || 'setu');
    const fallbackName = process.env.KYC_PROVIDER_FALLBACK || 'karza';
    const fallback = this.resolveAdapter(fallbackName);

    try {
      return await fn(primary);
    } catch (primaryErr: any) {
      this.logger.warn(
        `[KYC Failover] Primary TSP (${primary.providerName}) failed on ${operationName}: ${primaryErr.message}. Failing over to ${fallback.providerName}...`,
      );
      if (fallback.providerName === primary.providerName) {
        throw primaryErr;
      }
      return fn(fallback);
    }
  }
}
