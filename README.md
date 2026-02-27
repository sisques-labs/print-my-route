# Print My Route 🏃‍♂️🚴‍♀️🗻

Transform your Strava activities into beautiful 3D printed memories with real elevation data!

## Features

- 🔐 **Secure Strava OAuth Integration** - Connect your Strava account safely
- 🗺️ **Interactive Route Visualization** - See your routes on 2D maps powered by Leaflet
- 🎨 **3D Model Generation** - Convert GPS data into stunning hexagonal 3D models
- ⛰️ **Real Elevation Data** - Actual elevation profiles mapped to hexagonal prisms
- 🎮 **Interactive 3D Preview** - Rotate, zoom, and inspect your model with React Three Fiber
- ⚙️ **Customizable Parameters** - Adjust height scale, hexagon size, and more
- 📥 **STL Export** - Download print-ready STL files for 3D printing
- 🎯 **Type-Safe** - Built with TypeScript for reliability

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript
- **Database**: PostgreSQL (via Prisma ORM v7 with driver adapters)
- **Auth**: Supabase
- **3D Rendering**: Three.js + React Three Fiber + Drei
- **Maps**: Leaflet + React Leaflet
- **UI**: Tailwind CSS + shadcn/ui
- **Geo Utilities**: proj4, geolib
- **Data Fetching**: SWR

## Getting Started

### Prerequisites

- Node.js 20+ and pnpm
- A Strava API application ([create one here](https://www.strava.com/settings/api))
- A Supabase project ([create one here](https://supabase.com))
- PostgreSQL database

### Installation

1. Clone the repository:
```bash
git clone <your-repo-url>
cd print-my-route
```

2. Install dependencies:
```bash
pnpm install
```

3. Set up environment variables:

The `.env` file has been created with placeholders. Edit it with your credentials:

```env
# Database (PostgreSQL via Supabase)
DATABASE_URL=postgresql://postgres.xxx:password@db.xxx.supabase.co:5432/postgres

# Supabase (for Auth)
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJxxx...
SUPABASE_SERVICE_ROLE_KEY=eyJxxx...

# Strava OAuth
NEXT_PUBLIC_STRAVA_CLIENT_ID=12345
STRAVA_CLIENT_SECRET=abc123...

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

**Important for Prisma 7:** This project uses Prisma 7 with PostgreSQL driver adapters. The connection is configured via `@prisma/adapter-pg` and the `pg` package (already installed).

4. Generate Prisma Client and set up the database:
```bash
pnpm db:generate
pnpm db:push
```

5. Start the development server:
```bash
pnpm dev
```

Visit [http://localhost:3000](http://localhost:3000) to see the app!

**Note:** You'll need to configure Supabase and Strava first (see sections below) before the app will work fully.

### Strava API Setup

1. Go to [Strava API Settings](https://www.strava.com/settings/api)
2. Create a new application
3. Set the **Authorization Callback Domain** to:
   - Development: `localhost:3000`
   - Production: `your-domain.com`
4. Note your **Client ID** and **Client Secret**
5. Set the required scopes: `activity:read_all`

### Supabase Setup

1. Create a new Supabase project
2. Go to **Settings** → **API** and copy:
   - Project URL (`NEXT_PUBLIC_SUPABASE_URL`)
   - Anon/Public Key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - Service Role Key (`SUPABASE_SERVICE_ROLE_KEY`)
3. The database schema will be created automatically via Prisma

## How It Works

1. **Authentication**: Users log in with Strava OAuth
2. **Activity Selection**: Browse your Strava activities
3. **Data Fetching**: Retrieve GPS coordinates and elevation data
4. **Coordinate Projection**: Convert GPS (lat/lng) to UTM coordinates (meters)
5. **Hexagonal Grid**: Generate hexagonal grid covering the route
6. **Elevation Mapping**: Interpolate elevation data to each hexagon
7. **3D Mesh Generation**: Build 3D geometry from hexagonal prisms
8. **Visualization**: Display interactive 3D model with Three.js
9. **STL Export**: Download binary STL file for 3D printing

## Available Scripts

- `pnpm dev` - Start development server
- `pnpm build` - Build for production
- `pnpm start` - Start production server
- `pnpm lint` - Run ESLint
- `pnpm db:generate` - Generate Prisma client
- `pnpm db:push` - Push schema to database
- `pnpm db:migrate` - Run migrations
- `pnpm db:studio` - Open Prisma Studio

## Deployment

### Vercel (Recommended)

1. Push your code to GitHub
2. Import the project in [Vercel](https://vercel.com)
3. Add environment variables
4. Deploy!

Make sure to update:
- `NEXT_PUBLIC_APP_URL` to your production domain
- `DATABASE_URL` to your production database
- Update Strava callback URL to match your domain

## 3D Printing Tips

- Use PLA or PETG filament for best results
- Recommended layer height: 0.2mm
- Infill: 15-20%
- Supports: Usually not needed (flat base plate)
- The default model dimensions are scaled for small desktop prints

## License

MIT License

---

Built with ❤️ for runners, cyclists, and 3D printing enthusiasts
