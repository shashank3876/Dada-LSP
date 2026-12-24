import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,}$/;

export const STRONG_PASSWORD_MESSAGE =
  'Password must be at least 8 characters and include at least one uppercase letter, one lowercase letter, one number, and one special character.';

export class LoginDto {
  @ApiProperty({ example: 'admin@dadaadvisory.com' })
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({ example: 'DadaDemo@2026' })
  @IsString()
  @MinLength(6)
  @IsNotEmpty()
  password!: string;
}

export class OtpVerifyDto {
  @ApiProperty({ example: 'rajesh.k@techcorp.in' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  otp!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'rajesh.k@techcorp.in' })
  @IsEmail()
  @IsNotEmpty()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'a1b2c3d4e5f6...' })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({ example: 'NewSecret@2026' })
  @IsString()
  @MinLength(6)
  @IsNotEmpty()
  newPassword!: string;
}

export class InitiateEmployeeRegistrationDto {
  @ApiProperty({ example: 'TECHCORP' })
  @IsString()
  @IsNotEmpty()
  organizationCode!: string;

  @ApiProperty({ example: 'TC-1002' })
  @IsString()
  @IsNotEmpty()
  employeeCode!: string;

  @ApiProperty({ example: 'priya.s@techcorp.in' })
  @IsEmail()
  @IsNotEmpty()
  officialEmail!: string;

  @ApiPropertyOptional({
    example: '9820011002',
    description: '10-digit Indian WhatsApp mobile number to receive OTP via Gupshup and match with Knit HRMS',
  })
  @IsOptional()
  @IsString()
  mobileNumber?: string;
}

export class VerifyRegistrationOtpDto {
  @ApiProperty({ example: 'TECHCORP' })
  @IsString()
  @IsNotEmpty()
  organizationCode!: string;

  @ApiProperty({ example: 'TC-1002' })
  @IsString()
  @IsNotEmpty()
  employeeCode!: string;

  @ApiProperty({ example: 'priya.s@techcorp.in' })
  @IsEmail()
  @IsNotEmpty()
  officialEmail!: string;

  @ApiPropertyOptional({
    example: '9820011002',
    description: '10-digit Indian WhatsApp mobile number that received the OTP',
  })
  @IsOptional()
  @IsString()
  mobileNumber?: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @IsNotEmpty()
  otp!: string;
}

export class RegisterEmployeeDto {
  @ApiProperty({ example: 'TECHCORP' })
  @IsString()
  @IsNotEmpty()
  organizationCode!: string;

  @ApiProperty({ example: 'TC-1002' })
  @IsString()
  @IsNotEmpty()
  employeeCode!: string;

  @ApiProperty({ example: 'priya.s@techcorp.in' })
  @IsEmail()
  @IsNotEmpty()
  officialEmail!: string;

  @ApiPropertyOptional({
    example: '9820011002',
    description: '10-digit Indian WhatsApp mobile number verified via Gupshup OTP',
  })
  @IsOptional()
  @IsString()
  mobileNumber?: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @IsNotEmpty()
  otp!: string;

  @ApiProperty({
    example: 'SecurePass@2026',
    description:
      'Minimum 8 characters with at least 1 uppercase, 1 lowercase, 1 number, and 1 special character',
  })
  @IsString()
  @MinLength(8)
  @Matches(STRONG_PASSWORD_REGEX, { message: STRONG_PASSWORD_MESSAGE })
  @IsNotEmpty()
  password!: string;

  @ApiProperty({
    example: 'SecurePass@2026',
    description: 'Must match password exactly',
  })
  @IsString()
  @IsNotEmpty()
  confirmPassword!: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  consentTermsAccepted?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  consentDataSharingAccepted?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  consentCommunicationAccepted?: boolean;
}

export class AcceptSalaryDeductionUndertakingDto {
  @ApiProperty({
    example: true,
    description: 'Explicit acceptance of the HR Salary Deduction Undertaking',
  })
  @IsBoolean()
  accepted!: boolean;

  @ApiPropertyOptional({
    example: 'Vikram Joshi',
    description: 'Full name entered by employee as electronic signature confirmation',
  })
  @IsOptional()
  @IsString()
  signedName?: string;

  @ApiPropertyOptional({
    example: 'v1.0',
    description: 'Version identifier of the salary deduction undertaking',
  })
  @IsOptional()
  @IsString()
  consentVersion?: string;
}
