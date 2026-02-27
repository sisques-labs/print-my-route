/**
 * External elevation APIs to get topographic data for the entire terrain
 * This allows us to create accurate 3D terrain models, not just route elevation
 */

export interface ElevationPoint {
  lat: number;
  lng: number;
  elevation: number;
}

/**
 * Fetches elevation data from OpenTopography API (high quality DEM data)
 * https://opentopography.org/developers
 * Uses SRTMGL1 (30m resolution) global dataset
 */
export async function fetchElevationOpenTopography(
  points: Array<{ lat: number; lng: number }>
): Promise<ElevationPoint[]> {
  console.log(`Fetching elevation for ${points.length} points from OpenTopography...`);

  // OpenTopography allows bulk point queries
  // We'll use their point query API with SRTMGL1 dataset
  const API_KEY = process.env.OPENTOPOGRAPHY_API_KEY || 'demoapikeyot2022'; // demo key for testing

  const results: ElevationPoint[] = [];
  const batchSize = 100; // Process in batches

  for (let i = 0; i < points.length; i += batchSize) {
    const batch = points.slice(i, i + batchSize);

    try {
      // Create bulk request
      const locations = batch.map(p => `${p.lng},${p.lat}`).join('|');

      const url = new URL('https://portal.opentopography.org/API/globaldem');
      url.searchParams.append('demtype', 'SRTMGL1'); // 30m resolution global dataset
      url.searchParams.append('south', String(Math.min(...batch.map(p => p.lat)) - 0.01));
      url.searchParams.append('north', String(Math.max(...batch.map(p => p.lat)) + 0.01));
      url.searchParams.append('west', String(Math.min(...batch.map(p => p.lng)) - 0.01));
      url.searchParams.append('east', String(Math.max(...batch.map(p => p.lng)) + 0.01));
      url.searchParams.append('outputFormat', 'GTiff');
      url.searchParams.append('API_Key', API_KEY);

      // Note: OpenTopography returns a GeoTIFF, not individual points
      // For individual points, we'll use the point query endpoint instead
      const pointPromises = batch.map(async (point) => {
        const pointUrl = new URL('https://portal.opentopography.org/API/globaldem');
        pointUrl.searchParams.append('demtype', 'SRTMGL1');
        pointUrl.searchParams.append('south', String(point.lat - 0.0001));
        pointUrl.searchParams.append('north', String(point.lat + 0.0001));
        pointUrl.searchParams.append('west', String(point.lng - 0.0001));
        pointUrl.searchParams.append('east', String(point.lng + 0.0001));
        pointUrl.searchParams.append('outputFormat', 'AAIGrid'); // ASCII grid for easy parsing
        pointUrl.searchParams.append('API_Key', API_KEY);

        try {
          const response = await fetch(pointUrl.toString());

          if (!response.ok) {
            console.warn(`OpenTopography API error for point: ${response.status}`);
            return { lat: point.lat, lng: point.lng, elevation: 0 };
          }

          const text = await response.text();

          // Parse AAIGrid format
          // Format: ncols, nrows, xllcorner, yllcorner, cellsize, NODATA_value, then data
          const lines = text.trim().split('\n');
          const dataLineIndex = lines.findIndex(line => !line.toLowerCase().includes('cols') &&
                                                          !line.toLowerCase().includes('corner') &&
                                                          !line.toLowerCase().includes('cellsize') &&
                                                          !line.toLowerCase().includes('nodata'));

          if (dataLineIndex >= 0) {
            const values = lines[dataLineIndex].trim().split(/\s+/).map(Number);
            const elevation = values.find(v => v !== -9999) || 0; // -9999 is NODATA
            return { lat: point.lat, lng: point.lng, elevation };
          }

          return { lat: point.lat, lng: point.lng, elevation: 0 };
        } catch (error) {
          console.warn('Error fetching point elevation:', error);
          return { lat: point.lat, lng: point.lng, elevation: 0 };
        }
      });

      const batchResults = await Promise.all(pointPromises);
      results.push(...batchResults);

      console.log(`Processed ${results.length}/${points.length} points...`);

      // Rate limiting
      if (i + batchSize < points.length) {
        await new Promise(resolve => setTimeout(resolve, 500)); // Wait between batches
      }
    } catch (error) {
      console.error('Error fetching batch from OpenTopography:', error);
      // Fallback to 0 elevation
      for (const point of batch) {
        results.push({ lat: point.lat, lng: point.lng, elevation: 0 });
      }
    }
  }

  return results;
}

/**
 * Fetches elevation data from Open-Elevation API (free, open source)
 * https://open-elevation.com/
 * Optimized for performance with parallel batch processing
 */
