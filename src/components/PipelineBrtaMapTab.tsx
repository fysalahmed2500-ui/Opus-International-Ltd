import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Kanban,
  MapPin,
  MessageCircle,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { DOC_NAMES } from '../data/defaults';
import { getBrandNames, tr } from '../lib/i18n';
import { bdt, downloadElementAsPdf, downloadWordDoc, waDigits } from '../lib/utils';
import {
  BrokerEntry,
  Customer,
  DealStage,
  Lang,
  RegistrationEntry,
  UserProfile,
  Vehicle,
  VisitProof,
} from '../types';

interface PipelineBrtaMapTabProps {
  lang: Lang;
  profile: UserProfile;
  customers: Customer[];
  proofs: VisitProof[];
  vehicles: Vehicle[];
  brokers: BrokerEntry[];
  registrations: RegistrationEntry[];
  onSaveCustomer: (c: Customer, isNew: boolean) => Promise<void>;
  onSaveRegistration: (r: RegistrationEntry, isNew: boolean) => Promise<void>;
  onDeleteRegistration: (id: string) => Promise<void>;
  onPrintNodeById: (elementId: string) => void;
  onToast: (msg: string) => void;
}

const STAGES: DealStage[] = [
  'Inquiry',
  'Test Drive',
  'Quotation',
  'Docs Ready',
  'Booking',
  'Delivery',
];

function inferStage(c: Customer): DealStage {
  if (c.dealStage) return c.dealStage;
  if (c.status === 'Closed-Won') return 'Delivery';
  if (c.status === 'Hot') return 'Quotation';
  if (c.status === 'Warm') return 'Test Drive';
  return 'Inquiry';
}

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

