import { refreshStravaToken } from './oauth';
import prisma from '@/lib/prisma';
import { StravaSummaryActivity, StravaDetailedActivity, StravaStreamsResponse } from '@/types/strava';

const STRAVA_API_BASE = 'https://www.strava.com/api/v3';

export class StravaClient {
  private accessToken: string;
  private refreshToken: string;
  private expiresAt: Date;
  private userId: string;

  constructor(accessToken: string, refreshToken: string, expiresAt: Date, userId: string) {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    this.expiresAt = expiresAt;
    this.userId = userId;
  }

  static async fromUserId(userId: string): Promise<StravaClient> {
    const profile = await prisma.profile.findUnique({
      where: { id: userId },
      select: {
        stravaAccessToken: true,
        stravaRefreshToken: true,
        stravaTokenExpiresAt: true,
      },
    });

    if (!profile || !profile.stravaAccessToken || !profile.stravaRefreshToken || !profile.stravaTokenExpiresAt) {
      throw new Error('Strava credentials not found for user');
    }

    return new StravaClient(
      profile.stravaAccessToken,
      profile.stravaRefreshToken,
      profile.stravaTokenExpiresAt,
      userId
    );
  }

  private async ensureValidToken(): Promise<void> {
    const now = new Date();

    // Refresh if token expires in less than 5 minutes
    if (this.expiresAt.getTime() - now.getTime() < 5 * 60 * 1000) {
      const tokens = await refreshStravaToken(this.refreshToken);

      this.accessToken = tokens.access_token;
      this.refreshToken = tokens.refresh_token;
      this.expiresAt = new Date(tokens.expires_at * 1000);

      // Update tokens in database
      await prisma.profile.update({
        where: { id: this.userId },
        data: {
          stravaAccessToken: this.accessToken,
          stravaRefreshToken: this.refreshToken,
          stravaTokenExpiresAt: this.expiresAt,
          updatedAt: new Date(),
        },
      });
    }
  }

  private async makeRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    await this.ensureValidToken();

    const response = await fetch(`${STRAVA_API_BASE}${endpoint}`, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${this.accessToken}`,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Strava API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  async getActivities(page: number = 1, perPage: number = 30): Promise<StravaSummaryActivity[]> {
    return this.makeRequest<StravaSummaryActivity[]>(
      `/athlete/activities?page=${page}&per_page=${perPage}`
    );
  }

  async getActivity(id: number): Promise<StravaDetailedActivity> {
    return this.makeRequest<StravaDetailedActivity>(`/activities/${id}`);
  }

  async getActivityStreams(
    id: number,
    keys: string[] = ['latlng', 'altitude', 'time', 'distance']
  ): Promise<StravaStreamsResponse> {
    const streams = await this.makeRequest<any[]>(
      `/activities/${id}/streams?keys=${keys.join(',')}`
    );

    // Convert array response to object with stream types as keys
    const result: StravaStreamsResponse = {};

    // Handle both array and object responses from Strava API
    if (Array.isArray(streams)) {
      streams.forEach((stream) => {
        if (stream.type === 'latlng') result.latlng = stream;
        if (stream.type === 'altitude') result.altitude = stream;
        if (stream.type === 'time') result.time = stream;
        if (stream.type === 'distance') result.distance = stream;
        if (stream.type === 'velocity_smooth') result.velocity_smooth = stream;
      });
    } else {
      // If key_by_type was used, streams is already an object
      return streams as StravaStreamsResponse;
    }

    return result;
  }
}
