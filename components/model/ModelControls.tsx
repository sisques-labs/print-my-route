'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { DEFAULT_MODEL_OPTIONS, ModelGenerationOptions } from '@/types/model';
import { RefreshCw } from 'lucide-react';

interface ModelControlsProps {
  options: Partial<ModelGenerationOptions>;
  onOptionsChange: (options: Partial<ModelGenerationOptions>) => void;
  onRegenerate: () => void;
  isRegenerating?: boolean;
}

export default function ModelControls({
  options,
  onOptionsChange,
  onRegenerate,
  isRegenerating = false,
}: ModelControlsProps) {
  const currentOptions = {
    ...DEFAULT_MODEL_OPTIONS,
    ...options,
  };

  const updateOption = (key: keyof ModelGenerationOptions, value: number) => {
    onOptionsChange({
      ...options,
      [key]: value,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Model Settings</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Max Print Height */}
        <div className="space-y-2">
          <div className="flex justify-between">
            <label className="text-sm font-medium">
              Max Print Height
            </label>
            <span className="text-sm text-muted-foreground">
              {currentOptions.maxPrintHeight}mm
            </span>
          </div>
          <Slider
            value={[currentOptions.maxPrintHeight]}
            onValueChange={([value]) => updateOption('maxPrintHeight', value)}
            min={5}
            max={30}
            step={1}
          />
          <p className="text-xs text-muted-foreground">
            Maximum height of the 3D print
          </p>
        </div>

        {/* Elevation Scale */}
        <div className="space-y-2">
          <div className="flex justify-between">
            <label className="text-sm font-medium">
              Elevation Exaggeration
            </label>
            <span className="text-sm text-muted-foreground">
              {currentOptions.elevationScale.toFixed(1)}x
            </span>
          </div>
          <Slider
            value={[currentOptions.elevationScale * 10]}
            onValueChange={([value]) => updateOption('elevationScale', value / 10)}
            min={5}
            max={30}
            step={1}
          />
          <p className="text-xs text-muted-foreground">
            Vertical exaggeration for better visibility
          </p>
        </div>

        {/* Hexagon Radius */}
        <div className="space-y-2">
          <div className="flex justify-between">
            <label className="text-sm font-medium">
              Hexagon Size
            </label>
            <span className="text-sm text-muted-foreground">
              {currentOptions.hexagonRadius}m
            </span>
          </div>
          <Slider
            value={[currentOptions.hexagonRadius]}
            onValueChange={([value]) => updateOption('hexagonRadius', value)}
            min={100}
            max={500}
            step={50}
          />
          <p className="text-xs text-muted-foreground">
            Size of each hexagon in the model
          </p>
        </div>

        {/* Base Plate Thickness */}
        <div className="space-y-2">
          <div className="flex justify-between">
            <label className="text-sm font-medium">
              Base Plate Thickness
            </label>
            <span className="text-sm text-muted-foreground">
              {currentOptions.basePlateThickness}mm
            </span>
          </div>
          <Slider
            value={[currentOptions.basePlateThickness]}
            onValueChange={([value]) => updateOption('basePlateThickness', value)}
            min={1}
            max={5}
            step={0.5}
          />
          <p className="text-xs text-muted-foreground">
            Thickness of the base plate
          </p>
        </div>

        {/* Regenerate Button */}
        <Button
          onClick={onRegenerate}
          disabled={isRegenerating}
          className="w-full"
          size="lg"
        >
          {isRegenerating ? (
            <>
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              Regenerating...
            </>
          ) : (
            <>
              <RefreshCw className="mr-2 h-4 w-4" />
              Regenerate Model
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
