import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

export const SWAGGER_DOCS_PATH = 'api/docs';
export const SWAGGER_JSON_PATH = 'api/docs-json';
export const SWAGGER_YAML_PATH = 'api/docs-yaml';

export function buildSwaggerDocument(app: INestApplication): OpenAPIObject {
  const description = [
    '**MINTBRIDGE** (*A product of Dada Advisory Services LLP*) — Full-stack **Lending Service Provider (LSP)** REST API connecting Corporate Employers, Employees, and RBI-Regulated Partner NBFCs for **Earned Wage Access (EWA)** and **Corporate Payroll Loans**.',
    '',
    '### Statutory RBI Digital Lending Boundary',
    '- **Zero Custody of Funds:** MintBridge never receives, holds, pools, or routes borrower loan funds.',
    '- **Direct NBFC Disbursement:** Partner NBFCs perform final credit underwriting, issue Key Fact Statements (KFS), and disburse directly to verified employee salary bank accounts.',
    '- **Direct Employer Remittance:** Corporate employers deduct scheduled installments at payroll cutoff and remit directly to partner NBFC escrow accounts.',
    '- **Zero Raw Aadhaar Storage:** Digital KYC runs via Direct NSDL PAN, MeitY DigiLocker OAuth 2.0 signed XML, WebRTC Liveness, and Penny-Drop, sealed in an `AES-256-GCM` + AWS Mumbai (`ap-south-1`) `SSE-KMS` Vault.',
    '',
    '### Monetary Convention',
    '- Every monetary field suffixed with `Paise` is stored and transmitted as **integer paise** (`100 paise = ₹1.00 INR`).',
  ].join('\n');

  const config = new DocumentBuilder()
    .setTitle('MINTBRIDGE — LSP Corporate Lending Platform API')
    .setDescription(description)
    .setVersion('1.0.1')
    .setContact('Dada Advisory Services LLP', 'https://mintbridge.in', 'support@mintbridge.in')
    .addServer('http://localhost:3001', 'Local Development Server')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Enter JWT accessToken obtained from POST /auth/login or POST /auth/verify-otp',
        in: 'header',
      },
      'bearer',
    )
    .addTag('System', 'Service liveness and API health probes')
    .addTag('Authentication', 'Rate-limited JWT login, dual SMS/Email OTP registration, password recovery, and user profile')
    .addTag('Eligibility', 'Tenant-scoped EWA and Corporate Payroll Loan eligibility calculators')
    .addTag('Earned Wage Access (EWA)', 'On-demand earned wage withdrawal origination')
    .addTag('Corporate Payroll Loans', 'Reducing-balance EMI calculator and multi-month loan origination')
    .addTag('Loan Applications', 'Application tracking, KFS terms, active loans, and validated state machine')
    .addTag('KYC & Verification', 'Direct NSDL PAN, MeitY DigiLocker OAuth 2.0, WebRTC Liveness, Penny Drop, and S3 SSE-KMS Vault')
    .addTag('Account Aggregator (Cashflow)', 'Direct RBI Account Aggregator (Setu AA / Finvu) FIP consent & 6-month salary cashflow analyzer')
    .addTag('Business Rules Engine (BRE)', 'In-house 4-stage deterministic BRE (knockouts, identity cross-match, FOIR math, risk-tier pricing & NBFC routing)')
    .addTag('NBFC Partners & Webhooks', 'Partner NBFC configurations, signed webhook receiver, and NBFC/Admin simulator')
    .addTag('Organizations', 'Corporate employer onboarding and organization directory')
    .addTag('HRMS Integration', 'Tenant-scoped HRMS connector status and bidirectional roster/attendance sync')
    .addTag('Corporate Policies', 'Organization EWA caps, freeze windows, FOIR limits, and provisional loan tenures')
    .addTag('Employees', 'Tenant-isolated employee roster, batch CSV/JSON import, and masked PII details')
    .addTag('Salary', 'Tenant-scoped monthly gross/net salary breakdown ledger')
    .addTag('Attendance', 'Monthly attendance ledger and HR corrections with overdraw safeguards')
    .addTag('Corporate Payroll Batches', 'Cutoff salary deduction batch generation and CSV payroll export')
    .addTag('Payroll Deduction Reconciliation', 'Employer UTR remittance matching and exception resolution')
    .addTag('Reports & Portfolio Analytics', 'Executive LSP portfolio KPIs and Corporate HR dashboard metrics')
    .addTag('Audit Trail', 'Immutable, tenant-scoped compliance and operational audit log events')
    .build();

  return SwaggerModule.createDocument(app, config, {
    operationIdFactory: (controllerKey: string, methodKey: string) =>
      `${controllerKey.replace(/Controller$/, '')}_${methodKey}`,
  });
}

export function setupSwagger(app: INestApplication): OpenAPIObject {
  const document = buildSwaggerDocument(app);

  SwaggerModule.setup(SWAGGER_DOCS_PATH, app, document, {
    jsonDocumentUrl: SWAGGER_JSON_PATH,
    yamlDocumentUrl: SWAGGER_YAML_PATH,
    customSiteTitle: 'MINTBRIDGE — OpenAPI / Swagger Docs',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      docExpansion: 'list',
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
  });

  return document;
}
