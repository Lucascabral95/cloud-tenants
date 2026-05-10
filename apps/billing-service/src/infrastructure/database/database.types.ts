export interface DatabaseQueryResultRow {
  [columnName: string]: unknown;
}

export interface DatabaseQueryConfig {
  name?: string;
  text: string;
  values?: readonly unknown[];
}

export interface DatabaseQueryResult<TRow extends DatabaseQueryResultRow = DatabaseQueryResultRow> {
  readonly command?: string;
  readonly rowCount: number | null;
  readonly rows: TRow[];
}

export interface DatabasePoolClient {
  query<TRow extends DatabaseQueryResultRow = DatabaseQueryResultRow>(
    query: DatabaseQueryConfig
  ): Promise<DatabaseQueryResult<TRow>>;
  release(): void;
}

export interface DatabasePool {
  query<TRow extends DatabaseQueryResultRow = DatabaseQueryResultRow>(
    query: DatabaseQueryConfig
  ): Promise<DatabaseQueryResult<TRow>>;
  connect(): Promise<DatabasePoolClient>;
  end(): Promise<void>;
}

export interface DatabasePoolConfiguration {
  application_name: string;
  connectionString: string;
  max: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
  ssl?: {
    rejectUnauthorized: boolean;
  };
}

export interface DatabasePoolConstructor {
  new (configuration: DatabasePoolConfiguration): DatabasePool;
}

export type DatabaseExecutor = DatabasePool | DatabasePoolClient;
