import { Mountain, Bike, MapPin, Printer } from "lucide-react";
import StravaLoginButton from "@/components/auth/StravaLoginButton";

export default function Home() {
  return (
    <div className="container mx-auto px-4">
      {/* Hero Section */}
      <section className="py-20 text-center">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-5xl font-bold mb-6">
            Transform Your Strava Routes into 3D Art
          </h1>
          <p className="text-xl text-muted-foreground mb-8">
            Turn your favorite running and cycling activities into beautiful, tangible 3D printed memories with real elevation data.
          </p>
          <StravaLoginButton size="lg" />
        </div>
      </section>

      {/* Features */}
      <section className="py-16 grid md:grid-cols-2 lg:grid-cols-4 gap-8">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <Mountain className="h-8 w-8 text-primary" />
          </div>
          <h3 className="font-semibold mb-2">Real Elevation</h3>
          <p className="text-sm text-muted-foreground">
            Your route's actual elevation profile mapped to 3D hexagons
          </p>
        </div>

        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <MapPin className="h-8 w-8 text-primary" />
          </div>
          <h3 className="font-semibold mb-2">GPS Accurate</h3>
          <p className="text-sm text-muted-foreground">
            Precise route representation from your Strava GPS data
          </p>
        </div>

        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <Bike className="h-8 w-8 text-primary" />
          </div>
          <h3 className="font-semibold mb-2">Any Activity</h3>
          <p className="text-sm text-muted-foreground">
            Works with runs, rides, hikes, and more from your Strava account
          </p>
        </div>

        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <Printer className="h-8 w-8 text-primary" />
          </div>
          <h3 className="font-semibold mb-2">Print Ready</h3>
          <p className="text-sm text-muted-foreground">
            Download STL files ready for your 3D printer
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 max-w-3xl mx-auto">
        <h2 className="text-3xl font-bold text-center mb-12">How It Works</h2>
        <div className="space-y-8">
          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
              1
            </div>
            <div>
              <h3 className="font-semibold mb-2">Connect Your Strava Account</h3>
              <p className="text-muted-foreground">
                Securely authenticate with Strava to access your activities
              </p>
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
              2
            </div>
            <div>
              <h3 className="font-semibold mb-2">Select Your Activity</h3>
              <p className="text-muted-foreground">
                Choose any activity from your Strava history with GPS data
              </p>
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
              3
            </div>
            <div>
              <h3 className="font-semibold mb-2">Customize Your Model</h3>
              <p className="text-muted-foreground">
                Adjust height scale, hexagon size, and other parameters
              </p>
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
              4
            </div>
            <div>
              <h3 className="font-semibold mb-2">Download & Print</h3>
              <p className="text-muted-foreground">
                Export your 3D model as STL and send it to your 3D printer
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
