import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiParam } from '@nestjs/swagger';
import { ReconciliationService } from './reconciliation.service';
import { ResolveExceptionDto, UploadRemittanceDto } from '../../common/dto/request-dtos';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Payroll Deduction Reconciliation')
@Controller('reconciliation')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ReconciliationController {
  constructor(private readonly service: ReconciliationService) {}

  @Get('remittances')
  @ApiOperation({ summary: 'List remittances and UTR confirmations' })
  @ApiOkResponse({ description: 'List of employer remittances' })
  getRemittances(@CurrentUser() user: any) {
    const orgId = user.role.startsWith('HR_') ? user.organizationId : undefined;
    return this.service.getRemittances(orgId);
  }

  @Get('exceptions')
  @ApiOperation({ summary: 'List all open and resolved reconciliation exceptions' })
  @ApiOkResponse({ description: 'List of reconciliation exceptions' })
  getExceptions(@CurrentUser() user: any) {
    const orgId = user?.role?.startsWith('HR_') ? user.organizationId : undefined;
    return this.service.getExceptions(orgId);
  }

  @Post('upload-remittance')
  @ApiOperation({ summary: 'Upload employer remittance information with UTR (Tenant Scoped)' })
  @ApiCreatedResponse({ description: 'Remittance recorded and reconciled' })
  uploadRemittance(
    @CurrentUser() user: any,
    @Body() body: UploadRemittanceDto,
  ) {
    return this.service.uploadRemittance(body, user);
  }

  @Post('exceptions/:id/resolve')
  @ApiOperation({ summary: 'Resolve a reconciliation exception' })
  @ApiParam({ name: 'id', description: 'ReconciliationException UUID' })
  @ApiCreatedResponse({ description: 'Exception marked resolved' })
  resolveException(@Param('id') id: string, @Body() body: ResolveExceptionDto) {
    return this.service.resolveException(id, body.notes);
  }
}