export async function fetchElevationOpenElevation(
  points: Array<{ lat: number; lng: number }>
): Promise<ElevationPoint[]> {
  console.log(`Starting elevation fetch for ${points.length} points...`);

  // Process in batches with parallel requests
  const batchSize = 200; // Smaller batches for faster response
  const maxParallel = 3; // Process 3 batches in parallel
  const results: ElevationPoint[] = new Array(points.length);

  // Split into batches
  const batches: Array<{ start: number; points: Array<{ lat: number; lng: number }> }> = [];
  for (let i = 0; i < points.length; i += batchSize) {
    batches.push({
      start: i,
      points: points.slice(i, i + batchSize),
    });
  }

  // Process batches in parallel groups
  for (let i = 0; i < batches.length; i += maxParallel) {
    const batchGroup = batches.slice(i, i + maxParallel);

    const promises = batchGroup.map(async (batch) => {
      const locations = batch.points.map((p) => ({
        latitude: p.lat,
        longitude: p.lng,
      }));

      try {
        const response = await fetch('https://api.open-elevation.com/api/v1/lookup', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({ locations }),
        });

        if (!response.ok) {
          throw new Error(`Open-Elevation API error: ${response.status}`);
        }

        const data = await response.json();

        // Store results in correct positions
        for (let j = 0; j < data.results.length; j++) {
          results[batch.start + j] = {
            lat: batch.points[j].lat,
            lng: batch.points[j].lng,
            elevation: data.results[j].elevation || 0,
          };
        }

        console.log(`Processed ${batch.start + batch.points.length}/${points.length} points`);
      } catch (error) {
        console.error('Error fetching elevation batch:', error);
        // Fallback to 0 elevation
        for (let j = 0; j < batch.points.length; j++) {
          results[batch.start + j] = {
            lat: batch.points[j].lat,
            lng: batch.points[j].lng,
            elevation: 0,
          };
        }
      }
    });

    await Promise.all(promises);

    // Small delay between parallel groups to avoid overwhelming the API
    if (i + maxParallel < batches.length) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  console.log('Elevation fetch complete!');
  return results;
}

/**
 * Fetches elevation data from Mapbox API (requires API key, more reliable)
 * https://docs.mapbox.com/api/maps/tilequery/
 */
export async function fetchElevationMapbox(
  points: Array<{ lat: number; lng: number }>,
  apiKey: string
): Promise<ElevationPoint[]> {
  const results: ElevationPoint[] = [];

  // Mapbox Tilequery API - fetch in batches
  const batchSize = 50;

  for (let i = 0; i < points.length; i += batchSize) {
    const batch = points.slice(i, i + batchSize);

    try {
      // Use Mapbox terrain-rgb tileset for elevation
      const promises = batch.map(async (point) => {
        const url = `https://api.mapbox.com/v4/mapbox.terrain-rgb/tilequery/${point.lng},${point.lat}.json?access_token=${apiKey}`;

        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`Mapbox API error: ${response.status}`);
        }

        const data = await response.json();

        // Calculate elevation from RGB values
        // https://docs.mapbox.com/data/tilesets/reference/mapbox-terrain-rgb-v1/
        if (data.features && data.features.length > 0) {
          const rgb = data.features[0].properties;
          const elevation = -10000 + (rgb.R * 256 * 256 + rgb.G * 256 + rgb.B) * 0.1;
          return {
            lat: point.lat,
            lng: point.lng,
            elevation,
          };
        }

        return {
          lat: point.lat,
          lng: point.lng,
          elevation: 0,
        };
      });

      const batchResults = await Promise.all(promises);
      results.push(...batchResults);

      // Rate limiting
      if (i + batchSize < points.length) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    } catch (error) {
      console.error('Error fetching elevation from Mapbox:', error);
      for (const point of batch) {
        results.push({
          lat: point.lat,
          lng: point.lng,
          elevation: 0,
        });
      }
    }
  }

  return results;
}

/**
 * Generates a grid of lat/lng points covering the bounding box
 * Used to fetch elevation data for the entire terrain area
 */
export function generateElevationGrid(
  bounds: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  },
  resolution: number // in meters
): Array<{ lat: number; lng: number }> {
  const points: Array<{ lat: number; lng: number }> = [];

  // Calculate approximate degrees per meter at this latitude
  const avgLat = (bounds.minLat + bounds.maxLat) / 2;
  const metersPerDegreeLat = 111320; // roughly constant
  const metersPerDegreeLng = 111320 * Math.cos((avgLat * Math.PI) / 180);

  const latStep = resolution / metersPerDegreeLat;
  const lngStep = resolution / metersPerDegreeLng;

  // Add padding
  const padding = 2; // grid cells
  const minLat = bounds.minLat - latStep * padding;
  const maxLat = bounds.maxLat + latStep * padding;
  const minLng = bounds.minLng - lngStep * padding;
  const maxLng = bounds.maxLng + lngStep * padding;

  // Generate grid
  for (let lat = minLat; lat <= maxLat; lat += latStep) {
    for (let lng = minLng; lng <= maxLng; lng += lngStep) {
      points.push({ lat, lng });
    }
  }

  console.log(`Generated elevation grid: ${points.length} points`);

  return points;
}
