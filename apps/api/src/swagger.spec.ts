import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';
import { PrismaService } from './common/prisma.service';
import { buildSwaggerDocument } from './swagger.config';

describe('MINTBRIDGE Swagger / OpenAPI Specification', () => {
  it('generates a complete OpenAPI 3.0 document covering all MintBridge controllers, schemas, and security', async () => {
    process.env.DATABASE_URL =
      process.env.DATABASE_URL || 'postgresql://openapi:openapi@localhost:5432/dada_advisory';
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        onModuleInit: jest.fn(),
        onModuleDestroy: jest.fn(),
      })
      .compile();

    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    const doc = buildSwaggerDocument(app);

    expect(doc.openapi).toMatch(/^3\.0/);
    expect(doc.info.title).toContain('MINTBRIDGE');
    expect(doc.components?.securitySchemes?.bearer).toBeDefined();
    expect(doc.tags?.length).toBe(20);

    const paths = Object.keys(doc.paths);
    expect(paths.length).toBeGreaterThanOrEqual(55);

    const bodylessTriggerEndpoints = new Set(['POST /hrms/sync']);

    for (const [routePath, methods] of Object.entries(doc.paths)) {
      for (const [method, operation] of Object.entries<any>(methods)) {
        expect(operation.summary).toBeTruthy();
        expect(operation.tags?.length).toBeGreaterThan(0);

        const opKey = `${method.toUpperCase()} ${routePath}`;
        if (['post', 'put', 'patch'].includes(method) && !bodylessTriggerEndpoints.has(opKey)) {
          const schemaRef = operation.requestBody?.content?.['application/json']?.schema?.$ref;
          expect(schemaRef).toBeTruthy();
        }

        const successResponse = operation.responses?.['200'] || operation.responses?.['201'];
        expect(successResponse).toBeDefined();
      }
    }

    await app.close();
  });
});
