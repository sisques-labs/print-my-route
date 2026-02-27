// Strava API Types

export interface StravaAthlete {
  id: number;
  username: string;
  firstname: string;
  lastname: string;
  profile_medium: string;
  profile: string;
  city: string;
  state: string;
  country: string;
}

export interface StravaSummaryActivity {
  id: number;
  name: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  total_elevation_gain: number;
  type: string;
  sport_type: string;
  start_date: string;
  start_date_local: string;
  timezone: string;
  start_latlng: [number, number] | null;
  end_latlng: [number, number] | null;
  map: {
    id: string;
    summary_polyline: string;
    resource_state: number;
  };
  average_speed: number;
  max_speed: number;
  has_heartrate: boolean;
  elev_high?: number;
  elev_low?: number;
}

export interface StravaDetailedActivity extends StravaSummaryActivity {
  description: string;
  calories: number;
  device_name: string;
  embed_token: string;
  photos: {
    count: number;
    primary: any;
  };
  gear: any;
  segment_efforts: any[];
}

export interface StravaStream {
  type: string;
  data: any[];
  series_type: string;
  original_size: number;
  resolution: string;
}

export interface StravaStreamsResponse {
  latlng?: StravaStream;
  altitude?: StravaStream;
  time?: StravaStream;
  distance?: StravaStream;
  velocity_smooth?: StravaStream;
}

export interface StravaTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete: StravaAthlete;
}

export interface StravaOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}
