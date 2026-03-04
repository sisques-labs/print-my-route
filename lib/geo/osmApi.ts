export interface OSMBuilding {
  id: number;
  polygon: Array<{ lat: number; lng: number }>;
  height?: number;
  levels?: number;
}

export interface OSMStreet {
  id: number;
  points: Array<{ lat: number; lng: number }>;
  type: string;
  width: number;
}

const STREET_WIDTHS: Record<string, number> = {
  motorway: 14,
  trunk: 14,
  primary: 10,
  secondary: 8,
  tertiary: 6,
  residential: 5,
  unclassified: 5,
  service: 3,
  footway: 2,
  path: 2,
  steps: 2,
};

function getStreetWidth(type: string): number {
  return STREET_WIDTHS[type] ?? 4;
}

export async function fetchOSMData(
  bbox: { minLat: number; maxLat: number; minLng: number; maxLng: number }
): Promise<{ buildings: OSMBuilding[]; streets: OSMStreet[] }> {
  const { minLat, maxLat, minLng, maxLng } = bbox;

  const query = `[out:json][timeout:25];
(
  way["building"](${minLat},${minLng},${maxLat},${maxLng});
  way["highway"]["highway"!~"^(construction|proposed)$"](${minLat},${minLng},${maxLat},${maxLng});
);
out body;
>;
out skel qt;`;

  try {
    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
    });

    if (!response.ok) {
      throw new Error(`Overpass API returned ${response.status}`);
    }

    const data = await response.json();
    return parseOSMResponse(data);
  } catch (error) {
    console.warn('OSM data fetch failed, continuing without buildings/streets:', error);
    return { buildings: [], streets: [] };
  }
}

function parseOSMResponse(data: any): { buildings: OSMBuilding[]; streets: OSMStreet[] } {
  // Build node id → {lat, lng} map
  const nodeMap = new Map<number, { lat: number; lng: number }>();
  for (const el of data.elements ?? []) {
    if (el.type === 'node') {
      nodeMap.set(el.id, { lat: el.lat, lng: el.lon });
    }
  }

  const buildings: OSMBuilding[] = [];
  const streets: OSMStreet[] = [];

  for (const el of data.elements ?? []) {
    if (el.type !== 'way') continue;

    const points = (el.nodes ?? [])
      .map((id: number) => nodeMap.get(id))
      .filter(Boolean) as Array<{ lat: number; lng: number }>;

    if (points.length < 2) continue;

    const tags = el.tags ?? {};

    if (tags.building) {
      const height = tags.height ? parseFloat(tags.height) : undefined;
      const levels = tags['building:levels'] ? parseFloat(tags['building:levels']) : undefined;
      buildings.push({ id: el.id, polygon: points, height, levels });
    } else if (tags.highway) {
      const type = tags.highway as string;
      streets.push({ id: el.id, points, type, width: getStreetWidth(type) });
    }
  }

  console.log(`OSM data: ${buildings.length} buildings, ${streets.length} streets`);
  return { buildings, streets };
}
