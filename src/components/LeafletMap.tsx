import { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarkerPoint {
  lat: number;
  lng: number;
  label: string;
  detail?: string;
  kind: 'donor' | 'ngo' | 'volunteer';
}

interface LeafletMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  markers: MapMarkerPoint[];
  routePoints?: Array<[number, number]>;
  onSelectLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
  ariaLabel?: string;
}

const MARKER_COLORS: Record<MapMarkerPoint['kind'], { fill: string; stroke: string }> = {
  donor: { fill: '#C1440E', stroke: '#FFFBF4' },
  ngo: { fill: '#166534', stroke: '#FFFBF4' },
  volunteer: { fill: '#E8A33D', stroke: '#201912' },
};

export function LeafletMap({
  center,
  zoom = 13,
  markers,
  routePoints,
  onSelectLocation,
  heightClass = 'h-72',
  ariaLabel = 'Interactive rescue route map',
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    // Subtle warm topographic coordinate grid underlay so the map always looks crisp even while tiles load or offline
    const TopoGridLayer = L.GridLayer.extend({
      createTile(coords: L.Coords) {
        const tile = document.createElement('canvas');
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;
        const ctx = tile.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#F3ECE0';
          ctx.fillRect(0, 0, size.x, size.y);
          ctx.strokeStyle = 'rgba(138, 126, 112, 0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(0.5, 0.5, size.x - 1, size.y - 1);
          ctx.strokeStyle = 'rgba(138, 126, 112, 0.10)';
          for (let i = 64; i < size.x; i += 64) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, size.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(size.x, i);
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(138, 126, 112, 0.45)';
          ctx.font = '10px monospace';
          ctx.fillText(`z${coords.z} · ${coords.x}/${coords.y}`, 8, 16);
        }
        return tile;
      },
    });
    new (TopoGridLayer as unknown as new () => L.GridLayer)().addTo(map);

    const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });
    osmLayer.addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('click', (evt: L.LeafletMouseEvent) => {
      if (onSelectRef.current) {
        onSelectRef.current(
          Number(evt.latlng.lat.toFixed(4)),
          Number(evt.latlng.lng.toFixed(4))
        );
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (routePoints && routePoints.length >= 2) {
      L.polyline(routePoints, {
        color: '#C1440E',
        weight: 3,
        dashArray: '6 6',
        opacity: 0.9,
      }).addTo(group);
    }

    const boundsCoords: Array<[number, number]> = [];

    for (const pt of markers) {
      const palette = MARKER_COLORS[pt.kind];
      const circle = L.circleMarker([pt.lat, pt.lng], {
        radius: 9,
        fillColor: palette.fill,
        color: palette.stroke,
        weight: 2.5,
        fillOpacity: 1,
      });

      const tooltipText = pt.detail ? `${pt.label} — ${pt.detail}` : pt.label;
      circle.bindTooltip(tooltipText, {
        direction: 'top',
        offset: [0, -8],
      });
      circle.addTo(group);
      boundsCoords.push([pt.lat, pt.lng]);
    }

    if (boundsCoords.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsCoords), { padding: [36, 36], maxZoom: 14 });
    } else if (boundsCoords.length === 1) {
      map.setView(boundsCoords[0], zoom);
    } else {
      map.setView([center.lat, center.lng], zoom);
    }
  }, [center.lat, center.lng, zoom, markers, routePoints]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={ariaLabel}
      data-testid="leaflet-map"
      className={`w-full rounded border border-[#8A7E70]/40 overflow-hidden ${heightClass}`}
    />
  );
}
