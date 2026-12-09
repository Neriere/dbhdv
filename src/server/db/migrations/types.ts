import type { Client } from "@libsql/client";

export interface Migration {
  id: string;
  description: string;
  up: (db: Client) => Promise<void>;
}

export interface MigrationRecord {
  id: string;
  applied_at: number;
}
