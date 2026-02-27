import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

const prismaClientSingleton = () => {
  // Create PostgreSQL connection pool with SSL configuration
  // Remove sslmode from connection string to use our explicit ssl config
  const connectionString = process.env.DATABASE_URL?.replace(/[?&]sslmode=[^&]+/, '');

  const pool = new Pool({
    connectionString,
    ssl: {
      rejectUnauthorized: false, // Accept self-signed certificates
    },
  });

  // Create Prisma adapter
  const adapter = new PrismaPg(pool);

  // Create Prisma Client with adapter
  return new PrismaClient({ adapter });
};

declare global {
  var prismaGlobal: undefined | ReturnType<typeof prismaClientSingleton>;
}

const prisma = globalThis.prismaGlobal ?? prismaClientSingleton();

export default prisma;

if (process.env.NODE_ENV !== 'production') globalThis.prismaGlobal = prisma;
