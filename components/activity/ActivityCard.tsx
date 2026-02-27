import Link from 'next/link';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { StravaSummaryActivity } from '@/types/strava';
import { Calendar, MapPin, Mountain, Clock } from 'lucide-react';
import RouteMap from './RouteMap';

interface ActivityCardProps {
  activity: StravaSummaryActivity;
}

function formatDistance(meters: number): string {
  const km = meters / 1000;
  return `${km.toFixed(2)} km`;
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function ActivityCard({ activity }: ActivityCardProps) {
  return (
    <Link href={`/activity/${activity.id}`}>
      <Card className="hover:shadow-lg transition-shadow cursor-pointer">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="truncate">{activity.name}</span>
            <span className="text-sm font-normal text-muted-foreground">
              {activity.sport_type}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Calendar className="h-4 w-4" />
            <span>{formatDate(activity.start_date_local)}</span>
          </div>

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4" />
            <span>{formatDistance(activity.distance)}</span>
          </div>

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>{formatDuration(activity.moving_time)}</span>
          </div>

          {activity.total_elevation_gain > 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Mountain className="h-4 w-4" />
              <span>{Math.round(activity.total_elevation_gain)}m elevation</span>
            </div>
          )}
        </CardContent>
        <CardFooter className="p-0">
          <RouteMap
            summaryPolyline={activity.map.summary_polyline}
            className="w-full h-32"
          />
        </CardFooter>
      </Card>
    </Link>
  );
}
