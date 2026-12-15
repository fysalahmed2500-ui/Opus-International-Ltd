import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  MessageCircle,
  Presentation,
  Printer,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  X,
} from 'lucide-react';
import { getBrandNames, tr } from '../lib/i18n';
import { bdt, downloadElementAsPdf } from '../lib/utils';
import {
  CompetitorEntry,
  Customer,
  Lang,
  Quotation,
  SalesPlans,
  TestDrive,
  UserProfile,
  Vehicle,
  VisitProof,
} from '../types';

interface CompetitorPptModalProps {
  open: boolean;
  initialSlide?: number;
  initialCompetitorId?: string;
  lang: Lang;
  profile: UserProfile;
  plans: SalesPlans;
  vehicles: Vehicle[];
  competitors: CompetitorEntry[];
  customers: Customer[];
  proofs: VisitProof[];
  quotations: Quotation[];
  testDrives: TestDrive[];
  executiveSummary: {
    wonCount: number;
    hotCount: number;
    salesTotal: number;
    totalExp: number;
    todayStr: string;
  };
  onClose: () => void;
  onEditCompetitors: () => void;
  onPrintPaper?: (elementId: string) => void;
}

const SLIDE_NAMES_BN = [
  '১. এক্সিকিউটিভ ব্রিফিং',
  '২. কম্পিটিটর ব্যাটলকার্ড',
  '৩. গাড়ি লাইনআপ',
  '৪. OPUS সেলস পলিসি',
  '৫. ফিল্ড ভিজিট প্রুফ',
  '৬. ম্যানেজমেন্ট প্ল্যান',
];

const SLIDE_NAMES_EN = [
  '1. Executive Briefing',
  '2. Competitor Battlecards',
  '3. Vehicle Lineup',
  '4. OPUS Sales Policy',
  '5. Field Visit Proofs',
  '6. Action Plan',
];

