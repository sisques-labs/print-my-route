'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import polyline from '@mapbox/polyline';

// Fix Leaflet default icon issue with Next.js
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface RouteMapProps {
  summaryPolyline?: string;
  className?: string;
}

export default function RouteMap({ summaryPolyline, className = '' }: RouteMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainer.current || mapInstance.current) return;

    // Initialize map
    const map = L.map(mapContainer.current, {
      zoomControl: true,
      scrollWheelZoom: false,
    });

    mapInstance.current = map;

    // Add tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);

    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mapInstance.current || !summaryPolyline) return;

    const map = mapInstance.current;

    // Clear existing layers (except tile layer)
    map.eachLayer((layer) => {
      if (layer instanceof L.Polyline || layer instanceof L.Marker) {
        map.removeLayer(layer);
      }
    });

    try {
      // Decode polyline
      const coordinates = polyline.decode(summaryPolyline);
      const latLngs: L.LatLngExpression[] = coordinates.map(([lat, lng]) => [lat, lng]);

      // Add route polyline
      const routeLine = L.polyline(latLngs, {
        color: '#FC4C02', // Strava orange
        weight: 3,
        opacity: 0.8,
      }).addTo(map);

      // Add start marker
      if (latLngs.length > 0) {
        L.marker(latLngs[0])
          .addTo(map)
          .bindPopup('Start');
      }

      // Add end marker
      if (latLngs.length > 1) {
        L.marker(latLngs[latLngs.length - 1])
          .addTo(map)
          .bindPopup('End');
      }

      // Fit bounds
      map.fitBounds(routeLine.getBounds(), { padding: [20, 20] });
    } catch (error) {
      console.error('Error decoding polyline:', error);
    }
  }, [summaryPolyline]);

  if (!summaryPolyline) {
    return (
      <div className={`bg-muted rounded-md flex items-center justify-center ${className}`}>
        <span className="text-sm text-muted-foreground">No route data available</span>
      </div>
    );
  }

  return <div ref={mapContainer} className={`rounded-md ${className}`} />;
}
