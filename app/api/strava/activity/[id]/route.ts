import { NextRequest, NextResponse } from 'next/server';
import { getUserIdFromCookie } from '@/lib/auth/cookies';
import { StravaClient } from '@/lib/strava/client';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Get authenticated user
    const userId = await getUserIdFromCookie();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const activityId = parseInt(id);

    if (isNaN(activityId)) {
      return NextResponse.json({ error: 'Invalid activity ID' }, { status: 400 });
    }

    // Create Strava client
    const stravaClient = await StravaClient.fromUserId(userId);

    // Fetch activity details and streams
    const [activity, streams] = await Promise.all([
      stravaClient.getActivity(activityId),
      stravaClient.getActivityStreams(activityId),
    ]);

    return NextResponse.json({ activity, streams });
  } catch (error) {
    console.error('Error fetching Strava activity:', error);
    return NextResponse.json(
      { error: 'Failed to fetch activity' },
      { status: 500 }
    );
  }
}
