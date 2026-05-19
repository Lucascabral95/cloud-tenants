import { NestFactory } from "@nestjs/core";
import type { Server } from "node:http";
import { AppModule } from "./modules/app.module";

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) || parsed <= 0 ? fallback : parsed;
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableShutdownHooks();
  const server = app.getHttpServer() as Server;
  server.requestTimeout = parsePositiveInt(process.env.BILLING_HTTP_REQUEST_TIMEOUT_MS, 15_000);
  server.headersTimeout = parsePositiveInt(process.env.BILLING_HTTP_HEADERS_TIMEOUT_MS, 10_000);
  server.keepAliveTimeout = parsePositiveInt(process.env.BILLING_HTTP_KEEP_ALIVE_TIMEOUT_MS, 5_000);
  await app.listen(process.env.BILLING_HTTP_PORT ?? 3003);
}

void bootstrap();
