import { NestFactory } from "@nestjs/core";
import { AppModule } from "./workflows/app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.SAGA_HTTP_PORT ?? 3004);
}

void bootstrap();
