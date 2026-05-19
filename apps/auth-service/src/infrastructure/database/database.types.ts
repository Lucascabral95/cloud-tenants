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
  on(event: "error", listener: (error: Error) => void): void;
  readonly totalCount: number;
  readonly idleCount: number;
  readonly waitingCount: number;
  readonly options?: {
    readonly max?: number;
    readonly min?: number;
  };
}

export interface DatabasePoolConfiguration {
  application_name: string;
  connectionString: string;
  max: number;
  min?: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
  maxLifetimeSeconds?: number;
  maxUses?: number;
  query_timeout?: number;
  statement_timeout?: number;
  idle_in_transaction_session_timeout?: number;
  keepAlive?: boolean;
  allowExitOnIdle?: boolean;
  ssl?: {
    rejectUnauthorized: boolean;
  };
}

export interface DatabasePoolConstructor {
  new (configuration: DatabasePoolConfiguration): DatabasePool;
}

export type DatabaseExecutor = DatabasePool | DatabasePoolClient;
