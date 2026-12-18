import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { MapPoint } from '../../types/queue';

interface OtwMapProps {
  courtLat: number;
  courtLng: number;
  radiusMeters: number;
  points: MapPoint[];
  heightClass?: string;
  selectedEntryId?: number | null;
}

export function OtwMap({
  courtLat,
  courtLng,
  radiusMeters,
  points,
  heightClass = 'h-[460px]',
  selectedEntryId = null,
}: OtwMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<Map<number, L.CircleMarker>>(new Map());
  const hasFittedRef = useRef(false);

  useEffect(() => {
    if (containerRef.current === null || mapRef.current !== null) {
      return;
    }

    const map = L.map(containerRef.current, {
      center: [courtLat, courtLng],
      zoom: 14,
      scrollWheelZoom: true,
      zoomControl: false,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: '&copy; Esri World Imagery',
        maxZoom: 19,
      },
    ).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);
    const timer = window.setTimeout(() => map.invalidateSize(), 150);
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(containerRef.current);

    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [courtLat, courtLng]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (map === null || group === null) {
      return;
    }

    group.clearLayers();
    markersRef.current.clear();

    // Titik pusat & lingkaran geofence PA Sanggau (memakai DOM textContent agar 100% bebas XSS).
    const geofencePopup = document.createElement('div');
    const geoTitle = document.createElement('strong');
    geoTitle.textContent = 'Pengadilan Agama Sanggau';
    geofencePopup.appendChild(geoTitle);
    geofencePopup.appendChild(document.createElement('br'));
    geofencePopup.appendChild(document.createTextNode(`Radius Check-In: ${radiusMeters} m`));

    L.circle([courtLat, courtLng], {
      radius: radiusMeters,
      color: '#0e1a15',
      fillColor: '#0e1a15',
      fillOpacity: 0.14,
      weight: 2,
    })
      .bindPopup(geofencePopup)
      .addTo(group);

    const courtPopup = document.createElement('strong');
    courtPopup.textContent = 'Titik Gedung Pengadilan';

    L.circleMarker([courtLat, courtLng], {
      radius: 8,
      color: '#0e1a15',
      fillColor: '#c9a252',
      fillOpacity: 1,
      weight: 2,
    })
      .bindPopup(courtPopup)
      .addTo(group);

    const bounds = L.latLngBounds([[courtLat, courtLng]]);

    for (const pt of points) {
      const color = pt.gps_anomaly_flag
        ? '#b42318'
        : pt.status === 'ARRIVED_VERIFIED' || pt.status === 'IN_SESSION'
          ? '#166534'
          : '#a67c32';

      const popupEl = document.createElement('div');
      const titleEl = document.createElement('strong');
      titleEl.textContent = pt.nomor_perkara;
      popupEl.appendChild(titleEl);
      popupEl.appendChild(document.createElement('br'));
      popupEl.appendChild(
        document.createTextNode(`${pt.pihak_nama_masked} (${pt.ruangan_nama})`),
      );
      popupEl.appendChild(document.createElement('br'));
      popupEl.appendChild(document.createTextNode(`Jarak: ${pt.distance_m} m`));
      if (pt.gps_anomaly_flag) {
        popupEl.appendChild(document.createElement('br'));
        const warnEl = document.createElement('span');
        warnEl.style.color = '#b42318';
        warnEl.textContent = 'Anomali GPS terdeteksi';
        popupEl.appendChild(warnEl);
      }

      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: 7,
        color: '#ffffff',
        fillColor: color,
        fillOpacity: 0.95,
        weight: 2,
      })
        .bindPopup(popupEl)
        .addTo(group);
      markersRef.current.set(pt.id, marker);

      bounds.extend([pt.lat, pt.lng]);
    }

    if (!hasFittedRef.current) {
      if (points.length > 0) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
      } else {
        map.setView([courtLat, courtLng], 15);
      }
      hasFittedRef.current = true;
    }
  }, [courtLat, courtLng, radiusMeters, points]);

  useEffect(() => {
    const map = mapRef.current;
    if (map === null || selectedEntryId === null) {
      return;
    }
    const marker = markersRef.current.get(selectedEntryId);
    if (marker !== undefined) {
      map.flyTo(marker.getLatLng(), 16, { duration: 0.7 });
      marker.openPopup();
    }
  }, [selectedEntryId]);

  return <div ref={containerRef} className={`${heightClass} w-full bg-[#0b0b0e]`} />;
}
