import type { SQLiteColumnBuilders } from "drizzle-orm/sqlite-core/columns/all";

export const rowTimestampColumns = (t: SQLiteColumnBuilders) => ({
  rowCreatedAt: t.integer({ mode: "timestamp" }).$defaultFn(() => new Date()),
  rowUpdatedAt: t
    .integer({ mode: "timestamp" })
    .$defaultFn(() => new Date())
    .$onUpdate(() => new Date()),
});

export const recordTimestampColumns = (t: SQLiteColumnBuilders) => ({
  dataCreatedAt: t.integer({ mode: "timestamp" }).notNull(),
  dataUpdatedAt: t.integer({ mode: "timestamp" }).notNull(),
});
