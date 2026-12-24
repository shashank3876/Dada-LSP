import { Controller, Post, Body, Get, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import {
  LoginDto,
  OtpVerifyDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  RegisterEmployeeDto,
  InitiateEmployeeRegistrationDto,
  VerifyRegistrationOtpDto,
  AcceptSalaryDeductionUndertakingDto,
} from './dto/login.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  @ApiOperation({ summary: 'Login with email and password (Rate limited & lockout protected)' })
  @ApiCreatedResponse({ description: 'JWT accessToken and user summary' })
  login(@Body() loginDto: LoginDto, @Req() req: any) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    return this.authService.login(loginDto, String(ip));
  }

  @Post('verify-otp')
  @ApiOperation({ summary: 'Verify mock OTP (use demo OTP: 123456)' })
  @ApiCreatedResponse({ description: 'JWT accessToken and user summary' })
  verifyOtp(@Body() dto: OtpVerifyDto, @Req() req: any) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    return this.authService.verifyOtp(dto, String(ip));
  }

  @Post('forgot-password')
  @ApiOperation({ summary: 'Request password reset token (Enumeration-safe)' })
  @ApiCreatedResponse({ description: 'Enumeration-safe reset acknowledgment' })
  forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: any) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    return this.authService.forgotPassword(dto, String(ip));
  }

  @Post('reset-password')
  @ApiOperation({ summary: 'Reset password with cryptographic token' })
  @ApiCreatedResponse({ description: 'Password updated successfully' })
  resetPassword(@Body() dto: ResetPasswordDto, @Req() req: any) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    return this.authService.resetPassword(dto, String(ip));
  }

  @Post('initiate-registration')
  @ApiOperation({ summary: 'Initiate employee registration and dispatch Gupshup WhatsApp & Email OTP' })
  @ApiCreatedResponse({ description: 'Dual Gupshup WhatsApp/Email OTP dispatched' })
  initiateRegistration(@Body() dto: InitiateEmployeeRegistrationDto, @Req() req: any) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    return this.authService.initiateEmployeeRegistration(dto, String(ip));
  }

  @Post('verify-registration-otp')
  @ApiOperation({ summary: 'Verify registration WhatsApp OTP, store phone as verified, and match against Knit HRMS' })
  @ApiCreatedResponse({ description: 'OTP verified, phone stored as verified, and Knit HRMS match status returned' })
  verifyRegistrationOtp(@Body() dto: VerifyRegistrationOtpDto, @Req() req: any) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    return this.authService.verifyRegistrationOtp(dto, String(ip));
  }

  @Post('register-employee')
  @ApiOperation({ summary: 'Verify registration OTP, enforce Knit HRMS mobile match, and create active employee account' })
  @ApiCreatedResponse({ description: 'Employee account activated and JWT issued' })
  registerEmployee(@Body() dto: RegisterEmployeeDto, @Req() req: any) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    return this.authService.registerEmployee(dto, String(ip));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current logged in user profile' })
  @ApiOkResponse({ description: 'Authenticated user profile' })
  getProfile(@CurrentUser() user: any) {
    return this.authService.getProfile(user.id);
  }

  @Post('salary-deduction-undertaking')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Record employee HR Salary Deduction Undertaking acceptance' })
  @ApiCreatedResponse({ description: 'Salary deduction undertaking recorded' })
  acceptSalaryDeductionUndertaking(
    @CurrentUser() user: any,
    @Body() dto: AcceptSalaryDeductionUndertakingDto,
    @Req() req: any,
  ) {
    const ip = req?.ip || req?.headers?.['x-forwarded-for'] || '127.0.0.1';
    const userAgent = req?.headers?.['user-agent'] || 'DADA_PORTAL_WEB';
    return this.authService.acceptSalaryDeductionUndertaking(
      user.id,
      dto,
      String(ip),
      String(userAgent),
    );
  }
}
