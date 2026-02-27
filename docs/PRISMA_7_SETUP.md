# Prisma 7 Configuration Guide

This project uses **Prisma ORM v7** which has significant changes from previous versions.

## Key Changes in Prisma 7

### 1. Driver Adapters Required

Prisma 7 requires driver adapters for all database connections. We use the PostgreSQL adapter.

**Installed packages:**
- `@prisma/adapter-pg` - PostgreSQL adapter
- `pg` - PostgreSQL driver
- `@types/pg` - TypeScript types

### 2. Configuration Structure

```
prisma/
  ├── schema.prisma       # Database schema (no URL here!)
  └── prisma.config.ts    # Database URL configuration
```

### 3. Client Initialization

**Old way (Prisma 5/6):**
```typescript
const prisma = new PrismaClient();
```

**New way (Prisma 7):**
```typescript
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });
```

## Schema Configuration

### prisma/schema.prisma

```prisma
datasource db {
  provider = "postgresql"
  // No url property - configured in prisma.config.ts
}

generator client {
  provider = "prisma-client-js"
}
```

### prisma.config.ts

```typescript
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
```

## Environment Variables

```env
DATABASE_URL=postgresql://user:password@host:5432/database
```

## Common Commands

```bash
# Generate Prisma Client
pnpm db:generate

# Push schema to database (development)
pnpm db:push

# Create migration
pnpm db:migrate

# Open Prisma Studio
pnpm db:studio
```

## Troubleshooting

### Error: "Unknown property X provided to PrismaClient constructor"

**Solution:** Make sure you're using the `adapter` property, not `url`, `datasourceUrl`, or `datasources`.

### Error: "PrismaClient needs to be constructed with a non-empty, valid PrismaClientOptions"

**Solution:** Ensure you're passing the adapter:
```typescript
new PrismaClient({ adapter })
```

### Error: "Cannot find module '.prisma/client/default'"

**Solution:** Generate the Prisma Client:
```bash
pnpm db:generate
```

## Resources

- [Prisma 7 Upgrade Guide](https://www.prisma.io/docs/orm/more/upgrade-guides/upgrading-versions/upgrading-to-prisma-7)
- [Prisma Client API Reference](https://www.prisma.io/docs/orm/reference/prisma-client-reference)
- [PostgreSQL Driver Adapter](https://www.prisma.io/docs/orm/overview/databases/postgresql)

## Migration from Prisma 6

If migrating from Prisma 6:

1. Install adapter packages:
   ```bash
   pnpm add @prisma/adapter-pg pg
   pnpm add -D @types/pg
   ```

2. Update `schema.prisma` - remove `url` from datasource

3. Update client initialization to use adapter

4. Regenerate client:
   ```bash
   pnpm db:generate
   ```
