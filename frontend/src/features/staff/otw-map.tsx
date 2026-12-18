import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { MapPoint } from '../../types/queue';

interface OtwMapProps {
  courtLat: number;
  courtLng: number;
  radiusMeters: number;
  points: MapPoint[];
}

export function OtwMap({ courtLat, courtLng, radiusMeters, points }: OtwMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (containerRef.current === null || mapRef.current !== null) {
      return;
    }

    const map = L.map(containerRef.current, {
      center: [courtLat, courtLng],
      zoom: 14,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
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

      L.circleMarker([pt.lat, pt.lng], {
        radius: 7,
        color: '#ffffff',
        fillColor: color,
        fillOpacity: 0.95,
        weight: 2,
      })
        .bindPopup(popupEl)
        .addTo(group);

      bounds.extend([pt.lat, pt.lng]);
    }

    if (points.length > 0) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
    } else {
      map.setView([courtLat, courtLng], 15);
    }
  }, [courtLat, courtLng, radiusMeters, points]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--pa-ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full border border-[#0e1a15] bg-[#c9a252]" />
          Titik Pengadilan &amp; Geofence ({radiusMeters} m)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#166534]" />
          Sudah Sah Tiba
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#a67c32]" />
          Dalam Perjalanan (OTW)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#b42318]" />
          Anomali GPS
        </span>
      </div>
      <div
        ref={containerRef}
        className="h-[420px] w-full rounded-[4px] border border-[var(--pa-border)]"
      />
      <p className="text-xs text-[var(--pa-ink-muted)]">
        Peta ini khusus untuk petugas sidang terotentikasi. Seluruh koordinat GPS mentah dihapus
        otomatis pada akhir hari sidang sesuai kepatuhan UU PDP No. 27 Tahun 2022.
      </p>
    </div>
  );
}
