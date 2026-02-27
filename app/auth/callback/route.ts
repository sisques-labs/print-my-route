import { NextResponse } from 'next/server';
import { exchangeCodeForTokens } from '@/lib/strava/oauth';
import { setUserIdCookie } from '@/lib/auth/cookies';
import prisma from '@/lib/prisma';
import { randomUUID } from 'crypto';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const error = requestUrl.searchParams.get('error');

  // Handle OAuth error
  if (error) {
    console.error('Strava OAuth error:', error);
    return NextResponse.redirect(new URL('/?error=auth_failed', requestUrl.origin));
  }

  if (!code) {
    return NextResponse.redirect(new URL('/?error=no_code', requestUrl.origin));
  }

  try {
    // Exchange code for Strava tokens
    const stravaTokens = await exchangeCodeForTokens(code);

    console.log('Strava tokens received for athlete:', stravaTokens.athlete.id);

    // Check if user already exists by Strava athlete ID
    let profile = await prisma.profile.findFirst({
      where: {
        stravaAthleteId: BigInt(stravaTokens.athlete.id),
      },
    });

    if (profile) {
      // Update existing profile
      console.log('Updating existing profile:', profile.id);
      profile = await prisma.profile.update({
        where: { id: profile.id },
        data: {
          stravaAccessToken: stravaTokens.access_token,
          stravaRefreshToken: stravaTokens.refresh_token,
          stravaTokenExpiresAt: new Date(stravaTokens.expires_at * 1000),
          stravaAthleteData: stravaTokens.athlete,
          updatedAt: new Date(),
        },
      });
    } else {
      // Create new profile
      const newUserId = randomUUID();
      console.log('Creating new profile:', newUserId);

      profile = await prisma.profile.create({
        data: {
          id: newUserId,
          stravaAthleteId: BigInt(stravaTokens.athlete.id),
          stravaAccessToken: stravaTokens.access_token,
          stravaRefreshToken: stravaTokens.refresh_token,
          stravaTokenExpiresAt: new Date(stravaTokens.expires_at * 1000),
          stravaAthleteData: stravaTokens.athlete,
        },
      });
    }

    // Redirect to dashboard with cookie
    const redirectUrl = new URL('/dashboard', requestUrl.origin);
    console.log('Setting cookie and redirecting to:', redirectUrl.toString());

    const response = NextResponse.redirect(redirectUrl);

    // Set user ID cookie directly on the response
    response.cookies.set('user_id', profile.id, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('Error during Strava OAuth callback:', error);
    return NextResponse.redirect(
      new URL('/?error=callback_failed', requestUrl.origin)
    );
  }
}
