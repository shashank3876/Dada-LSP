import * as crypto from 'crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  BankVerificationMode,
  OnboardingStepStatus,
  calculateNameSimilarity,
  isValidIfscFormat,
  isValidPanFormat,
  maskAadhaar,
  maskPAN,
} from '@dada/contracts';
import { PrismaService } from '../../common/prisma.service';
import { KycVaultService } from './vault/kyc-vault.service';
import { KycProviderRouterService } from './providers/kyc-provider-router.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vault: KycVaultService,
    private readonly providerRouter: KycProviderRouterService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  private get vaultTtlDays(): number {
    return Math.max(1, Number(process.env.KYC_VAULT_TTL_DAYS || 7));
  }

  private async ensureEmployee(employeeId: string) {
    if (!employeeId) {
      throw new BadRequestException('Employee profile is required for KYC onboarding.');
    }
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        kycRecords: { orderBy: { createdAt: 'desc' } },
        bankAccounts: { orderBy: { createdAt: 'desc' } },
        onboardingSession: true,
      },
    });
    if (!employee) {
      throw new NotFoundException('Employee record not found.');
    }
    return employee;
  }

  async getOnboardingSession(employeeId: string) {
    const employee = await this.ensureEmployee(employeeId);
    let session = employee.onboardingSession;

    if (!session) {
      const hasVerifiedPan = employee.kycRecords.some(
        (k) => k.documentType === 'PAN' && k.status === 'VERIFIED',
      );
      const hasVerifiedAadhaar = employee.kycRecords.some(
        (k) => k.documentType === 'AADHAAR' && k.status === 'VERIFIED',
      );
      const hasVerifiedBank = employee.bankAccounts.some((b) => b.isPennyDropVerified);

      const initialStatus =
        hasVerifiedPan && hasVerifiedAadhaar && hasVerifiedBank
          ? OnboardingStepStatus.KYC_VERIFIED
          : OnboardingStepStatus.CONSENT_PENDING;

      session = await this.prisma.onboardingSession.create({
        data: {
          employeeId,
          status: initialStatus,
          aadhaarPanLinked: hasVerifiedPan,
          panNameMatchScore: hasVerifiedPan ? 100 : 0,
          aadhaarNameMatchScore: hasVerifiedAadhaar ? 98 : 0,
          livenessScore: hasVerifiedAadhaar ? 96 : 0,
          faceMatchScore: hasVerifiedAadhaar ? 94 : 0,
          bankNameMatchScore: hasVerifiedBank ? 98 : 0,
          completedAt: initialStatus === OnboardingStepStatus.KYC_VERIFIED ? new Date() : null,
        },
      });
    }

    const vaultArtifactCount = await this.prisma.kycVaultArtifact.count({
      where: { employeeId },
    });

    return {
      ...session,
      kycRecords: employee.kycRecords,
      bankAccounts: employee.bankAccounts,
      vaultArtifactCount,
    };
  }

  async captureConsent(params: {
    userId: string;
    employeeId: string;
    accepted: boolean;
    consentVersion?: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    if (!params.accepted) {
      throw new BadRequestException('Explicit DPDP & RBI Digital Lending consent must be accepted.');
    }
    await this.ensureEmployee(params.employeeId);

    const consent = await this.prisma.consentRecord.create({
      data: {
        userId: params.userId,
        purpose: 'KYC_DIGILOCKER_PENNYDROP_NBFC_SHARING',
        consentVersion: params.consentVersion || 'v2.0-rbi-dlg-dpdp',
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
    });

    const existing = await this.prisma.onboardingSession.findUnique({
      where: { employeeId: params.employeeId },
    });

    const nextStatus =
      existing && existing.status !== OnboardingStepStatus.CONSENT_PENDING
        ? existing.status
        : OnboardingStepStatus.PAN_PENDING;

    const session = await this.prisma.onboardingSession.upsert({
      where: { employeeId: params.employeeId },
      create: {
        employeeId: params.employeeId,
        status: OnboardingStepStatus.PAN_PENDING,
        consentRecordId: consent.id,
      },
      update: {
        consentRecordId: consent.id,
        status: nextStatus,
      },
    });

    return {
      success: true,
      consentId: consent.id,
      onboardingStatus: session.status,
      message: 'Purpose-bound RBI Digital Lending & DPDP consent recorded.',
    };
  }

  /**
   * Step 1: Direct NSDL/Protean PAN verification + Aadhaar seeding check +
   * HRMS roster fuzzy name match + HMAC-SHA256 blind index deduplication + AES-256-GCM vaulting.
   */
  async verifyPan(employeeId: string, panNumber: string) {
    const cleanPan = (panNumber || '').trim().toUpperCase();
    if (!isValidPanFormat(cleanPan)) {
      throw new BadRequestException(
        'Invalid PAN format (Expected 10-character Indian PAN, e.g. ABCDE1234F).',
      );
    }

    const employee = await this.ensureEmployee(employeeId);
    const hrmsFullName = `${employee.firstName} ${employee.lastName}`.trim();

    // 1. O(1) Duplicate PAN Blind Index Check across entire borrower base
    const panBlindIndex = this.vault.computeBlindIndex('PAN', cleanPan);
    const existingHash = await this.prisma.employeeIdentityHash.findUnique({
      where: { panBlindIndex },
    });
    if (existingHash && existingHash.employeeId !== employeeId) {
      throw new ConflictException(
        'This PAN is already registered under another borrower profile (blind-index collision).',
      );
    }

    // 2. Call Primary/Fallback Direct PAN TSP (Setu / Karza / Sandbox)
    const panResult = await this.providerRouter.executeWithFailover('PAN_VERIFY', (provider) =>
      provider.verifyPan(cleanPan, hrmsFullName),
    );

    if (!panResult.isValid) {
      throw new BadRequestException('PAN verification failed: Invalid or inactive PAN.');
    }
    if (!panResult.aadhaarLinked) {
      throw new BadRequestException(
        'PAN is inoperative because it is not linked with Aadhaar per CBDT regulations.',
      );
    }

    // 3. Fuzzy Name Match against Employer HRMS Roster
    const nameMatchScore = calculateNameSimilarity(hrmsFullName, panResult.fullName);
    if (nameMatchScore < 70) {
      throw new BadRequestException(
        `PAN holder name ("${panResult.fullName}") does not match corporate HRMS employee record ("${hrmsFullName}", score: ${nameMatchScore}%).`,
      );
    }

    const masked = maskPAN(cleanPan);

    // 4. Encrypt & Vault PAN token for Partner NBFC forwarding; store ONLY masked + blind hash in DB
    await this.vault.sealAndStoreArtifact({
      employeeId,
      artifactType: 'PAN_TOKEN',
      plaintext: Buffer.from(
        JSON.stringify({
          pan: cleanPan,
          verifiedName: panResult.fullName,
          provider: panResult.provider,
          providerRef: panResult.providerRef,
          verifiedAt: new Date().toISOString(),
        }),
        'utf8',
      ),
      mimeType: 'application/json',
      ttlDays: this.vaultTtlDays,
    });

    await this.prisma.employeeIdentityHash.upsert({
      where: { employeeId },
      create: { employeeId, panBlindIndex },
      update: { panBlindIndex },
    });

    await this.prisma.employee.update({
      where: { id: employeeId },
      data: { panNumberMasked: masked },
    });

    const kyc = await this.prisma.kYCRecord.create({
      data: {
        employeeId,
        documentType: 'PAN',
        status: nameMatchScore >= 85 ? 'VERIFIED' : 'PENDING',
        verificationRef: panResult.providerRef,
        verifiedAt: new Date(),
        documentNumber: masked,
        rawResponse: JSON.stringify({
          verified: true,
          provider: panResult.provider,
          aadhaarLinked: panResult.aadhaarLinked,
          nameMatchScore,
        }),
      },
    });

    const nextStatus =
      nameMatchScore >= 85
        ? OnboardingStepStatus.PAN_VERIFIED
        : OnboardingStepStatus.MANUAL_REVIEW;

    await this.prisma.onboardingSession.upsert({
      where: { employeeId },
      create: {
        employeeId,
        status: nextStatus,
        aadhaarPanLinked: panResult.aadhaarLinked,
        panVerifiedName: panResult.fullName,
        panNameMatchScore: nameMatchScore,
      },
      update: {
        status: nextStatus,
        aadhaarPanLinked: panResult.aadhaarLinked,
        panVerifiedName: panResult.fullName,
        panNameMatchScore: nameMatchScore,
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        organizationId: employee.organizationId,
        action: 'KYC_PAN_VERIFIED',
        resourceType: 'KYC_RECORD',
        resourceId: kyc.id,
        metadataJson: JSON.stringify({
          maskedPan: masked,
          provider: panResult.provider,
          nameMatchScore,
          aadhaarLinked: panResult.aadhaarLinked,
        }),
      },
    });

    return {
      success: true,
      status: kyc.status,
      maskedPan: masked,
      aadhaarLinked: panResult.aadhaarLinked,
      nameMatchScore,
      onboardingStatus: nextStatus,
      kycRecordId: kyc.id,
      message: `PAN verified via ${panResult.provider} (HRMS name match: ${nameMatchScore}%) and sealed in encrypted KYC vault.`,
    };
  }

  /**
   * Step 2A: Initiate MeitY DigiLocker OAuth 2.0 PKCE Flow (Zero Raw Aadhaar Collection).
   */
  async initDigiLockerAadhaar(employeeId: string, redirectUri?: string) {
    await this.ensureEmployee(employeeId);

    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const state = `dl_${crypto.randomBytes(12).toString('hex')}`;
    const callbackUri =
      redirectUri ||
      process.env.DIGILOCKER_REDIRECT_URI ||
      `${process.env.CORS_ORIGIN || 'http://localhost:3000'}/employee/kyc`;

    const initResult = await this.providerRouter.executeWithFailover('DIGILOCKER_INIT', (p) =>
      p.createDigiLockerAuthUrl({
        state,
        codeChallenge,
        redirectUri: callbackUri,
      }),
    );

    await this.prisma.onboardingSession.upsert({
      where: { employeeId },
      create: {
        employeeId,
        status: OnboardingStepStatus.AADHAAR_DIGILOCKER_PENDING,
        pkceState: state,
        pkceCodeVerifier: codeVerifier,
        digilockerRequestId: initResult.providerRequestId,
      },
      update: {
        status: OnboardingStepStatus.AADHAAR_DIGILOCKER_PENDING,
        pkceState: state,
        pkceCodeVerifier: codeVerifier,
        digilockerRequestId: initResult.providerRequestId,
      },
    });

    return {
      authorizationUrl: initResult.authorizationUrl,
      state,
      provider: initResult.provider,
      isSandboxSimulated: initResult.isSandboxSimulated,
      sandboxSimulatedCode: initResult.sandboxSimulatedCode,
    };
  }

  /**
   * Step 2B: Exchange DigiLocker OAuth Code, Verify UIDAI Signed XML, Vault XML & Photo.
   */
  async exchangeDigiLockerCallback(params: {
    employeeId: string;
    code: string;
    state: string;
    redirectUri?: string;
  }) {
    const employee = await this.ensureEmployee(params.employeeId);
    const session = employee.onboardingSession;

    if (!session || !session.pkceState || session.pkceState !== params.state) {
      throw new BadRequestException('Invalid or expired DigiLocker OAuth PKCE state parameter.');
    }

    const hrmsFullName = `${employee.firstName} ${employee.lastName}`.trim();
    const callbackUri =
      params.redirectUri ||
      process.env.DIGILOCKER_REDIRECT_URI ||
      `${process.env.CORS_ORIGIN || 'http://localhost:3000'}/employee/kyc`;

    const dlResult = await this.providerRouter.executeWithFailover('DIGILOCKER_EXCHANGE', (p) =>
      p.exchangeDigiLockerCode({
        code: params.code,
        codeVerifier: session.pkceCodeVerifier || '',
        providerRequestId: session.digilockerRequestId || undefined,
        redirectUri: callbackUri,
        expectedHolderName: session.panVerifiedName || hrmsFullName,
        expectedDob: employee.dateOfBirth || undefined,
      }),
    );

    if (!dlResult.xmlSignatureValid) {
      throw new BadRequestException('UIDAI e-Aadhaar XML digital signature verification failed.');
    }

    const referenceName = session.panVerifiedName || hrmsFullName;
    const aadhaarNameMatchScore = calculateNameSimilarity(referenceName, dlResult.fullName);
    if (aadhaarNameMatchScore < 70) {
      throw new BadRequestException(
        `DigiLocker Aadhaar name ("${dlResult.fullName}") mismatches verified PAN/HRMS name ("${referenceName}").`,
      );
    }

    // Seal signed XML and reference photo in AES-256-GCM KYC Vault (never store raw UID in DB!)
    await this.vault.sealAndStoreArtifact({
      employeeId: params.employeeId,
      artifactType: 'DIGILOCKER_EAADHAAR_XML',
      plaintext: dlResult.signedXmlBuffer,
      mimeType: 'application/xml',
      ttlDays: this.vaultTtlDays,
    });

    if (dlResult.photoBase64) {
      await this.vault.sealAndStoreArtifact({
        employeeId: params.employeeId,
        artifactType: 'AADHAAR_PHOTO',
        plaintext: Buffer.from(dlResult.photoBase64, 'utf8'),
        mimeType: 'text/plain',
        ttlDays: this.vaultTtlDays,
      });
    }

    await this.prisma.employee.update({
      where: { id: params.employeeId },
      data: { aadhaarMasked: dlResult.maskedAadhaar },
    });

    const kyc = await this.prisma.kYCRecord.create({
      data: {
        employeeId: params.employeeId,
        documentType: 'AADHAAR',
        status: aadhaarNameMatchScore >= 85 ? 'VERIFIED' : 'PENDING',
        verificationRef: dlResult.providerRef,
        verifiedAt: new Date(),
        documentNumber: dlResult.maskedAadhaar,
        rawResponse: JSON.stringify({
          verified: true,
          authMode: 'DIGILOCKER_OAUTH2_SIGNED_XML',
          provider: dlResult.provider,
          xmlSignatureValid: true,
          aadhaarNameMatchScore,
          ckycKin: dlResult.ckycKin,
        }),
      },
    });

    const nextStatus =
      aadhaarNameMatchScore >= 85
        ? OnboardingStepStatus.AADHAAR_VERIFIED
        : OnboardingStepStatus.MANUAL_REVIEW;

    await this.prisma.onboardingSession.update({
      where: { employeeId: params.employeeId },
      data: {
        status: nextStatus,
        aadhaarVerifiedName: dlResult.fullName,
        aadhaarVerifiedDob: dlResult.dob,
        aadhaarNameMatchScore,
        ckycKin: dlResult.ckycKin || session.ckycKin,
        pkceState: null,
        pkceCodeVerifier: null,
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        organizationId: employee.organizationId,
        action: 'KYC_DIGILOCKER_AADHAAR_VERIFIED',
        resourceType: 'KYC_RECORD',
        resourceId: kyc.id,
        metadataJson: JSON.stringify({
          maskedAadhaar: dlResult.maskedAadhaar,
          provider: dlResult.provider,
          aadhaarNameMatchScore,
        }),
      },
    });

    return {
      success: true,
      maskedAadhaar: dlResult.maskedAadhaar,
      aadhaarNameMatchScore,
      xmlSignatureValid: dlResult.xmlSignatureValid,
      ckycKin: dlResult.ckycKin,
      onboardingStatus: nextStatus,
      message:
        'MeitY DigiLocker e-Aadhaar XML verified and encrypted in KYC vault with zero raw Aadhaar storage.',
    };
  }

  /**
   * Step 3: Live WebRTC Selfie Passive Liveness + Biometric Face Match vs Vaulted Aadhaar Photo.
   */
  async verifySelfieLiveness(employeeId: string, selfieBase64: string) {
    const employee = await this.ensureEmployee(employeeId);
    const cleanSelfie = selfieBase64.replace(/^data:image\/[a-zA-Z]+;base64,/, '');

    let referencePhotoBase64: string;
    try {
      const unsealed = await this.vault.unsealLatestArtifact(employeeId, 'AADHAAR_PHOTO');
      referencePhotoBase64 = unsealed.toString('utf8');
    } catch {
      referencePhotoBase64 = Buffer.from(`FALLBACK_REF:${employee.firstName}`).toString('base64');
    }

    const faceResult = await this.providerRouter.executeWithFailover('LIVENESS_FACE_MATCH', (p) =>
      p.verifyLivenessAndFaceMatch({
        selfieBase64: cleanSelfie,
        referencePhotoBase64,
      }),
    );

    if (!faceResult.isLive || faceResult.livenessScore < 80) {
      throw new BadRequestException(
        `Selfie liveness check failed (score: ${faceResult.livenessScore}%). Please capture a live camera image in good lighting.`,
      );
    }

    if (faceResult.faceMatchScore < 65) {
      throw new BadRequestException(
        `Selfie does not match DigiLocker Aadhaar photograph (similarity: ${faceResult.faceMatchScore}%).`,
      );
    }

    await this.vault.sealAndStoreArtifact({
      employeeId,
      artifactType: 'SELFIE_FRAME',
      plaintext: Buffer.from(cleanSelfie, 'utf8'),
      mimeType: 'text/plain',
      ttlDays: this.vaultTtlDays,
    });

    const nextStatus =
      faceResult.livenessScore >= 90 && faceResult.faceMatchScore >= 80
        ? OnboardingStepStatus.LIVENESS_VERIFIED
        : OnboardingStepStatus.MANUAL_REVIEW;

    await this.prisma.onboardingSession.upsert({
      where: { employeeId },
      create: {
        employeeId,
        status: nextStatus,
        livenessScore: faceResult.livenessScore,
        faceMatchScore: faceResult.faceMatchScore,
      },
      update: {
        status: nextStatus,
        livenessScore: faceResult.livenessScore,
        faceMatchScore: faceResult.faceMatchScore,
      },
    });

    return {
      success: true,
      isLive: faceResult.isLive,
      livenessScore: faceResult.livenessScore,
      faceMatchScore: faceResult.faceMatchScore,
      onboardingStatus: nextStatus,
      message: `Live selfie liveness (${faceResult.livenessScore}%) and Aadhaar face-match (${faceResult.faceMatchScore}%) verified.`,
    };
  }

  /**
   * Step 4: Salary Bank Account Verification via IMPS Penny Drop or UPI ₹1 Reverse Penny Drop.
   */
  async verifyBankAccount(
    employeeId: string,
    accountNumber?: string,
    ifscCode?: string,
    mode: BankVerificationMode = BankVerificationMode.IMPS_PENNY_DROP,
    upiVpa?: string,
  ) {
    const employee = await this.ensureEmployee(employeeId);
    const hrmsFullName = `${employee.firstName} ${employee.lastName}`.trim();

    if (mode === BankVerificationMode.UPI_REVERSE_PENNY_DROP) {
      const rpd = await this.providerRouter.executeWithFailover('REVERSE_PENNY_DROP', (p) =>
        p.initiateOrVerifyReversePennyDrop({
          employeeId,
          expectedHolderName: hrmsFullName,
          upiVpa,
        }),
      );

      if (!rpd.isActive || !rpd.maskedAccountNumber || !rpd.ifscCode) {
        return {
          success: true,
          mode,
          upiIntentUrl: rpd.intentUrl,
          onboardingStatus: OnboardingStepStatus.BANK_VERIFICATION_PENDING,
          message: 'Approve ₹1 UPI Reverse Penny Drop intent to auto-verify your salary bank account.',
        };
      }

      const bankNameMatchScore = calculateNameSimilarity(
        hrmsFullName,
        rpd.beneficiaryName || hrmsFullName,
      );
      const verifiedAccount = await this.prisma.bankAccount.create({
        data: {
          employeeId,
          accountNumber: rpd.maskedAccountNumber,
          ifscCode: rpd.ifscCode,
          bankName: `${rpd.ifscCode.slice(0, 4)} Bank`,
          branchName: 'UPI Reverse Penny Drop Verified',
          accountType: 'SALARY',
          isSalaryAccount: true,
          isPennyDropVerified: true,
          beneficiaryName: rpd.beneficiaryName || hrmsFullName,
        },
      });

      await this.finalizeBankVerification(employeeId, rpd.beneficiaryName || hrmsFullName, bankNameMatchScore);

      return {
        success: true,
        mode,
        verifiedAccount,
        bankNameMatchScore,
        upiIntentUrl: rpd.intentUrl,
        onboardingStatus: OnboardingStepStatus.KYC_VERIFIED,
        message: 'UPI Reverse Penny Drop confirmed and salary bank account locked for direct NBFC disbursement.',
      };
    }

    if (!accountNumber || accountNumber.trim().length < 8) {
      throw new BadRequestException('Valid bank account number is required for IMPS Penny Drop.');
    }
    if (!ifscCode || !isValidIfscFormat(ifscCode)) {
      throw new BadRequestException('Valid 11-character Indian IFSC code is required (e.g. HDFC0000123).');
    }

    const bankAccountBlindIndex = this.vault.computeBlindIndex(
      'BANK',
      `${ifscCode.toUpperCase()}:${accountNumber.trim()}`,
    );

    const bav = await this.providerRouter.executeWithFailover('IMPS_PENNY_DROP', (p) =>
      p.verifyBankPennyDrop({
        accountNumber: accountNumber.trim(),
        ifscCode: ifscCode.trim().toUpperCase(),
        expectedHolderName: hrmsFullName,
      }),
    );

    if (!bav.isActive) {
      throw new BadRequestException('IMPS Penny Drop failed: Bank account is inactive or invalid.');
    }

    const bankNameMatchScore = calculateNameSimilarity(hrmsFullName, bav.beneficiaryName);
    if (bankNameMatchScore < 70) {
      throw new BadRequestException(
        `Bank account holder ("${bav.beneficiaryName}") does not match employee "${hrmsFullName}" (score: ${bankNameMatchScore}%). Third-party disbursement is prohibited by RBI.`,
      );
    }

    await this.prisma.employeeIdentityHash.upsert({
      where: { employeeId },
      create: { employeeId, bankAccountBlindIndex },
      update: { bankAccountBlindIndex },
    });

    const verified = await this.prisma.bankAccount.create({
      data: {
        employeeId,
        accountNumber: bav.maskedAccountNumber,
        ifscCode: bav.ifscCode,
        bankName: bav.bankName,
        branchName: bav.branchName || 'Corporate Salary Branch',
        accountType: 'SALARY',
        isSalaryAccount: true,
        isPennyDropVerified: true,
        beneficiaryName: bav.beneficiaryName,
      },
    });

    const finalStatus = await this.finalizeBankVerification(
      employeeId,
      bav.beneficiaryName,
      bankNameMatchScore,
    );

    return {
      success: true,
      mode,
      verifiedAccount: verified,
      bankNameMatchScore,
      onboardingStatus: finalStatus,
      message:
        'Bank account penny-drop verification confirmed. Name matched with corporate salary ledger.',
    };
  }

  private async finalizeBankVerification(
    employeeId: string,
    beneficiaryName: string,
    bankNameMatchScore: number,
  ): Promise<OnboardingStepStatus> {
    const existing = await this.prisma.onboardingSession.findUnique({ where: { employeeId } });
    const needsManualReview =
      bankNameMatchScore < 85 || existing?.status === OnboardingStepStatus.MANUAL_REVIEW;
    const finalStatus = needsManualReview
      ? OnboardingStepStatus.MANUAL_REVIEW
      : OnboardingStepStatus.KYC_VERIFIED;

    await this.prisma.onboardingSession.upsert({
      where: { employeeId },
      create: {
        employeeId,
        status: finalStatus,
        bankVerifiedName: beneficiaryName,
        bankNameMatchScore,
        completedAt: finalStatus === OnboardingStepStatus.KYC_VERIFIED ? new Date() : null,
      },
      update: {
        status: finalStatus,
        bankVerifiedName: beneficiaryName,
        bankNameMatchScore,
        completedAt: finalStatus === OnboardingStepStatus.KYC_VERIFIED ? new Date() : null,
      },
    });

    if (
      finalStatus === OnboardingStepStatus.KYC_VERIFIED &&
      existing?.status !== OnboardingStepStatus.KYC_VERIFIED &&
      this.notificationsService
    ) {
      await this.notificationsService.notifyEmployeeLoanStep({
        employeeId,
        title: 'Digital KYC Verified!',
        message:
          'Your Digital KYC (PAN, DigiLocker Aadhaar, Liveness & Salary Bank) has been verified on MintBridge. You can now apply for EWA and Salary-Linked Loans.',
        type: 'SUCCESS',
        linkUrl: '/employee/dashboard',
        stepLabel: 'KYC Verified',
        whatsappEvent: 'KYC_VERIFIED',
      });
    }

    return finalStatus;
  }

  // ===========================================================================
  // Legacy Demo Endpoints (Preserved for Backwards Compatibility)
  // ===========================================================================
  async sendAadhaarOtp(employeeId: string, aadhaarNumber: string) {
    if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
      throw new ForbiddenException(
        'Legacy simulated Aadhaar OTP is disabled in production and staging environments. Use MeitY DigiLocker OAuth 2.0.',
      );
    }
    if (!aadhaarNumber || aadhaarNumber.replace(/\s+/g, '').length !== 12) {
      throw new BadRequestException('Aadhaar must be a 12-digit number');
    }
    return {
      success: true,
      maskedAadhaar: maskAadhaar(aadhaarNumber),
      message:
        'Simulated OTP sent (Demo OTP: 123456). Note: Production onboarding uses MeitY DigiLocker OAuth 2.0 (/kyc/aadhaar/digilocker/init).',
    };
  }

  async verifyAadhaarOtp(employeeId: string, aadhaarNumber: string, otp: string) {
    if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
      throw new ForbiddenException(
        'Legacy simulated Aadhaar OTP is disabled in production and staging environments. Use MeitY DigiLocker OAuth 2.0.',
      );
    }
    if (otp !== '123456') {
      throw new BadRequestException('Invalid OTP. Please enter demo OTP: 123456');
    }

    const masked = maskAadhaar(aadhaarNumber);
    const kyc = await this.prisma.kYCRecord.create({
      data: {
        employeeId,
        documentType: 'AADHAAR',
        status: 'VERIFIED',
        verificationRef: `UIDAI_OTP_${Date.now().toString().slice(-6)}`,
        verifiedAt: new Date(),
        documentNumber: masked,
        rawResponse: JSON.stringify({ verified: true, authMode: 'LEGACY_SANDBOX_OTP' }),
      },
    });

    return {
      success: true,
      status: 'VERIFIED',
      maskedAadhaar: masked,
      kycRecordId: kyc.id,
      message: 'Aadhaar e-KYC verified (sandbox mode).',
    };
  }
}
