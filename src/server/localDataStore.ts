/**
 * localDataStore facade
 * Re-exports database connection, migrations, server profiles, price calculations,
 * and modular query modules to preserve complete backwards compatibility across the codebase.
 */

export * from "./db/connection.js";
export * from "./db/migrations.js";
export * from "./db/serverProfiles.js";
export * from "./db/priceCalculator.js";
export * from "./db/tokenRepository.js";
export * from "./db/dofusbookAnalyzer.js";
export * from "./db/types.js";
export * from "./db/queries/items.js";
export * from "./db/queries/market.js";
export * from "./db/queries/sync.js";
