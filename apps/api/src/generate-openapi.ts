import * as fs from 'fs';
import * as path from 'path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { PrismaService } from './common/prisma.service';
import { buildSwaggerDocument } from './swagger.config';

async function generateOpenApiSpec() {
  // Ensure PrismaClient constructor has a syntactically valid URL without connecting
  process.env.DATABASE_URL =
    process.env.DATABASE_URL || 'postgresql://openapi:openapi@localhost:5432/dada_advisory';
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || 'dada_openapi_generation_placeholder_secret';

  // Bypass live database connection during static OpenAPI spec generation
  PrismaService.prototype.onModuleInit = async () => {};
  PrismaService.prototype.onModuleDestroy = async () => {};

  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();

  const document = buildSwaggerDocument(app);

  const outputPath = path.resolve(__dirname, '../../../docs/api/openapi.json');
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(document, null, 2) + '\n', 'utf8');

  await app.close();

  const pathCount = Object.keys(document.paths || {}).length;
  const schemaCount = Object.keys(document.components?.schemas || {}).length;
  // eslint-disable-next-line no-console
  console.log(
    `Generated OpenAPI ${document.openapi} specification at ${outputPath} (${pathCount} paths, ${schemaCount} schemas)`,
  );
}

generateOpenApiSpec().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to generate OpenAPI specification:', err);
  process.exit(1);
});
