'use client';

import { use, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import Model3DViewer from '@/components/model/Model3DViewer';
import ModelControls from '@/components/model/ModelControls';
import RouteMap from '@/components/activity/RouteMap';
import ExportButton from '@/components/model/ExportButton';
import { ModelGenerationOptions } from '@/types/model';
import { toast } from 'sonner';

interface ActivityData {
  activity: any;
  streams: any;
}

interface ModelData {
  vertices: number[];
  indices: number[];
  normals?: number[];
  colors?: number[];
  routeVertices?: number[];
  routeIndices?: number[];
  routeColors?: number[];
  buildingVertices?: number[];
  buildingIndices?: number[];
  buildingColors?: number[];
  stats: {
    totalVertices: number;
    totalTriangles: number;
    gpsPoints: number;
  };
}

export default function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [activityData, setActivityData] = useState<ActivityData | null>(null);
  const [modelData, setModelData] = useState<ModelData | null>(null);
  const [modelOptions, setModelOptions] = useState<Partial<ModelGenerationOptions>>({});
  const [isLoadingActivity, setIsLoadingActivity] = useState(true);
  const [isGeneratingModel, setIsGeneratingModel] = useState(false);

  // Fetch activity data
  useEffect(() => {
    async function fetchActivity() {
      try {
        setIsLoadingActivity(true);
        const response = await fetch(`/api/strava/activity/${id}`);

        if (!response.ok) {
          throw new Error('Failed to fetch activity');
        }

        const data = await response.json();
        setActivityData(data);
      } catch (error) {
        console.error('Error fetching activity:', error);
        toast.error('Failed to load activity');
      } finally {
        setIsLoadingActivity(false);
      }
    }

    fetchActivity();
  }, [id]);

  // Generate initial model
  useEffect(() => {
    if (activityData && !modelData) {
      generateModel();
    }
  }, [activityData]);

  async function generateModel() {
    try {
      setIsGeneratingModel(true);
      toast.info('Generating 3D model...');

      const response = await fetch('/api/generate/model', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          activityId: id,
          options: modelOptions,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.details || 'Failed to generate model');
      }

      const data = await response.json();
      setModelData(data);
      toast.success('Model generated successfully!');
    } catch (error: any) {
      console.error('Error generating model:', error);
      toast.error(error.message || 'Failed to generate 3D model');
    } finally {
      setIsGeneratingModel(false);
    }
  }

  if (isLoadingActivity) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Skeleton className="h-8 w-64 mb-4" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Skeleton className="h-[600px]" />
          </div>
          <div>
            <Skeleton className="h-[400px]" />
          </div>
        </div>
      </div>
    );
  }

  if (!activityData) {
    return (
      <div className="container mx-auto px-4 py-8">
        <p>Activity not found</p>
      </div>
    );
  }

  const { activity } = activityData;

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button variant="outline" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold">{activity.name}</h1>
          <p className="text-muted-foreground">
            {activity.sport_type} • {(activity.distance / 1000).toFixed(2)} km
          </p>
        </div>
      </div>

      {/* 2D Map Preview */}
      <div className="mb-6">
        <h2 className="text-xl font-semibold mb-3">Route Map</h2>
        <RouteMap
          summaryPolyline={activity.map?.summary_polyline}
          className="h-64 w-full"
        />
      </div>

      {/* 3D Model Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 3D Viewer */}
        <div className="lg:col-span-2">
          <h2 className="text-xl font-semibold mb-3">3D Model Preview</h2>
          <div className="h-[600px]">
            {isGeneratingModel ? (
              <div className="w-full h-full flex items-center justify-center bg-muted rounded-lg">
                <div className="text-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                  <p className="text-sm text-muted-foreground">
                    Generating 3D model...
                  </p>
                </div>
              </div>
            ) : modelData ? (
              <Model3DViewer
                vertices={modelData.vertices}
                indices={modelData.indices}
                normals={modelData.normals}
                colors={modelData.colors}
                routeVertices={modelData.routeVertices}
                routeIndices={modelData.routeIndices}
                buildingVertices={modelData.buildingVertices}
                buildingIndices={modelData.buildingIndices}
                buildingColors={modelData.buildingColors}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">
                  Model not generated yet
                </p>
              </div>
            )}
          </div>

          {/* Model Stats */}
          {modelData && (
            <div className="mt-4 p-4 bg-muted rounded-lg">
              <h3 className="font-semibold mb-2">Model Statistics</h3>
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Vertices</p>
                  <p className="font-mono">{modelData.stats.totalVertices.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Triangles</p>
                  <p className="font-mono">{modelData.stats.totalTriangles.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">GPS Points</p>
                  <p className="font-mono">{modelData.stats.gpsPoints.toLocaleString()}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="space-y-4">
          <ModelControls
            options={modelOptions}
            onOptionsChange={setModelOptions}
            onRegenerate={generateModel}
            isRegenerating={isGeneratingModel}
          />

          {/* Export Button */}
          {modelData && (
            <ExportButton
              vertices={modelData.vertices}
              indices={modelData.indices}
              normals={modelData.normals}
              activityName={activity.name}
            />
          )}
        </div>
      </div>
    </div>
  );
}
