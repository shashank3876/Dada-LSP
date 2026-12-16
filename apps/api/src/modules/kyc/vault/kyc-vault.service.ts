import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { BadGatewayException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma.service';

@Injectable()
export class KycVaultService {
  private readonly logger = new Logger(KycVaultService.name);

  constructor(private readonly prisma: PrismaService) {}

  private getMasterKey(): Buffer {
    const rawKey =
      process.env.KYC_VAULT_MASTER_KEY ||
      'dada_dev_vault_master_key_replace_with_64_hex_chars_in_prod_ap_south_1';
    if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
      return Buffer.from(rawKey, 'hex');
    }
    return crypto.scryptSync(rawKey, 'dada-advisory-kyc-vault-salt-v1', 32);
  }

  private getBlindIndexPepper(): string {
    return (
      process.env.KYC_BLIND_INDEX_PEPPER ||
      'dada_dev_blind_index_pepper_replace_in_prod_secrets_manager'
    );
  }

  private hasAwsS3Credentials(): boolean {
    return Boolean(
      process.env.AWS_ACCESS_KEY_ID &&
        process.env.AWS_SECRET_ACCESS_KEY &&
        process.env.KYC_VAULT_S3_BUCKET,
    );
  }

  /**
   * Computes a salted HMAC-SHA256 blind index so Dada can detect duplicate PANs
   * or salary bank accounts in O(1) without storing raw PII in PostgreSQL.
   */
  computeBlindIndex(namespace: 'PAN' | 'BANK', normalizedIdentifier: string): string {
    const clean = normalizedIdentifier.replace(/\s+/g, '').toUpperCase();
    return crypto
      .createHmac('sha256', this.getBlindIndexPepper())
      .update(`${namespace}:${clean}`)
      .digest('hex');
  }

  /**
   * Double-layer KYC Vault Encryption:
   * 1. Application-level AES-256-GCM encryption using KYC_VAULT_MASTER_KEY
   * 2. Storage-level AWS S3 Server-Side KMS Encryption (SSE-KMS) in ap-south-1 Mumbai
   */
  async sealAndStoreArtifact(params: {
    employeeId: string;
    artifactType:
      | 'PAN_TOKEN'
      | 'DIGILOCKER_EAADHAAR_XML'
      | 'AADHAAR_PHOTO'
      | 'SELFIE_FRAME'
      | 'SIGNED_KFS';
    plaintext: Buffer;
    mimeType: string;
    ttlDays?: number;
  }) {
    const key = this.getMasterKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(params.plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const sha256Checksum = crypto.createHash('sha256').update(params.plaintext).digest('hex');

    const region = process.env.AWS_REGION || 'ap-south-1';
    if (process.env.NODE_ENV === 'production' && !region.startsWith('ap-south-')) {
      throw new BadGatewayException(
        'RBI Data Localization Policy: KYC vault storage must reside in an India region (ap-south-1 / ap-south-2).',
      );
    }

    const requestedDriver = (process.env.KYC_VAULT_DRIVER || 'LOCAL_ENCRYPTED').toUpperCase();
    const objectKey = `kyc-vault/${params.employeeId}/${params.artifactType}_${Date.now()}.enc`;
    let effectiveDriver = 'LOCAL_ENCRYPTED';
    let storageUri = objectKey;

    if (requestedDriver === 'AWS_S3_KMS' && this.hasAwsS3Credentials()) {
      const bucket = process.env.KYC_VAULT_S3_BUCKET!;
      await this.putObjectToS3Kms(bucket, objectKey, encrypted);
      effectiveDriver = 'AWS_S3_KMS';
      storageUri = `s3://${bucket}/${objectKey}`;
      this.logger.log(`Uploaded encrypted ${params.artifactType} to ${storageUri} (SSE-KMS)`);
    } else {
      this.writeLocalEncryptedFile(objectKey, encrypted);
    }

    const expiresAt = params.ttlDays
      ? new Date(Date.now() + params.ttlDays * 24 * 60 * 60 * 1000)
      : undefined;

    return this.prisma.kycVaultArtifact.create({
      data: {
        employeeId: params.employeeId,
        artifactType: params.artifactType,
        storageDriver: effectiveDriver,
        storageUri,
        kmsKeyId: process.env.AWS_KMS_KYC_KEY_ID || null,
        ivHex: iv.toString('hex'),
        authTagHex: authTag.toString('hex'),
        sha256Checksum,
        mimeType: params.mimeType,
        expiresAt,
      },
    });
  }

  async unsealLatestArtifact(
    employeeId: string,
    artifactType:
      | 'PAN_TOKEN'
      | 'DIGILOCKER_EAADHAAR_XML'
      | 'AADHAAR_PHOTO'
      | 'SELFIE_FRAME'
      | 'SIGNED_KFS',
  ): Promise<Buffer> {
    const artifact = await this.prisma.kycVaultArtifact.findFirst({
      where: { employeeId, artifactType },
      orderBy: { createdAt: 'desc' },
    });

    if (!artifact) {
      throw new NotFoundException(`Vault artifact ${artifactType} not found for employee.`);
    }

    let encrypted: Buffer;
    if (artifact.storageDriver === 'AWS_S3_KMS' && artifact.storageUri.startsWith('s3://')) {
      const withoutScheme = artifact.storageUri.slice('s3://'.length);
      const slashIdx = withoutScheme.indexOf('/');
      const bucket = withoutScheme.slice(0, slashIdx);
      const objectKey = withoutScheme.slice(slashIdx + 1);
      encrypted = await this.getObjectFromS3(bucket, objectKey);
    } else {
      const localKey = artifact.storageUri.replace(/^s3:\/\/[^/]+\//, '');
      encrypted = this.readLocalEncryptedFile(localKey);
    }

    const key = this.getMasterKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(artifact.ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(artifact.authTagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);

    const checksum = crypto.createHash('sha256').update(decrypted).digest('hex');
    if (checksum !== artifact.sha256Checksum) {
      throw new Error('KYC Vault integrity check failed: SHA-256 mismatch.');
    }

    return decrypted;
  }

  // ===========================================================================
  // Native AWS Signature Version 4 (SigV4) S3 + SSE-KMS Client
  // ===========================================================================
  private hmac(key: Buffer | string, data: string): Buffer {
    return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
  }

  private sha256Hex(data: Buffer | string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private signS3Request(params: {
    method: 'PUT' | 'GET';
    bucket: string;
    objectKey: string;
    payload: Buffer;
    extraHeaders?: Record<string, string>;
  }): { url: string; headers: Record<string, string> } {
    const region = process.env.AWS_REGION || 'ap-south-1';
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID!;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY!;
    const sessionToken = process.env.AWS_SESSION_TOKEN;

    const host = `${params.bucket}.s3.${region}.amazonaws.com`;
    const encodedPath =
      '/' +
      params.objectKey
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = this.sha256Hex(params.payload);

    const headers: Record<string, string> = {
      host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      ...(sessionToken ? { 'x-amz-security-token': sessionToken } : {}),
      ...(params.extraHeaders || {}),
    };

    const sortedHeaderKeys = Object.keys(headers).sort();
    const canonicalHeaders = sortedHeaderKeys
      .map((k) => `${k.toLowerCase()}:${headers[k].trim()}\n`)
      .join('');
    const signedHeaders = sortedHeaderKeys.map((k) => k.toLowerCase()).join(';');

    const canonicalRequest = [
      params.method,
      encodedPath,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      this.sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = this.hmac(`AWS4${secretAccessKey}`, dateStamp);
    const kRegion = this.hmac(kDate, region);
    const kService = this.hmac(kRegion, 's3');
    const kSigning = this.hmac(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign, 'utf8')
      .digest('hex');

    return {
      url: `https://${host}${encodedPath}`,
      headers: {
        ...headers,
        Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    };
  }

  private async putObjectToS3Kms(bucket: string, objectKey: string, ciphertext: Buffer) {
    const kmsKeyId = process.env.AWS_KMS_KYC_KEY_ID;
    const extraHeaders: Record<string, string> = {
      'content-type': 'application/octet-stream',
      'x-amz-server-side-encryption': kmsKeyId ? 'aws:kms' : 'AES256',
      ...(kmsKeyId ? { 'x-amz-server-side-encryption-aws-kms-key-id': kmsKeyId } : {}),
    };

    const signed = this.signS3Request({
      method: 'PUT',
      bucket,
      objectKey,
      payload: ciphertext,
      extraHeaders,
    });

    const res = await fetch(signed.url, {
      method: 'PUT',
      headers: signed.headers,
      body: new Uint8Array(ciphertext),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new BadGatewayException(
        `AWS S3 KMS Vault upload failed (HTTP ${res.status}): ${errText.slice(0, 200)}`,
      );
    }
  }

  private async getObjectFromS3(bucket: string, objectKey: string): Promise<Buffer> {
    const signed = this.signS3Request({
      method: 'GET',
      bucket,
      objectKey,
      payload: Buffer.alloc(0),
    });

    const res = await fetch(signed.url, {
      method: 'GET',
      headers: signed.headers,
    });

    if (!res.ok) {
      throw new BadGatewayException(`AWS S3 Vault fetch failed (HTTP ${res.status})`);
    }

    const arrayBuf = await res.arrayBuffer();
    return Buffer.from(arrayBuf);
  }

  // ===========================================================================
  // Local Encrypted Vault Fallback (Development / Sandbox)
  // ===========================================================================
  private getVaultRoot(): string {
    return path.resolve(process.cwd(), process.env.KYC_VAULT_LOCAL_PATH || '.kyc-vault');
  }

  private writeLocalEncryptedFile(relativeKey: string, encrypted: Buffer) {
    const fullPath = path.join(this.getVaultRoot(), relativeKey);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, encrypted, { mode: 0o600 });
  }

  private readLocalEncryptedFile(relativeKey: string): Buffer {
    const fullPath = path.join(this.getVaultRoot(), relativeKey);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException('Encrypted KYC vault payload missing on storage volume.');
    }
    return fs.readFileSync(fullPath);
  }
}
