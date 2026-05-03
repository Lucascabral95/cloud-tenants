import { Global, Module } from "@nestjs/common";
import { DATABASE_POOL } from "./database.constants";
import { databasePoolProvider } from "./database.provider";
import { DatabaseService } from "./database.service";
import { UnitOfWork } from "./unit-of-work";

@Global()
@Module({
  providers: [databasePoolProvider, DatabaseService, UnitOfWork],
  exports: [DATABASE_POOL, DatabaseService, UnitOfWork]
})
export class DatabaseModule {}
