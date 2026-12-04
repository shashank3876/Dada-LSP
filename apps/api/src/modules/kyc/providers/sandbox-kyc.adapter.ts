import * as crypto from 'crypto';
import { Injectable } from '@nestjs/common';
import { maskAccountNumber } from '@dada/contracts';
import {
  DigiLockerAadhaarResult,
  DigiLockerInitResult,
  KycProviderPort,
  LivenessFaceMatchResult,
  PanVerificationResult,
  PennyDropResult,
  ReversePennyDropResult,
} from '../ports/kyc-provider.port';

/**
 * Deterministic, zero-cost Sandbox TSP Adapter for local dev, demos, and CI.
 * Simulates direct Protean/NSDL PAN, MeitY DigiLocker OAuth 2.0 XML, Liveness/FaceMatch, and Penny Drop.
 */
@Injectable()
export class SandboxKycAdapter implements KycProviderPort {
  readonly providerName = 'SANDBOX_DIRECT_TSP';

  async verifyPan(panNumber: string, expectedHolderName?: string): Promise<PanVerificationResult> {
    const clean = panNumber.trim().toUpperCase();
    // 4th char 'P' denotes Individual PAN in India Income Tax convention
    const isIndividual = clean[3] === 'P' || clean.startsWith('ABCDE');
    const aadhaarLinked = !clean.endsWith('Z'); // Suffix 'Z' simulates unlinked PAN in tests

    return {
      isValid: true,
      fullName: expectedHolderName || 'RAJESH KUMAR',
      dob: '1994-06-15',
      category: isIndividual ? 'INDIVIDUAL' : 'OTHER',
      aadhaarLinked,
      provider: this.providerName,
      providerRef: `NSDL_SBX_${Date.now().toString().slice(-6)}`,
    };
  }

  async createDigiLockerAuthUrl(params: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
  }): Promise<DigiLockerInitResult> {
    const simulatedCode = `DL_AUTH_${crypto.randomBytes(6).toString('hex')}`;
    const separator = params.redirectUri.includes('?') ? '&' : '?';
    const authorizationUrl = `${params.redirectUri}${separator}code=${simulatedCode}&state=${encodeURIComponent(
      params.state,
    )}`;

    return {
      authorizationUrl,
      providerRequestId: `DL_REQ_${Date.now()}`,
      provider: this.providerName,
      isSandboxSimulated: true,
      sandboxSimulatedCode: simulatedCode,
    };
  }

  async exchangeDigiLockerCode(params: {
    code: string;
    codeVerifier: string;
    providerRequestId?: string;
    redirectUri: string;
    expectedHolderName?: string;
    expectedDob?: string;
  }): Promise<DigiLockerAadhaarResult> {
    const holderName = params.expectedHolderName || 'Rajesh Kumar';
    const holderDob = params.expectedDob || '1994-06-15';
    const maskedAadhaar = 'XXXX-XXXX-9012';
    const samplePhotoBase64 = Buffer.from(`UIDAI_SIGNED_RESIDENT_JPEG:${holderName}`).toString(
      'base64',
    );

    const signedXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<OfflinePaperlessKyc referenceId="901220261115103000">`,
      `  <UidData>`,
      `    <Poi name="${holderName}" dob="${holderDob}" gender="M" />`,
      `    <Poa co="S/O Ramesh Kumar" house="402" street="Powai" vtc="Mumbai" state="Maharashtra" pc="400076" country="India" />`,
      `    <Pht>${samplePhotoBase64}</Pht>`,
      `  </UidData>`,
      `  <Signature xmlns="http://www.w3.org/2000/09/xmldsig#">UIDAI_MOCK_DSIG_VALID</Signature>`,
      `</OfflinePaperlessKyc>`,
    ].join('\n');

    return {
      maskedAadhaar,
      fullName: holderName,
      dob: holderDob,
      gender: 'M',
      addressJson: {
        house: '402',
        locality: 'Powai',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400076',
        country: 'India',
      },
      photoBase64: samplePhotoBase64,
      signedXmlBuffer: Buffer.from(signedXml, 'utf8'),
      xmlSignatureValid: true,
      ckycKin: '40089123456789',
      provider: this.providerName,
      providerRef: `DIGILOCKER_SBX_${Date.now().toString().slice(-6)}`,
    };
  }

  async verifyLivenessAndFaceMatch(params: {
    selfieBase64: string;
    referencePhotoBase64: string;
  }): Promise<LivenessFaceMatchResult> {
    const isSpoofTest = params.selfieBase64.includes('SPOOF_TEST');
    return {
      isLive: !isSpoofTest,
      livenessScore: isSpoofTest ? 42 : 97,
      faceMatchScore: isSpoofTest ? 48 : 93,
      provider: this.providerName,
      providerRef: `FACE_SBX_${Date.now().toString().slice(-6)}`,
    };
  }

  async verifyBankPennyDrop(params: {
    accountNumber: string;
    ifscCode: string;
    expectedHolderName?: string;
  }): Promise<PennyDropResult> {
    const bankPrefix = params.ifscCode.slice(0, 4).toUpperCase();
    const bankNames: Record<string, string> = {
      HDFC: 'HDFC Bank Ltd',
      ICIC: 'ICICI Bank Ltd',
      SBIN: 'State Bank of India',
      UTIB: 'Axis Bank Ltd',
      KKBK: 'Kotak Mahindra Bank',
    };

    return {
      isActive: true,
      beneficiaryName: params.expectedHolderName || 'Rajesh Kumar',
      bankName: bankNames[bankPrefix] || `${bankPrefix} Bank`,
      branchName: 'Corporate Salary Branch Mumbai',
      ifscCode: params.ifscCode.toUpperCase(),
      maskedAccountNumber: maskAccountNumber(params.accountNumber),
      utr: `IMPS${Date.now()}`,
      provider: this.providerName,
      providerRef: `BAV_SBX_${Date.now().toString().slice(-6)}`,
    };
  }

  async initiateOrVerifyReversePennyDrop(params: {
    employeeId: string;
    expectedHolderName?: string;
    upiVpa?: string;
  }): Promise<ReversePennyDropResult> {
    const utr = `UPIRPD${Date.now()}`;
    return {
      intentUrl: `upi://pay?pa=verify.dada@icici&pn=DadaAdvisoryVerification&am=1.00&cu=INR&tr=${utr}`,
      qrPayload: `upi://pay?pa=verify.dada@icici&am=1.00&tr=${utr}`,
      sessionId: `RPD_${Date.now()}`,
      isActive: true,
      beneficiaryName: params.expectedHolderName || 'Rajesh Kumar',
      ifscCode: 'HDFC0000123',
      maskedAccountNumber: 'XXXX-XXXX-4589',
      utr,
      provider: this.providerName,
    };
  }
}
