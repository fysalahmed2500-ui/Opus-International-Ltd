import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { ExternalLink, Link2, LocateFixed, MapPin, Search } from 'lucide-react';
import { resolveMapLink } from '../lib/utils';

interface MapPinPickerProps {
  lat?: number;
  lng?: number;
  loc: string;
  mapUrl?: string;
  hasCoords?: boolean;
  onChange: (next: {
    lat: number;
    lng: number;
    loc: string;
    shortLoc: string;
    mapUrl: string;
    hasCoords: boolean;
  }) => void;
  lang: 'bn' | 'en';
}

const PIN_ICON = L.divIcon({
  className: 'custom-map-pin',
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#006a4e;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.35);transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:50%;background:#f42a41;transform:rotate(45deg);"></div></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
  popupAnchor: [0, -28],
});

export const MapPinPicker: React.FC<MapPinPickerProps> = ({
  lat = 23.8295,
  lng = 90.4176,
  loc,
  mapUrl,
  hasCoords = false,
  onChange,
  lang,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const [pasteLink, setPasteLink] = useState(mapUrl || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusMsg, setStatusMsg] = useState(
    lang === 'bn'
      ? 'ম্যাপে ক্লিক করুন, লিংক পেস্ট করুন অথবা লাইভ GPS চাপুন।'
      : 'Click map to drop pin, paste Google Maps link, or use Live GPS.'
  );
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<'interactive' | 'google'>('interactive');

  const updateCoordinates = async (
    nextLat: number,
    nextLng: number,
    customLabel?: string,
    customUrl?: string
  ) => {
    const la = Number(nextLat.toFixed(6));
    const ln = Number(nextLng.toFixed(6));
    const gUrl = customUrl || `https://www.google.com/maps/search/?api=1&query=${la},${ln}`;

    if (markerRef.current) {
      markerRef.current.setLatLng([la, ln]);
    }
    if (mapRef.current) {
      mapRef.current.setView([la, ln], 15);
    }

    let resolvedShort = customLabel || `${la}, ${ln}`;
    let resolvedFull = customLabel ? `${customLabel} | ${gUrl}` : gUrl;

    onChange({
      lat: la,
      lng: ln,
      loc: resolvedFull,
      shortLoc: resolvedShort,
      mapUrl: gUrl,
      hasCoords: true,
    });
    setStatusMsg(`✅ পিন সেট হয়েছে: ${la}, ${ln}`);

    if (!customLabel) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${la}&lon=${ln}`
        );
        const data = await res.json();
        if (data?.display_name) {
          const area =
            data.address?.suburb ||
            data.address?.neighbourhood ||
            data.address?.city ||
            data.address?.town ||
            data.display_name.split(',')[0];
          resolvedShort = area;
          resolvedFull = `${area} | ${gUrl}`;
          onChange({
            lat: la,
            lng: ln,
            loc: resolvedFull,
            shortLoc: resolvedShort,
            mapUrl: gUrl,
            hasCoords: true,
          });
          setStatusMsg(`✅ পিন: ${area}`);
        }
      } catch {
        // Reverse geocode optional when offline
      }
    }
  };

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const initialLat = lat || 23.8295;
    const initialLng = lng || 90.4176;
    const map = L.map(el, { zoomControl: true }).setView([initialLat, initialLng], hasCoords ? 15 : 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const marker = L.marker([initialLat, initialLng], {
      draggable: true,
      icon: PIN_ICON,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      updateCoordinates(e.latlng.lat, e.latlng.lng);
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      updateCoordinates(pos.lat, pos.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(el);

    setTimeout(() => map.invalidateSize(), 250);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mapRef.current && markerRef.current && lat && lng) {
      markerRef.current.setLatLng([lat, lng]);
      if (hasCoords) {
        mapRef.current.setView([lat, lng], 15);
      }
    }
  }, [lat, lng, hasCoords]);

  const handleExtractLink = async () => {
    const raw = pasteLink.trim();
    if (!raw) return;
    setBusy(true);
    setStatusMsg('লিংক বিশ্লেষণ করা হচ্ছে...');
    try {
      const res = await resolveMapLink(raw);
      if (res.lat !== null && res.lng !== null) {
        await updateCoordinates(res.lat, res.lng, res.label || undefined, res.resolvedUrl);
      } else {
        onChange({
          lat: lat || 23.8295,
          lng: lng || 90.4176,
          loc: raw,
          shortLoc: res.label || 'Google Maps Link',
          mapUrl: res.resolvedUrl || raw,
          hasCoords: false,
        });
        setStatusMsg('⚠️ লিংকটি সেভ হয়েছে—সঠিক পিনের জন্য ম্যাপে ক্লিক বা এলাকা সার্চ করুন।');
      }
    } catch {
      onChange({
        lat: lat || 23.8295,
        lng: lng || 90.4176,
        loc: raw,
        shortLoc: raw.slice(0, 60),
        mapUrl: raw,
        hasCoords: false,
      });
      setStatusMsg('⚠️ শর্ট লিংক সরাসরি পিন করা যায়নি, তবে লিংক সেভ হয়েছে।');
    } finally {
      setBusy(false);
    }
  };

  const handleLiveGPS = () => {
    if (!navigator.geolocation) {
      setStatusMsg('⚠️ আপনার ব্রাউজারে GPS সাপোর্ট নেই।');
      return;
    }
    setBusy(true);
    setStatusMsg('লাইভ GPS লোকেশন নেওয়া হচ্ছে...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        updateCoordinates(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setBusy(false);
        setStatusMsg('⚠️ GPS পারমিশন পাওয়া যায়নি—এলাকা সার্চ বা ম্যাপে ক্লিক করুন।');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handleSearchArea = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setBusy(true);
    setStatusMsg('বাংলাদেশে এলাকা খোঁজা হচ্ছে...');
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=bd&limit=1&q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const item = data[0];
        const la = parseFloat(item.lat);
        const ln = parseFloat(item.lon);
        const label = String(item.display_name || q).split(',').slice(0, 2).join(', ');
        await updateCoordinates(la, ln, label);
      } else {
        setStatusMsg('❌ এলাকাটি পাওয়া যায়নি। অন্য নাম লিখে চেষ্টা করুন।');
      }
    } catch {
      setStatusMsg('⚠️ সার্চ করতে ইন্টারনেট সংযোগ প্রয়োজন।');
    } finally {
      setBusy(false);
    }
  };

  const externalMapHref =
    hasCoords && lat && lng
      ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
      : mapUrl
      ? mapUrl
      : loc
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc)}`
      : 'https://www.google.com/maps';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-emerald-600" />
          {lang === 'bn'
            ? 'লোকেশন (Google Maps লিংক / লাইভ GPS / এলাকা সার্চ / ম্যাপ পিন)'
            : 'Location (Google Maps Link / Live GPS / Area Search / Map Pin)'}
        </label>
        <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]">
          <button
            type="button"
            onClick={() => setViewMode('interactive')}
            className={`px-2 py-1 rounded-md font-semibold transition-colors ${
              viewMode === 'interactive'
                ? 'bg-emerald-700 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            ইন্টারঅ্যাক্টিভ ম্যাপ
          </button>
          <button
            type="button"
            onClick={() => setViewMode('google')}
            className={`px-2 py-1 rounded-md font-semibold transition-colors ${
              viewMode === 'google'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Google Maps প্রিভিউ
          </button>
        </div>
      </div>

      {/* Paste Google Maps Link */}
      <div className="flex gap-1.5 flex-wrap">
        <input
          value={pasteLink}
          onChange={(e) => setPasteLink(e.target.value)}
          placeholder="Google Maps লিংক পেস্ট করুন (maps.app.goo.gl / @23.81,90.41)"
          className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          disabled={busy}
          onClick={handleExtractLink}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-800 hover:bg-blue-900 text-white whitespace-nowrap shrink-0"
        >
          <Link2 className="w-3.5 h-3.5" /> পিন বের করুন
        </button>
      </div>

      {/* Live GPS + Area Search */}
      <div className="flex gap-1.5 flex-wrap">
        <button
          type="button"
          disabled={busy}
          onClick={handleLiveGPS}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white whitespace-nowrap shrink-0"
        >
          <LocateFixed className="w-3.5 h-3.5" /> ১. লাইভ GPS
        </button>
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSearchArea();
            }
          }}
          placeholder="এলাকা লিখুন (যেমন: তেজগাঁও, সাভার, উত্তরা)"
          className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          disabled={busy}
          onClick={handleSearchArea}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5" /> ২. খুঁজুন
        </button>
      </div>

      {/* Map Canvas */}
      <div className="relative w-full h-52 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
        <div
          ref={mapContainerRef}
          className={`w-full h-full ${viewMode === 'interactive' ? 'block' : 'hidden'}`}
        />
        {viewMode === 'google' && (
          <iframe
            title="Google Maps Preview"
            className="w-full h-full border-0"
            loading="lazy"
            src={`https://maps.google.com/maps?q=${
              hasCoords && lat && lng
                ? `${lat},${lng}`
                : encodeURIComponent(loc || 'Dhaka, Bangladesh')
            }&z=15&output=embed`}
          />
        )}
      </div>

      {/* Resolved Location Input + Open Google Maps */}
      <div className="flex gap-1.5 flex-wrap items-center">
        <input
          value={loc}
          onChange={(e) => {
            const val = e.target.value;
            onChange({
              lat: lat || 23.8295,
              lng: lng || 90.4176,
              loc: val,
              shortLoc: val.split('|')[0].trim(),
              mapUrl: mapUrl || '',
              hasCoords,
            });
          }}
          placeholder="৩. ঠিকানা বা ম্যাপ লিংক (ম্যানুয়াল)"
          className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
        <a
          href={externalMapHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Google Maps-এ দেখুন
        </a>
      </div>

      <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
        {statusMsg}
      </div>
    </div>
  );
};