export const CompetitorPptModal: React.FC<CompetitorPptModalProps> = ({
  open,
  initialSlide = 0,
  initialCompetitorId,
  lang,
  profile,
  plans,
  vehicles,
  competitors,
  customers,
  proofs,
  quotations,
  testDrives,
  executiveSummary,
  onClose,
  onEditCompetitors,
  onPrintPaper,
}) => {
  const [slide, setSlide] = useState(initialSlide);
  const [selectedCompId, setSelectedCompId] = useState<string>(
    initialCompetitorId || competitors[0]?.id || ''
  );

  useEffect(() => {
    if (open) {
      setSlide(initialSlide);
      if (initialCompetitorId) {
        setSelectedCompId(initialCompetitorId);
      } else if (!competitors.some((c) => c.id === selectedCompId) && competitors[0]) {
        setSelectedCompId(competitors[0].id);
      }
    }
  }, [open, initialSlide, initialCompetitorId, competitors, selectedCompId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setSlide((s) => Math.min(5, s + 1));
      if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const brands = getBrandNames(profile);

  const activeComp = useMemo(
    () => competitors.find((c) => c.id === selectedCompId) || competitors[0] || null,
    [competitors, selectedCompId]
  );

  const matchedVehicle = useMemo(() => {
    if (!activeComp) return null;
    return (
      vehicles.find((v) => v.id === activeComp.ourVehId) ||
      vehicles.find((v) =>
        `${v.name} ${v.model}`.toLowerCase().includes(activeComp.ourVehName.toLowerCase())
      ) ||
      null
    );
  }, [activeComp, vehicles]);

  if (!open) return null;

  const slideLabels = lang === 'bn' ? SLIDE_NAMES_BN : SLIDE_NAMES_EN;
  const ourCashPrice = matchedVehicle?.cashPrice || 0;
  const ourAskPrice = matchedVehicle?.askPrice || ourCashPrice;
  const priceDiffVsCash = activeComp && ourCashPrice ? activeComp.compPrice - ourCashPrice : 0;

  const battleShareText = activeComp
    ? `*${brands.combined} — Competitor Comparison*\nOur Model: ${activeComp.ourVehName} (${ourCashPrice ? `Cash ${bdt(ourCashPrice)} / Ask ${bdt(ourAskPrice)}` : 'OPUS Offer'})\nVs Competitor: ${activeComp.compBrand} ${activeComp.compModel} (${bdt(activeComp.compPrice)})\n${priceDiffVsCash > 0 ? `Customer Saves: ${bdt(priceDiffVsCash)} on Cash!\n` : ''}\nKey Advantages:\n${activeComp.ourAdvantage.map((a) => `✅ ${a}`).join('\n')}\n\nSummary: ${activeComp.bossSummaryPoint}`
    : '';

  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between p-3 sm:p-6 overflow-y-auto">
      {/* Top Presentation Chrome */}
      <div className="max-w-6xl mx-auto w-full flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Presentation className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-emerald-400 tracking-wide uppercase truncate">
              OPUS SALESPRO V10 — EXECUTIVE PPT ({slide + 1} / 6)
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {brands.combined} · {profile.name}
            </div>
          </div>
        </div>

        {/* Slide Jump Strip */}
        <div className="flex flex-wrap items-center gap-1">
          {slideLabels.map((lbl, idx) => (
            <button
              key={lbl}
              type="button"
              onClick={() => setSlide(idx)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition whitespace-nowrap ${
                slide === idx
                  ? idx === 1
                    ? 'bg-rose-600 text-white shadow'
                    : 'bg-emerald-600 text-white shadow'
                  : 'bg-white/5 hover:bg-white/15 text-slate-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-rose-600 text-xs font-semibold transition"
        >
          <X className="w-3.5 h-3.5" /> {tr(lang, 'বন্ধ', 'Close')}
        </button>
      </div>

      {/* Main Slide Body */}
      <div className="max-w-6xl mx-auto w-full my-4 flex-1 flex items-center">
        <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-8 shadow-2xl space-y-5">
          {/* SLIDE 0: EXECUTIVE BRIEFING */}
          {slide === 0 && (
            <>
              <div>
                <div className="text-xs uppercase tracking-widest text-rose-400 font-bold">
                  {profile.name} ({profile.role}) · {executiveSummary.todayStr}
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
                  {brands.combined} — Executive Sales Briefing
                </h2>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700">
                  <div className="text-[11px] text-slate-400">Customer Pipeline</div>
                  <div className="text-2xl font-black font-mono-num mt-1">{customers.length}</div>
                  <div className="text-xs text-rose-400 mt-1">Hot Leads: {executiveSummary.hotCount}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700">
                  <div className="text-[11px] text-slate-400">Field Visit Proofs</div>
                  <div className="text-2xl font-black font-mono-num mt-1">{proofs.length}</div>
                  <div className="text-xs text-emerald-400 mt-1">GPS + Media Verified</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700">
                  <div className="text-[11px] text-slate-400">Closed-Won Sales</div>
                  <div className="text-2xl font-black font-mono-num mt-1">{executiveSummary.wonCount}</div>
                  <div className="text-xs text-amber-300 mt-1 font-mono-num">{bdt(executiveSummary.salesTotal)}</div>
                </div>
                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700">
                  <div className="text-[11px] text-slate-400">Official Quotations</div>
                  <div className="text-2xl font-black font-mono-num mt-1">{quotations.length}</div>
                  <div className="text-xs text-sky-400 mt-1">Goal: {bdt(profile.goal)}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
                <div className="text-sm text-slate-300">
                  {tr(
                    lang,
                    'বসকে এক ক্লিকে আমাদের গাড়ি বনাম মার্কেট কম্পিটিটর পার্থক্য দেখাতে পাশের স্লাইডে যান।',
                    'Jump straight to Slide 2 to show Management a 1-click head-to-head Competitor Comparison.'
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSlide(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold shadow"
                >
                  <Award className="w-4 h-4" />
                  {tr(lang, '১-ক্লিক কম্পিটিটর স্লাইড খুলুন', 'Open Competitor Battlecard Slide')}
                </button>
              </div>
            </>
          )}

          {/* SLIDE 1: 1-CLICK COMPETITOR BATTLECARDS (HERO SLIDE) */}
          {slide === 1 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-widest text-rose-400 font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    {tr(
                      lang,
                      'বস ও ক্লায়েন্ট প্রেজেন্টেশন · ১-ক্লিক হেড-টু-হেড তুলনা',
                      'Boss & Client Briefing · 1-Click Head-to-Head Comparison'
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold mt-0.5">
                    {activeComp
                      ? `${activeComp.ourVehName}  vs  ${activeComp.compModel}`
                      : tr(lang, 'কম্পিটিটর তুলনা', 'Competitor Comparison')}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditCompetitors();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> {tr(lang, 'ফর্ম এডিট/যোগ', 'Edit / Add Form')}
                  </button>
                  {battleShareText && (
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(battleShareText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void downloadElementAsPdf('competitorPptPaper', 'OPUS_Competitor_Battlecards')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF ফাইল
                  </button>
                  <button
                    type="button"
                    onClick={() => (onPrintPaper ? onPrintPaper('competitorPptPaper') : window.print())}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" /> PDF প্রিন্ট
                  </button>
                </div>
              </div>

              {/* 1-Click Model Selector Bar */}
              <div className="flex flex-wrap gap-1.5 bg-slate-950/70 p-2 rounded-xl border border-slate-800">
                {competitors.map((c) => {
                  const active = activeComp?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCompId(c.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                        active
                          ? 'bg-emerald-600 text-white shadow'
                          : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
                      }`}
                    >
                      {c.ourVehName} <span className="opacity-70 font-normal">vs</span> {c.compBrand}
                    </button>
                  );
                })}
              </div>

              {activeComp ? (
                <>
                  {/* Head-to-Head Comparison Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* Side-by-Side Spec Matrix */}
                    <div className="lg:col-span-7 rounded-xl border border-slate-700 overflow-hidden bg-slate-950/60">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-800 text-left">
                            <th className="p-2.5 text-slate-400 font-bold uppercase text-[10px]">Parameter</th>
                            <th className="p-2.5 text-emerald-300 font-extrabold">
                              OPUS ({activeComp.ourVehName})
                            </th>
                            <th className="p-2.5 text-rose-300 font-extrabold">
                              Competitor ({activeComp.compBrand})
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          <tr>
                            <td className="p-2.5 text-slate-400 font-semibold">Model</td>
                            <td className="p-2.5 font-bold text-white">{activeComp.ourVehName}</td>
                            <td className="p-2.5 text-slate-300">{activeComp.compModel}</td>
                          </tr>
                          <tr>
                            <td className="p-2.5 text-slate-400 font-semibold">Price / Offer</td>
                            <td className="p-2.5 font-mono-num">
                              <span className="font-black text-emerald-400 text-sm">
                                {ourCashPrice ? bdt(ourCashPrice) : 'Special Offer'}
                              </span>
                              {ourAskPrice > ourCashPrice && (
                                <span className="block text-[10px] text-slate-400">
                                  Ask: {bdt(ourAskPrice)} (৳1L Cash Disc.)
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 font-mono-num font-bold text-rose-300">
                              {bdt(activeComp.compPrice)}
                              {priceDiffVsCash > 0 && (
                                <span className="block text-[10px] text-emerald-400 font-semibold">
                                  OPUS {bdt(priceDiffVsCash)} সাশ্রয়ী!
                                </span>
                              )}
                            </td>
                          </tr>
                          <tr>
                            <td className="p-2.5 text-slate-400 font-semibold">Engine &amp; Power</td>
                            <td className="p-2.5 text-slate-200">
                              {matchedVehicle?.engine || 'Heavy-Duty Commercial'}{' '}
                              {matchedVehicle?.power ? `(${matchedVehicle.power})` : ''}
                            </td>
                            <td className="p-2.5 text-slate-300">{activeComp.compEngine || '—'}</td>
                          </tr>
                          <tr>
                            <td className="p-2.5 text-slate-400 font-semibold">Payload / Seats</td>
                            <td className="p-2.5 text-slate-200">
                              {matchedVehicle?.dim || matchedVehicle?.seat || matchedVehicle?.specs || '—'}
                            </td>
                            <td className="p-2.5 text-slate-300">{activeComp.compPayload || '—'}</td>
                          </tr>
                          <tr>
                            <td className="p-2.5 text-slate-400 font-semibold">Warranty &amp; Free Service</td>
                            <td className="p-2.5 text-emerald-300 font-semibold">
                              {matchedVehicle?.warranty || 'Up to 3 Yr / 1.5L KM'}{' '}
                              {matchedVehicle?.service ? `· ${matchedVehicle.service.slice(0, 48)}` : ''}
                            </td>
                            <td className="p-2.5 text-slate-300">{activeComp.compWarranty || '—'}</td>
                          </tr>
                          <tr>
                            <td className="p-2.5 text-slate-400 font-semibold">Installment / EMI</td>
                            <td className="p-2.5 text-amber-300 font-semibold">
                              0% Hybrid (12–24m) &amp; 20% DP (36–48m HP)
                            </td>
                            <td className="p-2.5 text-slate-300">{activeComp.compEmi || '—'}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Why We Win + Competitor Gaps */}
                    <div className="lg:col-span-5 space-y-3">
                      <div className="p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-700/60 space-y-2">
                        <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4" />
                          {tr(lang, 'কেন আমরাই সেরা (Why OPUS Wins)', 'Why OPUS / FAW / Changan Wins')}
                        </div>
                        <ul className="space-y-1.5 text-xs text-slate-100">
                          {activeComp.ourAdvantage.map((adv, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{adv}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-800/60 space-y-2">
                        <div className="text-xs font-extrabold text-rose-300 flex items-center gap-1.5">
                          <TrendingDown className="w-4 h-4" />
                          {tr(
                            lang,
                            `প্রতিযোগীর সীমাবদ্ধতা (${activeComp.compBrand})`,
                            `Competitor Weaknesses (${activeComp.compBrand})`
                          )}
                        </div>
                        <ul className="space-y-1.5 text-xs text-slate-200">
                          {activeComp.compWeaknesses.map((w, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                              <span>{w}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Boss 1-Line Pitch Box */}
                  <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-500/15 to-emerald-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs sm:text-sm">
                      <span className="font-extrabold text-amber-300 uppercase tracking-wider mr-2">
                        {tr(lang, 'বস সামারি পয়েন্ট:', 'Executive Takeaway:')}
                      </span>
                      <span className="text-white font-semibold">{activeComp.bossSummaryPoint}</span>
                    </div>
                    {priceDiffVsCash > 0 && (
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-black font-mono-num shrink-0">
                        +{bdt(priceDiffVsCash)} Client Advantage
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-10 text-center text-sm text-slate-400">
                  No competitor battlecards configured yet. Click Edit / Add Form to add one.
                </div>
              )}
            </div>
          )}

          {/* SLIDE 2: FEATURED COMMERCIAL LINEUP */}
          {slide === 2 && (
            <>
              <div>
                <div className="text-xs uppercase tracking-widest text-rose-400 font-bold">
                  FAW &amp; Changan Commercial Fleet
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
                  Top Featured Commercial Models
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {vehicles.slice(0, 6).map((v) => (
                  <div
                    key={v.id}
                    className="p-3.5 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-emerald-400">{v.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-700 text-slate-200">{v.cat}</span>
                    </div>
                    <div className="font-bold text-sm">{v.model}</div>
                    <div className="text-xs text-slate-300 font-mono-num">
                      Cash: <strong className="text-emerald-300">{bdt(v.cashPrice)}</strong> · Ask:{' '}
                      <span>{bdt(v.askPrice)}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 line-clamp-2">{v.specs}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* SLIDE 3: OPUS SALES POLICY */}
          {slide === 3 && (
            <>
              <div>
                <div className="text-xs uppercase tracking-widest text-rose-400 font-bold">
                  Cash, 0% Hybrid &amp; Installment Options
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
                  OPUS Sales Policy Highlights
                </h2>
              </div>
              <ul className="space-y-3 text-sm sm:text-base text-slate-200">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <b>0% Interest Hybrid Scheme:</b> 12 Months (35% DP), 18 Months (40% DP), &amp; 24 Months (40% DP) across Star 1T, FAW VR 28, VR 33, VH 33.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <b>Special 30% DP Plan:</b> 24 Months 0% Interest Hybrid with +৳1,00,000 adjustment for low-capital buyers.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <b>Long-Term Installment (HP):</b> 36 &amp; 48 Months with just 20% Down Payment @ 12% Flat Rate.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <b>Cash Sale Advantage:</b> Flat ৳1,00,000 Cash Discount + Up to 3 Years / 1,50,000 KM Warranty + 4–6 Free Services at Kalshi Mirpur Workshop.
                  </span>
                </li>
              </ul>
            </>
          )}

          {/* SLIDE 4: RECENT FIELD VISITS */}
          {slide === 4 && (
            <>
              <div>
                <div className="text-xs uppercase tracking-widest text-rose-400 font-bold">
                  Total Verified Proofs: {proofs.length}
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
                  Recent Field Visits &amp; Area Coverage
                </h2>
              </div>
              <div className="space-y-2.5">
                {proofs.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No visit proofs yet — capture live GPS &amp; photos from Market Visit Form or Visit Proofs tab.
                  </p>
                ) : (
                  proofs.slice(0, 6).map((p) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-xl bg-slate-800/70 border border-slate-700 flex flex-wrap justify-between items-center gap-2 text-xs"
                    >
                      <div>
                        <strong className="text-sm text-white">{p.name}</strong>{' '}
                        <span className="text-slate-400">({p.phone || '—'})</span> ·{' '}
                        <span className="text-emerald-400 font-semibold">{p.veh || '—'}</span>
                      </div>
                      <div className="text-slate-300">
                        {p.shortLoc || p.loc || 'Bangladesh'} · <span className="text-slate-400">{p.date}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* SLIDE 5: ACTION PLAN & ALIGNMENT */}
          {slide === 5 && (
            <>
              <div>
                <div className="text-xs uppercase tracking-widest text-rose-400 font-bold">
                  {plans.weekTitle || 'Weekly Target'} ({plans.weekRange || 'Current Week'})
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
                  Action Plan &amp; Management Alignment
                </h2>
              </div>
              <ul className="space-y-3 text-sm sm:text-base text-slate-200">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span><b>CEO / Management Note:</b> {plans.ceoNote || 'Focus on fast corporate & transport conversions'}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span><b>Weekly Field Focus:</b> {plans.weeklyPlan || '—'}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span><b>Scheduled Test Drives:</b> {testDrives.filter((t) => t.status === 'Scheduled').length}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span><b>Monthly Revenue Target:</b> <span className="font-mono-num">{bdt(profile.goal)}</span></span>
                </li>
              </ul>
            </>
          )}
        </div>
      </div>

      {/* Bottom Slide Controls */}
      <div className="max-w-6xl mx-auto w-full flex justify-between items-center gap-3 pt-2 border-t border-white/10">
        <div className="text-[11px] text-slate-400 hidden sm:block">
          Tip: Arrow keys (← / →) দিয়ে স্লাইড বদলাতে পারবেন
        </div>
        <div className="flex items-center gap-3 mx-auto sm:mx-0">
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold"
          >
            <ChevronLeft className="w-4 h-4" /> {tr(lang, 'পূর্বের স্লাইড', 'Previous')}
          </button>
          <button
            type="button"
            disabled={slide === 5}
            onClick={() => setSlide((s) => Math.min(5, s + 1))}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold"
          >
            {tr(lang, 'পরবর্তী স্লাইড', 'Next')} <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Clean Light A4 Printable Competitor Battlecard Sheet */}
      <div className="fixed -left-[99999px] top-0 pointer-events-none no-print" aria-hidden="true">
        <div id="competitorPptPaper" className="opus-paper">
          <div className="opus-hd">
            <div>
              <div className="opus-logo" style={{ fontSize: '22px', fontStyle: 'normal' }}>
                {brands.primary}
              </div>
              <div className="opus-sub" style={{ fontSize: '11px', color: '#047857' }}>
                {brands.secondary}
              </div>
              <div style={{ fontSize: '10.5px', color: '#475569' }}>{profile.address}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <b style={{ fontSize: '14px', color: '#991b1b' }}>EXECUTIVE COMPETITOR BATTLECARD</b>
              <br />
              <span>Date: {executiveSummary.todayStr}</span>
              <br />
              <span>Prepared by: <b>{profile.name}</b> ({profile.phone})</span>
            </div>
          </div>

          {activeComp && (
            <>
              <div className="report-paper-ttl">
                1. Head-to-Head Focus: {activeComp.ourVehName} vs {activeComp.compBrand} {activeComp.compModel}
              </div>
              <table className="opus-tbl">
                <thead>
                  <tr>
                    <th>Parameter</th>
                    <th>OPUS ({activeComp.ourVehName})</th>
                    <th>Competitor ({activeComp.compBrand} {activeComp.compModel})</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><b>Price / Offer</b></td>
                    <td>
                      <b>{ourCashPrice ? bdt(ourCashPrice) : 'Special Offer'}</b>
                      {ourAskPrice > ourCashPrice ? ` (Ask: ${bdt(ourAskPrice)})` : ''}
                    </td>
                    <td>
                      {bdt(activeComp.compPrice)}
                      {priceDiffVsCash > 0 ? ` (OPUS saves ${bdt(priceDiffVsCash)})` : ''}
                    </td>
                  </tr>
                  <tr>
                    <td><b>Engine &amp; Power</b></td>
                    <td>{matchedVehicle?.engine || 'Commercial Duty'} {matchedVehicle?.power ? `(${matchedVehicle.power})` : ''}</td>
                    <td>{activeComp.compEngine || '—'}</td>
                  </tr>
                  <tr>
                    <td><b>Payload / Capacity</b></td>
                    <td>{matchedVehicle?.dim || matchedVehicle?.seat || matchedVehicle?.specs || '—'}</td>
                    <td>{activeComp.compPayload || '—'}</td>
                  </tr>
                  <tr>
                    <td><b>Warranty &amp; Service</b></td>
                    <td>{matchedVehicle?.warranty || 'Up to 3 Yr / 1.5L KM'} {matchedVehicle?.service ? `· ${matchedVehicle.service}` : ''}</td>
                    <td>{activeComp.compWarranty || '—'}</td>
                  </tr>
                  <tr>
                    <td><b>Installment Terms</b></td>
                    <td>0% Hybrid (12–24m) &amp; 20% DP (36–48m HP)</td>
                    <td>{activeComp.compEmi || '—'}</td>
                  </tr>
                </tbody>
              </table>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '10px' }}>
                <div style={{ border: '1px solid #86efac', background: '#f0fdf4', padding: '8px 10px', borderRadius: '6px' }}>
                  <b style={{ color: '#065f46' }}>Why OPUS Wins:</b>
                  <ul style={{ paddingLeft: '16px', margin: '4px 0 0 0' }}>
                    {activeComp.ourAdvantage.map((adv, idx) => (
                      <li key={idx}>{adv}</li>
                    ))}
                  </ul>
                </div>
                <div style={{ border: '1px solid #fecdd3', background: '#fff1f2', padding: '8px 10px', borderRadius: '6px' }}>
                  <b style={{ color: '#9f1239' }}>Competitor Gaps ({activeComp.compBrand}):</b>
                  <ul style={{ paddingLeft: '16px', margin: '4px 0 0 0' }}>
                    {activeComp.compWeaknesses.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="hl-yellow" style={{ padding: '6px 10px', borderRadius: '4px', marginBottom: '10px' }}>
                Executive Takeaway: {activeComp.bossSummaryPoint}
              </div>
            </>
          )}

          {competitors.length > 1 && (
            <>
              <div className="report-paper-ttl">2. All Tracked Competitor Battlecards ({competitors.length})</div>
              <table className="opus-tbl">
                <thead>
                  <tr>
                    <th>SL</th>
                    <th>Our Model</th>
                    <th>Competitor</th>
                    <th>Comp. Price</th>
                    <th>Management Highlight</th>
                  </tr>
                </thead>
                <tbody>
                  {competitors.map((c, idx) => (
                    <tr key={c.id}>
                      <td>{idx + 1}</td>
                      <td><b>{c.ourVehName}</b></td>
                      <td>{c.compBrand} {c.compModel}</td>
                      <td>{bdt(c.compPrice)}</td>
                      <td>{c.bossSummaryPoint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          <div className="opus-footer">
            {brands.combined} · Workshop: {profile.workshop} · BIN: {profile.bin} · TIN: {profile.tin}
          </div>
        </div>
      </div>
    </div>
  );
};
