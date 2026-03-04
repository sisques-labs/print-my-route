import { NextRequest, NextResponse } from 'next/server';
import { getUserIdFromCookie } from '@/lib/auth/cookies';
import { StravaClient } from '@/lib/strava/client';
import { generate3DModel, parseStravaStreams } from '@/lib/three/modelGenerator';
import { ModelGenerationOptions } from '@/types/model';

export async function POST(request: NextRequest) {
  try {
    // Get authenticated user
    const userId = await getUserIdFromCookie();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parse request body
    const body = await request.json();
    const { activityId, options } = body;

    if (!activityId) {
      return NextResponse.json(
        { error: 'Activity ID is required' },
        { status: 400 }
      );
    }

    console.log('Generating model for activity:', activityId);

    // Create Strava client
    const stravaClient = await StravaClient.fromUserId(userId);

    // Fetch activity streams
    const streams = await stravaClient.getActivityStreams(parseInt(activityId));

    if (!streams.latlng || !streams.altitude) {
      return NextResponse.json(
        { error: 'Activity missing required GPS or elevation data' },
        { status: 400 }
      );
    }

    // Parse streams to GPS points
    const gpsPoints = parseStravaStreams(streams);

    if (gpsPoints.length === 0) {
      return NextResponse.json(
        { error: 'No GPS points found in activity' },
        { status: 400 }
      );
    }

    // Generate 3D model
    const modelOptions: Partial<ModelGenerationOptions> = options || {};
    const meshData = await generate3DModel(gpsPoints, modelOptions);

    // Convert typed arrays to regular arrays for JSON serialization
    const response = {
      vertices: Array.from(meshData.vertices),
      indices: Array.from(meshData.indices),
      normals: meshData.normals ? Array.from(meshData.normals) : undefined,
      colors: meshData.colors ? Array.from(meshData.colors) : undefined,
      routeVertices: meshData.routeVertices ? Array.from(meshData.routeVertices) : undefined,
      routeIndices: meshData.routeIndices ? Array.from(meshData.routeIndices) : undefined,
      routeColors: meshData.routeColors ? Array.from(meshData.routeColors) : undefined,
      buildingVertices: meshData.buildingVertices ? Array.from(meshData.buildingVertices) : undefined,
      buildingIndices: meshData.buildingIndices ? Array.from(meshData.buildingIndices) : undefined,
      buildingColors: meshData.buildingColors ? Array.from(meshData.buildingColors) : undefined,
      stats: {
        totalVertices: meshData.vertices.length / 3,
        totalTriangles: meshData.indices.length / 3,
        gpsPoints: gpsPoints.length,
      },
    };

    return NextResponse.json(response);
  } catch (error: any) {
    console.error('Error generating 3D model:', error);
    return NextResponse.json(
      {
        error: 'Failed to generate 3D model',
        details: error.message,
      },
      { status: 500 }
    );
  }
}