export const PipelineBrtaMapTab: React.FC<PipelineBrtaMapTabProps> = ({
  lang,
  profile,
  customers,
  proofs,
  vehicles,
  brokers,
  registrations,
  onSaveCustomer,
  onSaveRegistration,
  onDeleteRegistration,
  onPrintNodeById,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'pipeline' | 'esign' | 'brta' | 'map'>('pipeline');
  const brands = getBrandNames(profile);

  // ---------------- 1. REFERRAL & BROKER LEADERBOARD ----------------
  const referralLeaders = useMemo(() => {
    const map = new Map<
      string,
      { name: string; phone: string; area: string; leads: number; closed: number; commission: number }
    >();

    for (const b of brokers) {
      const key = b.name.trim().toLowerCase();
      const prev = map.get(key) || {
        name: b.name,
        phone: b.phone || '',
        area: b.area || 'Dhaka',
        leads: 0,
        closed: 0,
        commission: 0,
      };
      prev.leads += 1;
      if (b.status.toLowerCase().includes('paid') || b.status.toLowerCase().includes('done')) {
        prev.closed += 1;
      }
      prev.commission += Number(b.amt) || 0;
      map.set(key, prev);
    }

    for (const c of customers) {
      if (!c.referredBy?.trim()) continue;
      const key = c.referredBy.trim().toLowerCase();
      const prev = map.get(key) || {
        name: c.referredBy.trim(),
        phone: '',
        area: c.loc || 'Bangladesh',
        leads: 0,
        closed: 0,
        commission: 0,
      };
      prev.leads += 1;
      if (c.status === 'Closed-Won' || inferStage(c) === 'Delivery') prev.closed += 1;
      map.set(key, prev);
    }

    return Array.from(map.values()).sort((a, b) => b.closed - a.closed || b.leads - a.leads);
  }, [brokers, customers]);

  const handleMoveStage = async (c: Customer, nextStage: DealStage) => {
    const nextStatus =
      nextStage === 'Delivery'
        ? ('Closed-Won' as const)
        : nextStage === 'Quotation' || nextStage === 'Booking'
        ? ('Hot' as const)
        : c.status;
    await onSaveCustomer({ ...c, dealStage: nextStage, status: nextStatus }, false);
    onToast(`${c.name} → ${nextStage}`);
  };

  // ---------------- 2. E-SIGNATURE RECEIPT & DELIVERY CHALLAN ----------------
  const [rcptType, setRcptType] = useState<'BOOKING RECEIPT' | 'DELIVERY CHALLAN'>('BOOKING RECEIPT');
  const [rcptNo, setRcptNo] = useState(`RCPT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-01`);
  const [rcptCust, setRcptCust] = useState('');
  const [rcptPhone, setRcptPhone] = useState('');
  const [rcptAddr, setRcptAddr] = useState('');
  const [rcptModel, setRcptModel] = useState(
    vehicles[0] ? `${vehicles[0].name} ${vehicles[0].model}` : 'FAW Tiger VR 28'
  );
  const [rcptChassis, setRcptChassis] = useState('');
  const [rcptTotal, setRcptTotal] = useState(vehicles[0]?.cashPrice || 1450000);
  const [rcptPaid, setRcptPaid] = useState(100000);
  const [rcptMethod, setRcptMethod] = useState('Bank Pay Order / Cheque / Cash');
  const [rcptNote, setRcptNote] = useState('Received with thanks against vehicle booking.');

  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [sigDataUrl, setSigDataUrl] = useState<string>('');

  const getPointerPos = (canvas: HTMLCanvasElement, e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleSigDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getPointerPos(canvas, e);
    ctx.strokeStyle = '#0b1f3b';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const handleSigMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pos = getPointerPos(canvas, e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handleSigUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (sigCanvasRef.current) {
      setSigDataUrl(sigCanvasRef.current.toDataURL('image/png'));
    }
  };

  const handleClearSig = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setSigDataUrl('');
  };

  // ---------------- 3. BRTA & INSURANCE TRACKER ----------------
  const [regCust, setRegCust] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regModel, setRegModel] = useState(
    vehicles[0] ? `${vehicles[0].name} ${vehicles[0].model}` : 'FAW Tiger VR 28'
  );
  const [regChassis, setRegChassis] = useState('');
  const [regNo, setRegNo] = useState('');
  const [regStage, setRegStage] = useState<RegistrationEntry['stage']>('Pending Docs');
  const [fitnessDue, setFitnessDue] = useState('');
  const [insuranceDue, setInsuranceDue] = useState('');
  const [permitDue, setPermitDue] = useState('');
  const [regNotes, setRegNotes] = useState('');

  const handleSaveReg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regCust.trim()) {
      onToast(tr(lang, 'কাস্টমারের নাম দিন।', 'Customer name required.'));
      return;
    }
    const item: RegistrationEntry = {
      id: `reg_${Date.now()}`,
      cust: regCust.trim().slice(0, 160),
      phone: regPhone.trim().slice(0, 40),
      model: regModel.trim().slice(0, 140),
      chassis: regChassis.trim().slice(0, 120),
      regNo: regNo.trim().slice(0, 80),
      stage: regStage,
      fitnessDue,
      insuranceDue,
      permitDue,
      notes: regNotes.trim().slice(0, 1000),
    };
    await onSaveRegistration(item, true);
    setRegCust('');
    setRegPhone('');
    setRegChassis('');
    setRegNo('');
    setFitnessDue('');
    setInsuranceDue('');
    setPermitDue('');
    setRegNotes('');
    onToast(tr(lang, 'BRTA রেকর্ড সেভ হয়েছে!', 'BRTA tracking record saved!'));
  };

  // ---------------- 4. LIVE AREA ROUTE MAP ----------------
  const routeMapContainerRef = useRef<HTMLDivElement | null>(null);
  const routeMapRef = useRef<L.Map | null>(null);
  const [mapFilter, setMapFilter] = useState<'all' | 'proofs' | 'hot'>('all');

  useEffect(() => {
    if (subTab !== 'map') return;
    const el = routeMapContainerRef.current;
    if (!el) return;

    if (routeMapRef.current) {
      routeMapRef.current.remove();
      routeMapRef.current = null;
    }

    const map = L.map(el, { zoomControl: true }).setView([23.8103, 90.4125], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const bounds: L.LatLngExpression[] = [];

    if (mapFilter === 'all' || mapFilter === 'proofs') {
      for (const p of proofs) {
        if (p.hasCoords && typeof p.lat === 'number' && typeof p.lng === 'number') {
          const pin = L.divIcon({
            className: 'opus-route-pin',
            html: `<div style="width:24px;height:24px;border-radius:50%;background:#047857;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          });
          const marker = L.marker([p.lat, p.lng], { icon: pin }).addTo(map);
          marker.bindPopup(
            `<div style="font-size:12px;"><b>📍 ${p.name}</b><br/>${p.veh || 'Vehicle'} · ${p.date}<br/>${
              p.shortLoc || p.loc
            }<br/><a href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}" target="_blank" style="color:#047857;font-weight:bold;">Directions ↗</a></div>`
          );
          bounds.push([p.lat, p.lng]);
        }
      }
    }

    if (mapFilter === 'all' || mapFilter === 'hot') {
      // Match customers who also have GPS proofs by phone, or plot fallback Dhaka commercial zones
      const knownHubs: Array<[string, number, number]> = [
        ['gabtoli', 23.7836, 90.3442],
        ['aminbazar', 23.7875, 90.3315],
        ['tejgaon', 23.7604, 90.3999],
        ['mirpur', 23.8042, 90.3667],
        ['kalshi', 23.8229, 90.3761],
        ['nikunja', 23.8295, 90.4176],
        ['uttara', 23.8759, 90.3795],
        ['savar', 23.8583, 90.2667],
        ['gazipur', 23.9999, 90.4203],
        ['narayanganj', 23.6238, 90.5],
        ['chittagong', 22.3569, 91.7832],
        ['chattogram', 22.3569, 91.7832],
        ['sylhet', 24.8949, 91.8687],
        ['rajshahi', 24.3745, 88.6042],
        ['khulna', 22.8456, 89.5403],
      ];

      customers.forEach((c, idx) => {
        if (mapFilter === 'hot' && c.status !== 'Hot') return;
        const matchedProof = proofs.find((p) => p.hasCoords && p.phone && p.phone === c.phone);
        let lat = matchedProof?.lat;
        let lng = matchedProof?.lng;
        if (!lat || !lng) {
          const locLower = (c.loc || '').toLowerCase();
          const hub = knownHubs.find(([k]) => locLower.includes(k));
          if (hub) {
            lat = hub[1] + ((idx % 5) - 2) * 0.002;
            lng = hub[2] + ((idx % 5) - 2) * 0.002;
          }
        }
        if (typeof lat === 'number' && typeof lng === 'number') {
          const pin = L.divIcon({
            className: 'opus-cust-pin',
            html: `<div style="width:22px;height:22px;border-radius:50%;background:${
              c.status === 'Hot' ? '#e11d48' : '#1d4ed8'
            };border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          });
          const marker = L.marker([lat, lng], { icon: pin }).addTo(map);
          marker.bindPopup(
            `<div style="font-size:12px;"><b>${c.name}</b> (${c.status})<br/>${c.veh || 'Vehicle'} · ${
              c.phone
            }<br/>${c.loc || 'Area'}</div>`
          );
          bounds.push([lat, lng]);
        }
      });
    }

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds).pad(0.18), { maxZoom: 14 });
    }

    routeMapRef.current = map;
    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      routeMapRef.current = null;
    };
  }, [subTab, mapFilter, proofs, customers]);

  return (
    <div className="space-y-4">
      {/* Sub-tab Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap gap-1.5">
        {[
          {
            key: 'pipeline' as const,
            label: tr(lang, 'ডিল পাইপলাইন ও রেফারেল', 'Deal Pipeline & Referrals'),
            icon: <Kanban className="w-3.5 h-3.5" />,
          },
          {
            key: 'esign' as const,
            label: tr(lang, 'ই-সাইন রসিদ ও চালান', 'E-Sign Receipt & Challan'),
            icon: <PenTool className="w-3.5 h-3.5" />,
          },
          {
            key: 'brta' as const,
            label: tr(lang, 'BRTA ফিটনেস ও ইন্সুরেন্স', 'BRTA & Renewal Tracker'),
            icon: <FileCheck2 className="w-3.5 h-3.5" />,
          },
          {
            key: 'map' as const,
            label: tr(lang, 'লাইভ এরিয়া ও ভিজিট ম্যাপ', 'Live Area Route Map'),
            icon: <MapPin className="w-3.5 h-3.5" />,
          },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
              subTab === t.key
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* ================= 1. VISUAL DEAL PIPELINE & REFERRAL LEADERBOARD ================= */}
      {subTab === 'pipeline' && (
        <div className="space-y-4">
          <div className="overflow-x-auto pb-2">
            <div className="grid grid-cols-6 gap-2.5 min-w-[960px]">
              {STAGES.map((stage, sIdx) => {
                const list = customers.filter((c) => inferStage(c) === stage);
                const nextStage = STAGES[sIdx + 1];
                return (
                  <div
                    key={stage}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5">
                      <span className="text-xs font-extrabold">{stage}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-num">
                        {list.length}
                      </span>
                    </div>
                    <div className="space-y-2 max-h-[420px] overflow-y-auto">
                      {list.length === 0 ? (
                        <div className="text-[11px] text-slate-400 text-center py-6">Empty</div>
                      ) : (
                        list.map((c) => {
                          const docsDone = (c.docs || []).filter(Boolean).length;
                          const missingDocs = DOC_NAMES.filter((_, idx) => !c.docs?.[idx]);
                          return (
                            <div
                              key={c.id}
                              className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5 text-[11px]"
                            >
                              <div className="font-bold text-xs truncate">{c.name}</div>
                              <div className="text-slate-500 truncate">
                                {c.veh || 'Vehicle'} · {c.phone}
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>Docs: {docsDone}/6</span>
                                {c.referredBy && <span className="truncate max-w-[85px]">Ref: {c.referredBy}</span>}
                              </div>
                              <div className="flex items-center justify-between gap-1 pt-1">
                                {nextStage && (
                                  <button
                                    type="button"
                                    onClick={() => handleMoveStage(c, nextStage)}
                                    className="flex-1 py-1 px-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center justify-center gap-1 text-[10px]"
                                  >
                                    Next <ArrowRight className="w-2.5 h-2.5" />
                                  </button>
                                )}
                                <a
                                  href={`https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(
                                    `আসসালামু আলাইকুম ${c.name}, আপনার ${c.veh || 'গাড়ি'} ফাইল প্রসেসিংয়ের জন্য নিচের বাকি ডকুমেন্টসগুলো WhatsApp-এ পাঠালে দ্রুত ডেলিভারি শুরু করা যাবে:\n${(missingDocs.length ? missingDocs : DOC_NAMES).map((d, i) => `${i + 1}. ${d}`).join('\n')}\n\n${profile.name} (${profile.phone})`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                  title="Send Missing Docs Request via WhatsApp"
                                >
                                  <ClipboardList className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Referral & Broker/Sub-Agent Leaderboard */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-600" />
              {tr(lang, 'রেফারেল, মিডিয়া ও ব্রোকার লিডারবোর্ড', 'Referral & Broker / Sub-Agent Leaderboard')}
            </h3>
            {referralLeaders.length === 0 ? (
              <p className="text-xs text-slate-500">
                কাস্টমার CRM-এ "Referred By" অথবা Operations → Broker Commission যোগ করলে এখানে লিডারবোর্ড দেখাবে।
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] text-slate-500">
                      <th className="py-2 pr-3">Rank</th>
                      <th className="py-2 pr-3">Broker / Referrer</th>
                      <th className="py-2 pr-3">Area</th>
                      <th className="py-2 pr-3">Leads</th>
                      <th className="py-2 pr-3">Closed Deals</th>
                      <th className="py-2">Commission Tracked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {referralLeaders.map((r, i) => (
                      <tr key={r.name}>
                        <td className="py-2 pr-3 font-bold font-mono-num">#{i + 1}</td>
                        <td className="py-2 pr-3 font-bold">
                          {r.name} {r.phone ? <span className="text-slate-500 font-normal">({r.phone})</span> : ''}
                        </td>
                        <td className="py-2 pr-3 text-slate-500">{r.area}</td>
                        <td className="py-2 pr-3 font-mono-num">{r.leads}</td>
                        <td className="py-2 pr-3 font-mono-num text-emerald-700 font-bold">{r.closed}</td>
                        <td className="py-2 font-mono-num font-bold">{bdt(r.commission)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= 2. E-SIGNATURE RECEIPT & DELIVERY CHALLAN ================= */}
      {subTab === 'esign' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs">
            <h3 className="text-sm font-extrabold flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
              <PenTool className="w-4 h-4 text-emerald-600" />
              {tr(lang, 'ই-সাইন বুকিং রসিদ / ডেলিভারি চালান', 'E-Signature Booking Receipt / Challan')}
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={rcptType}
                onChange={(e) => setRcptType(e.target.value as typeof rcptType)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
              >
                <option value="BOOKING RECEIPT">BOOKING RECEIPT</option>
                <option value="DELIVERY CHALLAN">DELIVERY CHALLAN</option>
              </select>
              <input
                value={rcptNo}
                onChange={(e) => setRcptNo(e.target.value)}
                placeholder="Receipt / Challan No"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
              />
              <div className="col-span-2">
                <label className="block text-[10px] font-semibold mb-1">Auto-fill from CRM Customer</label>
                <select
                  onChange={(e) => {
                    const c = customers.find((x) => x.id === e.target.value);
                    if (c) {
                      setRcptCust(c.name);
                      setRcptPhone(c.phone);
                      setRcptAddr(c.loc);
                      if (c.veh) setRcptModel(c.veh);
                    }
                  }}
                  defaultValue=""
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">-- Select Customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={rcptCust}
                onChange={(e) => setRcptCust(e.target.value)}
                placeholder="Customer / Buyer Name"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={rcptPhone}
                onChange={(e) => setRcptPhone(e.target.value)}
                placeholder="Mobile Number"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={rcptAddr}
                onChange={(e) => setRcptAddr(e.target.value)}
                placeholder="Address"
                className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={rcptModel}
                onChange={(e) => setRcptModel(e.target.value)}
                placeholder="Vehicle Model"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={rcptChassis}
                onChange={(e) => setRcptChassis(e.target.value)}
                placeholder="Chassis / Engine No."
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <div>
                <label className="block text-[10px] font-semibold mb-1">Agreed Vehicle Price (৳)</label>
                <input
                  type="number"
                  value={rcptTotal}
                  onChange={(e) => setRcptTotal(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold mb-1">Booking / Paid Amount (৳)</label>
                <input
                  type="number"
                  value={rcptPaid}
                  onChange={(e) => setRcptPaid(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <input
                value={rcptMethod}
                onChange={(e) => setRcptMethod(e.target.value)}
                placeholder="Payment Method / Cheque No."
                className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={rcptNote}
                onChange={(e) => setRcptNote(e.target.value)}
                placeholder="Notes"
                className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            {/* Canvas Signature Pad */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="font-bold text-[11px]">Customer / Buyer Digital Signature:</span>
                <button
                  type="button"
                  onClick={handleClearSig}
                  className="inline-flex items-center gap-1 text-[11px] text-rose-600 font-semibold"
                >
                  <RotateCcw className="w-3 h-3" /> Clear
                </button>
              </div>
              <canvas
                ref={sigCanvasRef}
                width={380}
                height={120}
                onPointerDown={handleSigDown}
                onPointerMove={handleSigMove}
                onPointerUp={handleSigUp}
                onPointerLeave={handleSigUp}
                className="w-full h-28 rounded-xl border-2 border-dashed border-slate-300 bg-white touch-none cursor-crosshair"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={async () => {
                  const ok = await downloadElementAsPdf('bookingReceiptPaper', rcptNo || 'OPUS_Receipt');
                  onToast(ok ? tr(lang, 'PDF ফাইল ডাউনলোড হয়েছে!', 'PDF downloaded!') : tr(lang, 'PDF তৈরি করা যায়নি।', 'PDF export failed.'));
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
              >
                <Download className="w-3.5 h-3.5" /> PDF ফাইল
              </button>
              <button
                type="button"
                onClick={() => onPrintNodeById('bookingReceiptPaper')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
              >
                <Printer className="w-3.5 h-3.5" /> PDF প্রিন্ট
              </button>
              <button
                type="button"
                onClick={() => {
                  const html = document.getElementById('bookingReceiptPaper')?.innerHTML || '';
                  downloadWordDoc(html, rcptNo || 'OPUS_Receipt');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
              >
                <FileText className="w-3.5 h-3.5" /> Word (.doc)
              </button>
            </div>

            <div
              id="bookingReceiptPaper"
              className="report-paper bg-white text-slate-900 border border-slate-300 rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex justify-between items-start border-b-2 border-[#0b1f3b] pb-3">
                <div>
                  <div className="text-base font-black text-[#0b1f3b]">{brands.primary}</div>
                  <div className="text-[11px] font-bold text-emerald-700">{brands.secondary}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{profile.address}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-black text-rose-700">{rcptType}</div>
                  <div className="font-mono-num text-[11px]">No: {rcptNo}</div>
                  <div className="text-[11px]">Date: {new Date().toLocaleDateString('en-GB')}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div><b>Customer:</b> {rcptCust || '—'}</div>
                <div><b>Mobile:</b> {rcptPhone || '—'}</div>
                <div className="col-span-2"><b>Address:</b> {rcptAddr || '—'}</div>
                <div><b>Vehicle Model:</b> {rcptModel}</div>
                <div><b>Chassis / Engine No:</b> {rcptChassis || 'Assigned at Delivery'}</div>
                <div className="col-span-2"><b>Payment Mode:</b> {rcptMethod}</div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  <div className="text-[10px] text-slate-500">Agreed Price</div>
                  <div className="font-bold font-mono-num text-sm">{bdt(rcptTotal)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Received Amount</div>
                  <div className="font-black font-mono-num text-sm text-emerald-700">{bdt(rcptPaid)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Balance Due</div>
                  <div className="font-bold font-mono-num text-sm text-rose-700">
                    {bdt(Math.max(0, rcptTotal - rcptPaid))}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-700">
                <b>Remarks:</b> {rcptNote}
              </div>

              <div className="grid grid-cols-2 gap-6 pt-6 items-end text-center text-[11px]">
                <div>
                  {sigDataUrl ? (
                    <img src={sigDataUrl} alt="Customer Signature" className="h-12 mx-auto object-contain mb-1" />
                  ) : (
                    <div className="h-10" />
                  )}
                  <div className="border-t border-slate-400 pt-1 font-semibold">Customer Signature</div>
                </div>
                <div>
                  <div className="h-10 flex items-end justify-center font-bold text-[#0b1f3b] pb-1">
                    {profile.name}
                  </div>
                  <div className="border-t border-slate-400 pt-1 font-semibold">
                    Authorized Signature ({profile.role})
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= 3. BRTA REGISTRATION & FITNESS TRACKER ================= */}
      {subTab === 'brta' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={handleSaveReg}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs h-fit"
          >
            <h3 className="text-sm font-extrabold flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
              <Plus className="w-4 h-4 text-emerald-600" />
              {tr(lang, 'BRTA রেজিস্ট্রেশন ও রিনিউয়াল যোগ করুন', 'Add BRTA / Fitness Record')}
            </h3>
            <input
              value={regCust}
              onChange={(e) => setRegCust(e.target.value)}
              placeholder="Customer Name *"
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              value={regPhone}
              onChange={(e) => setRegPhone(e.target.value)}
              placeholder="Mobile Number"
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={regModel}
              onChange={(e) => setRegModel(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={`${v.name} ${v.model}`}>
                  {v.name} {v.model}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={regChassis}
                onChange={(e) => setRegChassis(e.target.value)}
                placeholder="Chassis Last 6"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                placeholder="Reg No (Dhaka-Metro)"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <select
              value={regStage}
              onChange={(e) => setRegStage(e.target.value as RegistrationEntry['stage'])}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="Pending Docs">Pending Docs</option>
              <option value="BRTA Submitted">BRTA Submitted</option>
              <option value="Number Plate Ready">Number Plate Ready</option>
              <option value="Delivered">Delivered</option>
            </select>
            <div className="grid grid-cols-3 gap-1.5">
              <div>
                <label className="block text-[10px] font-semibold mb-0.5">Fitness Due</label>
                <input
                  type="date"
                  value={fitnessDue}
                  onChange={(e) => setFitnessDue(e.target.value)}
                  className="w-full px-1.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold mb-0.5">Insurance Due</label>
                <input
                  type="date"
                  value={insuranceDue}
                  onChange={(e) => setInsuranceDue(e.target.value)}
                  className="w-full px-1.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold mb-0.5">Route Permit</label>
                <input
                  type="date"
                  value={permitDue}
                  onChange={(e) => setPermitDue(e.target.value)}
                  className="w-full px-1.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                />
              </div>
            </div>
            <input
              value={regNotes}
              onChange={(e) => setRegNotes(e.target.value)}
              placeholder="BRTA Circle / Agent Note"
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
            >
              সেভ করুন
            </button>
          </form>

          <div className="lg:col-span-8 space-y-2.5">
            {registrations.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
                কোনো BRTA রেজিস্ট্রেশন বা ফিটনেস ট্র্যাকার রেকর্ড নেই। বাম দিকের ফর্ম থেকে ডেলিভারি হওয়া গাড়ির তথ্য যোগ করুন।
              </div>
            ) : (
              registrations.map((r) => {
                const fDays = daysUntil(r.fitnessDue);
                const iDays = daysUntil(r.insuranceDue);
                const pDays = daysUntil(r.permitDue);
                const urgent = [fDays, iDays, pDays].some((d) => d !== null && d <= 30);
                return (
                  <div
                    key={r.id}
                    className={`bg-white dark:bg-slate-900 border rounded-xl p-3.5 text-xs space-y-2 ${
                      urgent ? 'border-amber-400' : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div>
                        <strong className="text-sm">{r.cust}</strong>{' '}
                        <span className="text-slate-500">({r.phone || '—'})</span>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                          {r.model} · Reg: {r.regNo || 'Pending'} · Chassis: {r.chassis || '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={r.stage}
                          onChange={(e) =>
                            onSaveRegistration(
                              { ...r, stage: e.target.value as RegistrationEntry['stage'] },
                              false
                            )
                          }
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-[11px]"
                        >
                          <option value="Pending Docs">Pending Docs</option>
                          <option value="BRTA Submitted">BRTA Submitted</option>
                          <option value="Number Plate Ready">Number Plate Ready</option>
                          <option value="Delivered">Delivered</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => onDeleteRegistration(r.id)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/40">
                        <span className="text-slate-500 block">Fitness Due</span>
                        <b>{r.fitnessDue || '—'}</b>{' '}
                        {fDays !== null && fDays <= 30 && (
                          <span className="text-rose-600 font-bold">({fDays}d)</span>
                        )}
                      </div>
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/40">
                        <span className="text-slate-500 block">Insurance Due</span>
                        <b>{r.insuranceDue || '—'}</b>{' '}
                        {iDays !== null && iDays <= 30 && (
                          <span className="text-rose-600 font-bold">({iDays}d)</span>
                        )}
                      </div>
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-800/40">
                        <span className="text-slate-500 block">Route Permit</span>
                        <b>{r.permitDue || '—'}</b>{' '}
                        {pDays !== null && pDays <= 30 && (
                          <span className="text-rose-600 font-bold">({pDays}d)</span>
                        )}
                      </div>
                    </div>

                    {urgent && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2 rounded-lg">
                        <span className="flex items-center gap-1 font-semibold">
                          <AlertCircle className="w-3.5 h-3.5" /> ৩০ দিনের মধ্যে রিনিউয়াল ডেট আসছে!
                        </span>
                        {r.phone && (
                          <a
                            href={`https://wa.me/${waDigits(r.phone)}?text=${encodeURIComponent(
                              `আসসালামু আলাইকুম ${r.cust}, আপনার ${r.model} (${r.regNo || 'গাড়ি'}) এর BRTA কাগজপত্র/ফিটনেস/ইন্সুরেন্স রিনিউয়াল সময় হয়েছে। সহযোগিতার জন্য কল করুন: ${profile.phone}`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white font-bold"
                          >
                            <MessageCircle className="w-3 h-3" /> Remind
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================= 4. LIVE AREA ROUTE MAP ================= */}
      {subTab === 'map' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-600" />
                {tr(lang, 'এরিয়া-ভিত্তিক কাস্টমার ও ভিজিট রুট ম্যাপ', 'Area Customer & Field Visit Route Map')}
              </h3>
              <p className="text-[11px] text-slate-500">
                সবুজ পিন = GPS ভিজিট প্রুফ ({proofs.filter((p) => p.hasCoords).length}) · লাল পিন = Hot কাস্টমার · নীল পিন = অন্যান্য কাস্টমার
              </p>
            </div>
            <div className="flex gap-1.5 text-xs">
              {[
                { key: 'all' as const, label: 'All Pins' },
                { key: 'proofs' as const, label: 'Visit Proofs Only' },
                { key: 'hot' as const, label: 'Hot Leads Only' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setMapFilter(f.key)}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold ${
                    mapFilter === f.key
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <a
                href="https://www.google.com/maps/search/Truck+Stand+Dhaka"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Google Maps
              </a>
            </div>
          </div>

          <div
            ref={routeMapContainerRef}
            className="w-full h-[430px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100"
          />

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> যেকোনো পিনে ক্লিক করে সরাসরি Google Maps Directions নিতে পারবেন
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
