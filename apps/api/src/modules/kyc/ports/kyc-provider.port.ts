export interface PanVerificationResult {
  isValid: boolean;
  fullName: string;
  dob?: string;
  category: 'INDIVIDUAL' | 'OTHER';
  aadhaarLinked: boolean;
  provider: string;
  providerRef: string;
}

export interface DigiLockerInitResult {
  authorizationUrl: string;
  providerRequestId: string;
  provider: string;
  isSandboxSimulated: boolean;
  sandboxSimulatedCode?: string;
}

export interface DigiLockerAadhaarResult {
  maskedAadhaar: string;       // e.g. XXXX-XXXX-9012
  fullName: string;
  dob: string;
  gender: string;
  addressJson: Record<string, string>;
  photoBase64: string;
  signedXmlBuffer: Buffer;
  xmlSignatureValid: boolean;
  ckycKin?: string;
  provider: string;
  providerRef: string;
}

export interface LivenessFaceMatchResult {
  isLive: boolean;
  livenessScore: number;       // 0 - 100
  faceMatchScore: number;      // 0 - 100
  provider: string;
  providerRef: string;
}

export interface PennyDropResult {
  isActive: boolean;
  beneficiaryName: string;
  bankName: string;
  branchName?: string;
  ifscCode: string;
  maskedAccountNumber: string;
  utr: string;
  provider: string;
  providerRef: string;
}

export interface ReversePennyDropResult {
  intentUrl: string;
  qrPayload: string;
  sessionId: string;
  isActive: boolean;
  beneficiaryName?: string;
  ifscCode?: string;
  maskedAccountNumber?: string;
  utr?: string;
  provider: string;
}

export interface KycProviderPort {
  readonly providerName: string;

  verifyPan(panNumber: string, expectedHolderName?: string): Promise<PanVerificationResult>;

  createDigiLockerAuthUrl(params: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
  }): Promise<DigiLockerInitResult>;

  exchangeDigiLockerCode(params: {
    code: string;
    codeVerifier: string;
    providerRequestId?: string;
    redirectUri: string;
    expectedHolderName?: string;
    expectedDob?: string;
  }): Promise<DigiLockerAadhaarResult>;

  verifyLivenessAndFaceMatch(params: {
    selfieBase64: string;
    referencePhotoBase64: string;
  }): Promise<LivenessFaceMatchResult>;

  verifyBankPennyDrop(params: {
    accountNumber: string;
    ifscCode: string;
    expectedHolderName?: string;
  }): Promise<PennyDropResult>;

  initiateOrVerifyReversePennyDrop(params: {
    employeeId: string;
    expectedHolderName?: string;
    upiVpa?: string;
  }): Promise<ReversePennyDropResult>;
}
