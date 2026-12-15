import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Calculator,
  CarFront,
  CheckCircle2,
  Copy,
  GitCompare,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { fetchPublicShowroom, submitPublicShowroomInquiry } from '../lib/firebaseSync';
import { getBrandNames, tr } from '../lib/i18n';
import { bdt, formatBdt, waDigits } from '../lib/utils';
import { Lang, ShowroomInquiry, UserProfile, Vehicle } from '../types';
import { QrCodeCanvas } from './QrCodeCanvas';

interface OnlineAiShowroomProps {
  lang: Lang;
  ownerUid: string | null;
  urlOwnerUid?: string | null;
  isPublicCustomerOnly?: boolean;
  profile: UserProfile;
  vehicles: Vehicle[];
  onToggleLang?: () => void;
  onCaptureInquiryLocally?: (inq: ShowroomInquiry) => Promise<void>;
  onExitShowroom?: () => void;
  onToast: (msg: string) => void;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  recommendedIds?: string[];
  emiNote?: string;
}

export const OnlineAiShowroom: React.FC<OnlineAiShowroomProps> = ({
  lang,
  ownerUid,
  urlOwnerUid,
  isPublicCustomerOnly = false,
  profile: initialProfile,
  vehicles: initialVehicles,
  onToggleLang,
  onCaptureInquiryLocally,
  onExitShowroom,
  onToast,
}) => {
  const [remoteProfile, setRemoteProfile] = useState<Partial<UserProfile> | null>(null);
  const [remoteVehicles, setRemoteVehicles] = useState<Vehicle[] | null>(null);
  const [catFilter, setCatFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  // Instant EMI estimator inside vehicle detail modal
  const [emiPlan, setEmiPlan] = useState<'CASH' | 'HB_12' | 'HB_18' | 'HB_24' | 'HP_36' | 'HP_48'>('HB_18');

  // AI Sales Consultant Chat
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: tr(
        lang,
        'আসসালামু আলাইকুম! আমি OPUS & FAW Changan AI শোরুম কনসালট্যান্ট। আপনার ব্যবসার ধরন, বাজেট বা ০% সুদে কিস্তি সম্পর্কে যেকোনো প্রশ্ন করুন—আমি সঠিক গাড়িটি খুঁজে দেব।',
        'Welcome to OPUS & FAW Changan Official Online Showroom! Ask about prices, payloads, 0% hybrid installments, or warranty for any model.'
      ),
    },
  ]);

  // AI Smart Business & Budget Finder
  const [businessType, setBusinessType] = useState('পণ্য পরিবহন / কুরিয়ার (Cargo & Logistics)');
  const [budgetLakhs, setBudgetLakhs] = useState('28');
  const [paymentPref, setPaymentPref] = useState('0% Hybrid Installment (12-24m)');
  const [needText, setNeedText] = useState('');
  const [matchBusy, setMatchBusy] = useState(false);
  const [matchResult, setMatchResult] = useState<{
    topVehicleIds: string[];
    recommendationTitle: string;
    explanation: string;
    estimatedMonthlyIncomeNote: string;
  } | null>(null);

  // Customer Inquiry / Test Drive Lead Capture Modal
  const [leadModalVeh, setLeadModalVeh] = useState<Vehicle | null>(null);
  const [leadIntent, setLeadIntent] = useState<'Test Drive' | 'Quotation' | 'Callback'>('Test Drive');
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadBusiness, setLeadBusiness] = useState('');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadSaving, setLeadSaving] = useState(false);
  const [leadSubmitted, setLeadSubmitted] = useState(false);

  const effectiveOwnerUid = urlOwnerUid || ownerUid;

  useEffect(() => {
    if (!urlOwnerUid) return;
    fetchPublicShowroom(urlOwnerUid).then((res) => {
      if (res?.profile) setRemoteProfile(res.profile);
      if (res?.vehicles?.length) setRemoteVehicles(res.vehicles);
    });
  }, [urlOwnerUid]);

  const profile: UserProfile = useMemo(
    () => ({ ...initialProfile, ...(remoteProfile || {}) }),
    [initialProfile, remoteProfile]
  );

  const vehicles: Vehicle[] = useMemo(() => {
    const raw = remoteVehicles?.length ? remoteVehicles : initialVehicles;
    return raw.filter((v) => v.showInShowroom !== false);
  }, [remoteVehicles, initialVehicles]);

  const brands = getBrandNames(profile);

  const featuredWithPhoto = useMemo(
    () => vehicles.find((v) => Boolean(v.img)) || vehicles[0] || null,
    [vehicles]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    vehicles.forEach((v) => {
      if (v.cat) set.add(v.cat);
    });
    return ['all', ...Array.from(set)];
  }, [vehicles]);

  const filteredVehicles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return vehicles.filter((v) => {
      const catOk = catFilter === 'all' || v.cat === catFilter;
      const textOk =
        !q ||
        `${v.name} ${v.model} ${v.cat} ${v.specs} ${v.engine || ''}`.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [vehicles, catFilter, searchTerm]);

  const showroomShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?mode=showroom#showroom';
    const base = window.location.origin.replace('://ais-dev-', '://ais-pre-');
    return effectiveOwnerUid
      ? `${base}/?mode=showroom&owner=${encodeURIComponent(effectiveOwnerUid)}#showroom`
      : `${base}/?mode=showroom#showroom`;
  }, [effectiveOwnerUid]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const openVehicleDetail = (v: Vehicle) => {
    setActivePhotoIdx(0);
    setSelectedVehicle(v);
  };

  const handleRunMatcher = async (e: React.FormEvent) => {
    e.preventDefault();
    setMatchBusy(true);
    try {
      const resp = await fetch('/api/ai/showroom-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessType,
          budgetLakhs,
          paymentMode: paymentPref,
          passengerOrTon: needText,
          vehicles,
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI Match failed');
      setMatchResult(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI Match error');
    } finally {
      setMatchBusy(false);
    }
  };

  const handleSendChat = async (customText?: string) => {
    const q = (customText ?? chatInput).trim();
    if (!q || chatBusy) return;
    const nextHist: ChatMessage[] = [...chatHistory, { role: 'user', text: q }];
    setChatHistory(nextHist);
    if (!customText) setChatInput('');
    setChatBusy(true);
    try {
      const resp = await fetch('/api/ai/showroom-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: q,
          history: nextHist.slice(-6),
          vehicles,
          companyName: brands.combined,
          officerName: profile.name,
          officerPhone: profile.phone,
          address: profile.address,
          workshop: profile.workshop,
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI Chat error');
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || 'ধন্যবাদ! অনুগ্রহ করে আমাদের হেল্পলাইনে যোগাযোগ করুন।',
          recommendedIds: Array.isArray(data.recommendedVehicleIds) ? data.recommendedVehicleIds : [],
          emiNote: data.suggestedEmiNote || '',
        },
      ]);
    } catch (err) {
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'AI সংযোগ পাওয়া যায়নি। অনুগ্রহ করে সরাসরি কল করুন।',
        },
      ]);
    } finally {
      setChatBusy(false);
    }
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadName.trim() || !leadPhone.trim()) {
      onToast(tr(lang, 'আপনার নাম ও মোবাইল নম্বর দিন।', 'Please enter your name and mobile number.'));
      return;
    }
    setLeadSaving(true);
    try {
      const inq: ShowroomInquiry = {
        id: `inq_${Date.now()}`,
        custName: leadName.trim(),
        custPhone: leadPhone.trim(),
        businessType: leadBusiness.trim(),
        vehId: leadModalVeh?.id || '',
        vehTitle: leadModalVeh
          ? `${leadModalVeh.name} ${leadModalVeh.model}`
          : 'FAW / Changan Commercial Vehicle',
        intent: leadIntent,
        notes: leadNotes.trim(),
        createdAtStr: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };

      if (onCaptureInquiryLocally) {
        await onCaptureInquiryLocally(inq);
      } else if (effectiveOwnerUid) {
        await submitPublicShowroomInquiry(effectiveOwnerUid, inq);
      }
      setLeadSubmitted(true);
      onToast(tr(lang, 'আপনার রিকোয়েস্ট শোরুমে পৌঁছে গেছে!', 'Your showroom request has been sent!'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to submit');
    } finally {
      setLeadSaving(false);
    }
  };

  const computeQuickEmi = (v: Vehicle) => {
    if (emiPlan === 'CASH') {
      return {
        label: 'Cash Sale (৳1,00,000 Discount)',
        total: v.cashPrice,
        dpPct: 100,
        dpAmt: v.cashPrice,
        months: 0,
        emiAmt: 0,
      };
    }
    const base = v.instPrice || v.askPrice || v.cashPrice;
    const cfg: Record<string, { label: string; dpPct: number; mo: number; rate: number }> = {
      HB_12: { label: '0% Hybrid · 12 Months', dpPct: 35, mo: 12, rate: 0 },
      HB_18: { label: '0% Hybrid · 18 Months', dpPct: 40, mo: 18, rate: 0 },
      HB_24: { label: '0% Hybrid · 24 Months', dpPct: 40, mo: 24, rate: 0 },
      HP_36: { label: 'Easy HP · 36 Months (12% Flat)', dpPct: 20, mo: 36, rate: 12 },
      HP_48: { label: 'Easy HP · 48 Months (12% Flat)', dpPct: 20, mo: 48, rate: 12 },
    };
    const c = cfg[emiPlan] || cfg.HB_18;
    const dpAmt = Math.round(base * (c.dpPct / 100));
    const loan = Math.max(0, base - dpAmt);
    const interest = Math.round(loan * (c.rate / 100) * (c.mo / 12));
    const emiAmt = Math.round((loan + interest) / c.mo);
    return {
      label: c.label,
      total: base + interest,
      dpPct: c.dpPct,
      dpAmt,
      months: c.mo,
      emiAmt,
    };
  };

  const comparedVehicles = vehicles.filter((v) => compareIds.includes(v.id));

  const heroTitle =
    profile.showroomHeadline?.trim() ||
    tr(
      lang,
      'আপনার ব্যবসার জন্য সঠিক FAW ও Changan কমার্শিয়াল গাড়ি বেছে নিন',
      'Commercial Vehicles Engineered for Bangladesh Fleet Growth'
    );
  const heroSubtitle =
    profile.showroomSubtitle?.trim() ||
    tr(
      lang,
      'ক্যাশ ক্রয়ে ফ্ল্যাট ৳১,০০,০০০ ছাড়, ০% সুদে ১২–২৪ মাসের হাইব্রিড কিস্তি এবং মাত্র ২০% ডাউন পেমেন্টে ৩৬–৪৮ মাসের সহজ সুবিধা। সাথে কালশী মিরপুর ওয়ার্কশপে অফিসিয়াল ওয়ারেন্টি ও সার্ভিস।',
      'Flat ৳1,00,000 cash discount, 0% interest 12–24m hybrid schemes, or 20% down payment up to 48 months. Backed by Kalshi Mirpur official workshop & genuine parts.'
    );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Admin-Only Preview Bar (NEVER visible on customer share link) */}
      {!isPublicCustomerOnly && onExitShowroom && (
        <div className="bg-amber-100 dark:bg-amber-950/70 border-b border-amber-300 dark:border-amber-800 px-4 py-2 text-xs text-amber-950 dark:text-amber-200">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>
                অ্যাডমিন প্রিভিউ মোড — কাস্টমারদের শেয়ার লিংকে শুধু নিচের শোরুম পেজটি খুলবে (কোনো অ্যাডমিন বাটন বা এডিট অপশন দেখাবে না)।
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-bold hover:bg-slate-50"
              >
                <QrCode className="w-3.5 h-3.5" /> কাস্টমার লিংক ও QR
              </button>
              <button
                type="button"
                onClick={onExitShowroom}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[#0b1f3b] text-white font-bold hover:bg-slate-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> অফিস ড্যাশবোর্ডে ফিরুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Single-Row 3-Zone Customer Top Header */}
      <header className="sticky top-0 z-30 bg-[#0b1f3b] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            className="text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            {brands.shortTag}
          </a>

          {/* Zone 2: Clean Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-200">
            <a href="#fleet" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {tr(lang, 'গাড়ি সমূহ', 'Fleet Catalog')}
            </a>
            <a href="#ai-finder" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {tr(lang, 'AI মডেল ফাইন্ডার', 'AI Finder')}
            </a>
            <a href="#locations" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {tr(lang, 'শোরুম ও ওয়ার্কশপ', 'Locations')}
            </a>
            <a href="#contact" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {tr(lang, 'যোগাযোগ', 'Contact')}
            </a>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            {onToggleLang && (
              <button
                type="button"
                onClick={onToggleLang}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5" /> {lang === 'en' ? 'বাংলা' : 'EN'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <Bot className="w-4 h-4" /> {tr(lang, 'AI অ্যাসিস্ট্যান্ট', 'Ask AI Consultant')}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {/* Section 1: Flagship Split Corporate Hero Showcase */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 rounded-2xl bg-[#0b1f3b] text-white p-6 sm:p-8 flex flex-col justify-between space-y-6 border border-slate-800">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-emerald-300 tracking-wide uppercase">
                {brands.primary} · Nikunja-1, Dhaka
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight">
                {heroTitle}
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">{heroSubtitle}</p>
            </div>

            {featuredWithPhoto?.img && (
              <div
                onClick={() => openVehicleDetail(featuredWithPhoto)}
                className="relative h-56 sm:h-64 rounded-xl overflow-hidden border border-white/10 cursor-pointer group"
              >
                <img
                  src={featuredWithPhoto.img}
                  alt={`${featuredWithPhoto.name} ${featuredWithPhoto.model}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end justify-between p-4">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-bold">
                      {featuredWithPhoto.name} · {featuredWithPhoto.cat}
                    </div>
                    <div className="text-base sm:text-lg font-extrabold text-white">
                      {featuredWithPhoto.model}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-[11px] text-slate-300">{tr(lang, 'ক্যাশ মূল্য', 'Cash Price')}</div>
                    <div className="text-base font-extrabold text-emerald-300">
                      {bdt(featuredWithPhoto.cashPrice)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10 text-xs">
              <div>
                <div className="text-emerald-300 font-extrabold text-xl tabular-nums">0%</div>
                <div className="text-slate-300">{tr(lang, 'হাইব্রিড কিস্তি (২৪ মাস পর্যন্ত)', 'Hybrid Interest (Up to 24m)')}</div>
              </div>
              <div>
                <div className="text-amber-300 font-extrabold text-xl tabular-nums">৳ 1,00,000</div>
                <div className="text-slate-300">{tr(lang, 'ফ্ল্যাট ক্যাশ ডিসকাউন্ট', 'Flat Cash Discount')}</div>
              </div>
              <div>
                <div className="text-rose-300 font-extrabold text-xl tabular-nums">3 Yr / 1.5L</div>
                <div className="text-slate-300">{tr(lang, 'সর্বোচ্চ অফিসিয়াল ওয়ারেন্টি', 'Max Official Warranty')}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 text-xs">
              <a
                href={`tel:${profile.phone}`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white text-slate-900 font-bold hover:bg-slate-100"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-700" /> Call: {profile.phone}
              </a>
              <a
                href={`https://wa.me/${waDigits(profile.phone)}?text=${encodeURIComponent(
                  `আসসালামু আলাইকুম ${profile.name}, আমি আপনার অনলাইন শোরুম থেকে FAW / Changan গাড়ির বিস্তারিত জানতে চাই।`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Direct
              </a>
              <button
                type="button"
                onClick={() => {
                  setLeadSubmitted(false);
                  setLeadIntent('Test Drive');
                  setLeadModalVeh(vehicles[0] || null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
              >
                <CarFront className="w-3.5 h-3.5" /> {tr(lang, 'ফ্রি টেস্ট ড্রাইভ বুকিং', 'Book Test Drive')}
              </button>
            </div>
          </div>

          {/* Right Column: AI Smart Business & Budget Finder */}
          <form
            id="ai-finder"
            onSubmit={handleRunMatcher}
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <h2 className="text-base font-extrabold flex items-center gap-2 text-[#0b1f3b] dark:text-emerald-300">
                  <Sparkles className="w-4 h-4 text-rose-600" />
                  {tr(lang, 'AI স্মার্ট গাড়ি ফাইন্ডার', 'AI Business & Budget Finder')}
                </h2>
                <span className="text-[11px] font-semibold text-slate-500">
                  {tr(lang, 'সঠিক মডেল খুঁজুন', 'Instant Match')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {tr(lang, 'ব্যবসার ধরন', 'Business / Usage Type')}
                  </label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="পণ্য পরিবহন / কুরিয়ার (Cargo & Logistics)">পণ্য পরিবহন / কুরিয়ার (Cargo & Logistics)</option>
                    <option value="ইট, বালু, রড-সিমেন্ট ও নির্মাণ সামগ্রী (Construction)">ইট, বালু, রড-সিমেন্ট ও নির্মাণ সামগ্রী</option>
                    <option value="গার্মেন্টস ও কর্পোরেট স্টাফ ট্রান্সপোর্ট (Staff Van)">গার্মেন্টস ও কর্পোরেট স্টাফ ট্রান্সপোর্ট (Staff Van)</option>
                    <option value="স্কুল/কলেজ/রেন্ট-এ-কার প্যাসেঞ্জার সার্ভিস (Rent-A-Car)">স্কুল / রেন্ট-এ-কার প্যাসেঞ্জার সার্ভিস</option>
                    <option value="বেকারি, ফার্মাসিউটিক্যালস ও ডিলারশিপ ডেলিভারি (Distribution)">বেকারি, ওষুধ ও ডিলারশিপ ডেলিভারি</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {tr(lang, 'বাজেট (লক্ষ টাকায়)', 'Budget (in Lakhs ৳)')}
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={budgetLakhs}
                    onChange={(e) => setBudgetLakhs(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {tr(lang, 'ক্রয় মাধ্যম', 'Payment Plan')}
                  </label>
                  <select
                    value={paymentPref}
                    onChange={(e) => setPaymentPref(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="0% Hybrid Installment (12-24m)">0% Hybrid (12–24 মাস)</option>
                    <option value="Cash Purchase (1 Lakh Discount)">Cash (৳1L ছাড়)</option>
                    <option value="20% Down Payment (36-48m HP)">20% DP দীর্ঘ কিস্তি (36–48m)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    {tr(lang, 'অতিরিক্ত চাহিদা (যদি থাকে)', 'Specific Requirement')}
                  </label>
                  <input
                    value={needText}
                    onChange={(e) => setNeedText(e.target.value)}
                    placeholder={tr(lang, 'যেমন: ১১ সিট ডুয়াল এসি, বা ৩ টন ট্রাক...', 'e.g. 11 seats dual AC, or 3 ton cargo...')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>

              {matchResult && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-3.5 text-xs space-y-1.5">
                  <div className="font-extrabold text-emerald-800 dark:text-emerald-300">
                    {matchResult.recommendationTitle}
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{matchResult.explanation}</p>
                  {matchResult.estimatedMonthlyIncomeNote && (
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      ROI: {matchResult.estimatedMonthlyIncomeNote}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={matchBusy}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              {matchBusy
                ? tr(lang, 'AI বিশ্লেষণ করছে...', 'AI Analyzing Fleet...')
                : tr(lang, 'আমার ব্যবসার জন্য সেরা গাড়ি খুঁজুন', 'Find Best Vehicle with AI')}
            </button>
          </form>
        </section>

        {/* Section 2: Curated Fleet Catalog (Genuine Photos & Uniform Grid) */}
        <section id="fleet" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    catFilter === cat
                      ? 'bg-[#0b1f3b] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {cat === 'all' ? tr(lang, `সব মডেল (${vehicles.length})`, `All Models (${vehicles.length})`) : cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {compareIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCompareOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  {tr(lang, `তুলনা দেখুন (${compareIds.length}/2)`, `Compare (${compareIds.length}/2)`)}
                </button>
              )}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={tr(lang, 'মডেল বা ইঞ্জিন খুঁজুন...', 'Search model or engine...')}
                  className="pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs w-56"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredVehicles.map((v) => {
              const isAiPick = matchResult?.topVehicleIds?.includes(v.id);
              const isCompared = compareIds.includes(v.id);
              const sample18mEmi = Math.round(((v.instPrice || v.askPrice) * 0.6) / 18);
              const galleryCount = (v.img ? 1 : 0) + (Array.isArray(v.galleryImgs) ? v.galleryImgs.length : 0);
              return (
                <article
                  key={v.id}
                  className={`bg-white dark:bg-slate-900 rounded-xl border overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 ${
                    isAiPick
                      ? 'border-emerald-600 ring-2 ring-emerald-500/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <div
                      onClick={() => openVehicleDetail(v)}
                      className="relative h-52 bg-slate-900 flex items-center justify-center overflow-hidden cursor-pointer"
                    >
                      {v.img ? (
                        <img
                          src={v.img}
                          alt={`${v.name} ${v.model}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center text-white px-5 space-y-1.5">
                          <Truck className="w-9 h-9 mx-auto text-emerald-400" />
                          <div className="text-base font-extrabold tracking-tight">
                            {v.name} {v.model}
                          </div>
                          <div className="text-[11px] uppercase tracking-wider text-slate-400">{v.cat}</div>
                        </div>
                      )}
                      {isAiPick && (
                        <div className="absolute top-2.5 left-2.5 bg-emerald-600 text-white px-2.5 py-1 rounded text-[11px] font-bold">
                          AI Best Match
                        </div>
                      )}
                      {galleryCount > 1 && (
                        <div className="absolute bottom-2 right-2 bg-black/70 text-white px-2 py-0.5 rounded text-[10px] font-semibold">
                          {galleryCount} Photos
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                            {v.name} · {v.cat}
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {v.model}
                          </h3>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <div className="text-[11px] text-slate-500">{tr(lang, 'ক্যাশ মূল্য', 'Cash')}</div>
                          <div className="text-[15px] font-extrabold text-emerald-700 dark:text-emerald-400">
                            {bdt(v.cashPrice)}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {v.specs}
                      </p>

                      <div className="grid grid-cols-2 gap-2 pt-2.5 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <span className="text-slate-400 block">0% Hybrid (18m)</span>
                          <b className="tabular-nums text-slate-900 dark:text-slate-100">{bdt(sample18mEmi)}/mo</b>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Warranty</span>
                          <b className="truncate block">{v.warranty?.split(',')[0] || 'Official'}</b>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4 pt-1 flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => openVehicleDetail(v)}
                      className="flex-1 py-2 px-3 rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-white font-semibold"
                    >
                      {tr(lang, 'বিস্তারিত ও EMI', 'Specs & EMI')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLeadSubmitted(false);
                        setLeadIntent('Test Drive');
                        setLeadModalVeh(v);
                      }}
                      className="py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                    >
                      {tr(lang, 'বুকিং/কল', 'Book / Ask')}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCompare(v.id)}
                      className={`py-2 px-2.5 rounded-lg border font-semibold ${
                        isCompared
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                      title="Compare"
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Section 3: Flagship Showroom & Official Service Workshop */}
        <section id="locations" className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-sm text-[#0b1f3b] dark:text-emerald-300">
              <MapPin className="w-4 h-4 text-emerald-700" />
              {tr(lang, 'প্রধান শোরুম ও সেলস ডেস্ক', 'Head Office & Flagship Showroom')}
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{profile.address}</p>
            <div className="text-[11px] text-slate-500">
              সকাল ১০টা – সন্ধ্যা ৭টা (শনিবার – বৃহস্পতিবার) · সরাসরি টেস্ট ড্রাইভ ও ডকুমেন্ট পরামর্শ।
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-sm text-[#0b1f3b] dark:text-emerald-300">
              <Wrench className="w-4 h-4 text-rose-600" />
              {tr(lang, 'অফিসিয়াল ওয়ার্কশপ ও জেনুইন স্পেয়ার পার্টস', 'Dedicated Service Workshop & Spare Parts')}
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{profile.workshop}</p>
            <div className="text-[11px] text-slate-500">
              প্রতিটি নতুন গাড়ির সাথে ফ্রি সার্ভিসিং ও অভিজ্ঞ টেকনিশিয়ান দ্বারা সম্পূর্ণ মেইনটেন্যান্স সুবিধা।
            </div>
          </div>
        </section>

        {/* Section 4: Footer Contact */}
        <footer
          id="contact"
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4 text-xs"
        >
          <div className="space-y-1">
            <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100">{brands.combined}</div>
            <div className="text-slate-500">
              Sales Consultant: {profile.name} ({profile.role}) · {profile.phone} · {profile.email}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${profile.phone}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-bold"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-700" /> {profile.phone}
            </a>
            <a
              href={`https://wa.me/${waDigits(profile.phone)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp Showroom Desk
            </a>
          </div>
        </footer>
      </main>

      {/* Vehicle Details, Genuine Photo Gallery & Instant EMI Modal */}
      {selectedVehicle && (() => {
        const calc = computeQuickEmi(selectedVehicle);
        const allPhotos = [
          ...(selectedVehicle.img ? [selectedVehicle.img] : []),
          ...(Array.isArray(selectedVehicle.galleryImgs) ? selectedVehicle.galleryImgs : []),
        ];
        const currentPhoto = allPhotos[activePhotoIdx] || allPhotos[0] || '';
        return (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <div className="text-xs text-slate-500">
                    {selectedVehicle.name} · {selectedVehicle.cat}
                  </div>
                  <h3 className="text-lg font-extrabold">{selectedVehicle.model}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedVehicle(null)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2.5">
                  {currentPhoto ? (
                    <div className="space-y-2">
                      <img
                        src={currentPhoto}
                        alt={selectedVehicle.model}
                        referrerPolicy="no-referrer"
                        className="w-full h-52 object-cover rounded-xl border border-slate-200 dark:border-slate-800"
                      />
                      {allPhotos.length > 1 && (
                        <div className="flex gap-2 overflow-x-auto pb-1">
                          {allPhotos.map((photo, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setActivePhotoIdx(idx)}
                              className={`shrink-0 rounded-lg overflow-hidden border-2 ${
                                idx === activePhotoIdx
                                  ? 'border-emerald-600'
                                  : 'border-slate-200 dark:border-slate-700 opacity-75'
                              }`}
                            >
                              <img
                                src={photo}
                                alt={`${selectedVehicle.model} ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-16 h-12 object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="h-40 rounded-xl bg-slate-900 text-white flex flex-col items-center justify-center p-4 text-center">
                      <Truck className="w-8 h-8 text-emerald-400 mb-1" />
                      <div className="font-extrabold">
                        {selectedVehicle.name} {selectedVehicle.model}
                      </div>
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                    <div>
                      <b>Engine:</b> {selectedVehicle.engine || '—'}
                    </div>
                    <div>
                      <b>Power:</b> {selectedVehicle.power || '—'}
                    </div>
                    <div>
                      <b>Transmission:</b> {selectedVehicle.trans || '—'}
                    </div>
                    <div>
                      <b>Tyres &amp; Brakes:</b> {selectedVehicle.tyre || '—'} · {selectedVehicle.brake || '—'}
                    </div>
                    <div>
                      <b>Dimensions / Capacity:</b> {selectedVehicle.dim || selectedVehicle.seat || '—'}
                    </div>
                    <div>
                      <b>Warranty:</b> {selectedVehicle.warranty || '—'}
                    </div>
                    <div>
                      <b>Free Service:</b> {selectedVehicle.service || '—'}
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
                    <div className="font-bold flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                      <Calculator className="w-4 h-4" /> {tr(lang, 'ইনস্ট্যান্ট কিস্তি ক্যালকুলেটর', 'Instant EMI Estimator')}
                    </div>
                    <select
                      value={emiPlan}
                      onChange={(e) => setEmiPlan(e.target.value as typeof emiPlan)}
                      className="w-full px-2.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-950 font-semibold"
                    >
                      <option value="CASH">Cash Sale (৳1,00,000 Flat Discount)</option>
                      <option value="HB_12">HB 12 Months (35% DP, 0% Interest)</option>
                      <option value="HB_18">HB 18 Months (40% DP, 0% Interest)</option>
                      <option value="HB_24">HB 24 Months (40% DP, 0% Interest)</option>
                      <option value="HP_36">HP 36 Months (20% DP, 12% Flat)</option>
                      <option value="HP_48">HP 48 Months (20% DP, 12% Flat)</option>
                    </select>

                    <div className="space-y-1.5 pt-1 tabular-nums">
                      <div className="flex justify-between">
                        <span>
                          {tr(lang, 'ডাউন পেমেন্ট:', 'Down Payment:')} ({calc.dpPct}%)
                        </span>
                        <b>{bdt(calc.dpAmt)}</b>
                      </div>
                      {calc.months > 0 ? (
                        <div className="flex justify-between text-sm text-emerald-800 dark:text-emerald-300 font-extrabold">
                          <span>{tr(lang, `মাসিক কিস্তি (${calc.months} মাস):`, `Monthly EMI (${calc.months}m):`)}</span>
                          <span>৳ {formatBdt(calc.emiAmt)}</span>
                        </div>
                      ) : (
                        <div className="flex justify-between text-sm text-emerald-800 dark:text-emerald-300 font-extrabold">
                          <span>{tr(lang, 'নগদ পরিশোধ:', 'Net Cash Total:')}</span>
                          <span>৳ {formatBdt(calc.total)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const v = selectedVehicle;
                        setSelectedVehicle(null);
                        setLeadSubmitted(false);
                        setLeadIntent('Quotation');
                        setLeadModalVeh(v);
                      }}
                      className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                    >
                      {tr(lang, 'এই মডেলের অফিশিয়াল কোটেশন ও কলব্যাক নিন', 'Request Official Quotation / Callback')}
                    </button>
                    <a
                      href={`https://wa.me/${waDigits(profile.phone)}?text=${encodeURIComponent(
                        `আসসালামু আলাইকুম, আমি অনলাইন শোরুম থেকে ${selectedVehicle.name} ${selectedVehicle.model} (${calc.label}) সম্পর্কে বিস্তারিত জানতে চাই।`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 rounded-lg bg-[#0b1f3b] text-white font-bold text-center"
                    >
                      WhatsApp-এ জিজ্ঞাসা করুন
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 2-Vehicle Comparison Modal */}
      {compareOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <GitCompare className="w-4 h-4 text-rose-600" /> {tr(lang, 'পাশাপাশি গাড়ি তুলনা', 'Side-by-Side Comparison')}
              </h3>
              <button type="button" onClick={() => setCompareOpen(false)} className="px-2 py-1 rounded border text-xs">
                ✕
              </button>
            </div>
            {comparedVehicles.length === 0 ? (
              <div className="text-xs text-slate-500 py-6 text-center">তুলনা করার জন্য ২টি গাড়ি সিলেক্ট করুন।</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800">
                      <th className="p-2.5 text-left border border-slate-200 dark:border-slate-700">Feature</th>
                      {comparedVehicles.map((v) => (
                        <th key={v.id} className="p-2.5 text-left border border-slate-200 dark:border-slate-700">
                          {v.name} {v.model}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { k: 'Cash Price', fn: (v: Vehicle) => bdt(v.cashPrice) },
                      { k: 'Asking / Installment', fn: (v: Vehicle) => bdt(v.askPrice) },
                      { k: 'Engine', fn: (v: Vehicle) => v.engine || '—' },
                      { k: 'Power', fn: (v: Vehicle) => v.power || '—' },
                      { k: 'Dimensions / Seating', fn: (v: Vehicle) => v.dim || v.seat || '—' },
                      { k: 'Warranty', fn: (v: Vehicle) => v.warranty || '—' },
                      { k: 'Free Service', fn: (v: Vehicle) => v.service || '—' },
                    ].map((row) => (
                      <tr key={row.k}>
                        <td className="p-2 font-semibold border border-slate-200 dark:border-slate-700">{row.k}</td>
                        {comparedVehicles.map((v) => (
                          <td key={v.id} className="p-2 border border-slate-200 dark:border-slate-700 tabular-nums">
                            {row.fn(v)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Customer Lead Capture / Test Drive Booking Modal */}
      {leadModalVeh && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
          <form
            onSubmit={handleLeadSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs"
          >
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                {leadModalVeh.name} {leadModalVeh.model}
              </h3>
              <button type="button" onClick={() => setLeadModalVeh(null)} className="px-2 py-1 rounded border">
                ✕
              </button>
            </div>

            {leadSubmitted ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <div className="text-sm font-extrabold">
                  {tr(lang, 'ধন্যবাদ! আপনার রিকোয়েস্ট গ্রহণ করা হয়েছে।', 'Thank you! Request received.')}
                </div>
                <p className="text-slate-500">
                  {profile.name} ({profile.phone}) খুব শীঘ্রই আপনার সাথে যোগাযোগ করবেন।
                </p>
                <button
                  type="button"
                  onClick={() => setLeadModalVeh(null)}
                  className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-bold"
                >
                  {tr(lang, 'ঠিক আছে', 'Done')}
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Test Drive', 'Quotation', 'Callback'] as const).map((it) => (
                    <button
                      key={it}
                      type="button"
                      onClick={() => setLeadIntent(it)}
                      className={`py-1.5 rounded-lg font-semibold border ${
                        leadIntent === it
                          ? 'bg-[#0b1f3b] text-white border-[#0b1f3b]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {it}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">আপনার নাম *</label>
                  <input
                    required
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="মো. করিম উদ্দিন"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">মোবাইল নম্বর *</label>
                  <input
                    required
                    value={leadPhone}
                    onChange={(e) => setLeadPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">ব্যবসা / এলাকা</label>
                  <input
                    value={leadBusiness}
                    onChange={(e) => setLeadBusiness(e.target.value)}
                    placeholder="ট্রান্সপোর্ট / গাবতলী"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">মন্তব্য (যদি থাকে)</label>
                  <textarea
                    rows={2}
                    value={leadNotes}
                    onChange={(e) => setLeadNotes(e.target.value)}
                    placeholder="কিস্তি বা ডাউন পেমেন্ট নিয়ে কোনো প্রশ্ন..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <button
                  type="submit"
                  disabled={leadSaving}
                  className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                >
                  {leadSaving ? 'পাঠানো হচ্ছে...' : tr(lang, 'রিকোয়েস্ট পাঠান', 'Submit Request')}
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {/* Admin-Only Share Showroom QR & Link Modal (Hidden from Customer Public View) */}
      {!isPublicCustomerOnly && qrOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm">কাস্টমার AI শোরুম শেয়ার ও QR কোড</h3>
              <button type="button" onClick={() => setQrOpen(false)} className="px-2 py-1 rounded border">
                ✕
              </button>
            </div>
            <div className="flex justify-center bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <QrCodeCanvas value={showroomShareUrl} size={156} alt="OPUS AI Showroom QR" />
            </div>
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[11px] break-all">
              {showroomShareUrl}
            </div>
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(showroomShareUrl);
                  onToast('কাস্টমার শোরুম লিংক কপি হয়েছে!');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border font-semibold"
              >
                <Copy className="w-3.5 h-3.5" /> লিংক কপি
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `আমাদের ${brands.combined} এর অনলাইন শোরুম ভিজিট করুন — সব গাড়ির আসল ছবি, দাম ও কিস্তি সুবিধা দেখুন:\n${showroomShareUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-emerald-700 text-white font-bold"
              >
                <Send className="w-3.5 h-3.5" /> WhatsApp শেয়ার
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Floating 24/7 AI Consultant Drawer */}
      {chatOpen && (
        <div className="fixed inset-0 sm:inset-auto sm:bottom-5 sm:right-5 z-50 sm:w-96 sm:max-h-[82vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 sm:rounded-2xl shadow-2xl flex flex-col">
          <div className="bg-[#0b1f3b] text-white px-4 py-3 sm:rounded-t-2xl flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-emerald-300" />
              <div>
                <div className="text-xs font-extrabold">AI Sales Consultant</div>
                <div className="text-[10px] text-emerald-300">{brands.shortTag}</div>
              </div>
            </div>
            <button type="button" onClick={() => setChatOpen(false)} className="p-1 rounded bg-white/10 text-xs">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs max-h-[60vh]">
            {chatHistory.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#0b1f3b] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {m.text}
                </div>
                {m.recommendedIds && m.recommendedIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {vehicles
                      .filter((v) => m.recommendedIds?.includes(v.id))
                      .map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setChatOpen(false);
                            openVehicleDetail(v);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold"
                        >
                          {v.name} {v.model} →
                        </button>
                      ))}
                  </div>
                )}
              </div>
            ))}
            {chatBusy && <div className="text-[11px] text-slate-400">AI লিখছে...</div>}
          </div>

          <div className="px-3 pb-2 flex flex-wrap gap-1">
            {[
              '০% সুদে কিস্তি কীভাবে নেব?',
              '১ টন পিকআপ ক্যাশ দাম কত?',
              '১১ বা ১৪ সিট এসি ভ্যান দেখান',
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSendChat(q)}
                className="text-[10px] px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex gap-2"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={tr(lang, 'যেকোনো প্রশ্ন লিখুন...', 'Ask anything...')}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <button
              type="submit"
              disabled={chatBusy}
              className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
