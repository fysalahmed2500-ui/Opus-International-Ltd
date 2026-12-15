import React, { useMemo, useState } from 'react';
import {
  Calculator,
  FileCheck,
  MapPin,
  Presentation,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { bdt } from '../lib/utils';
import { Lang, TabKey, Vehicle } from '../types';

interface QuickActionDockProps {
  lang: Lang;
  vehicles: Vehicle[];
  onSwitchTab: (tab: TabKey) => void;
  onOpenCompetitorPpt: () => void;
  onOpenNewProof: () => void;
  onOpenEodBossSummary: () => void;
}

export const QuickActionDock: React.FC<QuickActionDockProps> = ({
  lang,
  vehicles,
  onSwitchTab,
  onOpenCompetitorPpt,
  onOpenNewProof,
  onOpenEodBossSummary,
}) => {
  const [open, setOpen] = useState(false);
  const [vehId, setVehId] = useState(vehicles[0]?.id || '');
  const [dpPct, setDpPct] = useState(40);
  const [months, setMonths] = useState(24);
  const [rate, setRate] = useState(0);

  const activeVeh = useMemo(
    () => vehicles.find((v) => v.id === vehId) || vehicles[0],
    [vehicles, vehId]
  );

  const spotCalc = useMemo(() => {
    const price = activeVeh?.instPrice || activeVeh?.askPrice || 1550000;
    const dp = Math.round((price * dpPct) / 100);
    const loan = Math.max(0, price - dp);
    const interest = Math.round(loan * (rate / 100) * (months / 12));
    const emi = Math.round((loan + interest) / Math.max(1, months));
    return { price, dp, emi };
  }, [activeVeh, dpPct, months, rate]);

  return (
    <div className="no-print fixed bottom-5 left-4 z-40">
      {open && (
        <div className="mb-2.5 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3.5 space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
            <div className="font-extrabold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <Zap className="w-4 h-4" /> 5-Second Quick Action &amp; EMI
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 4 Instant Action Shortcuts */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenCompetitorPpt();
              }}
              className="p-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 justify-center"
            >
              <Presentation className="w-3.5 h-3.5" /> Competitor PPT
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenEodBossSummary();
              }}
              className="p-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 justify-center"
            >
              <FileCheck className="w-3.5 h-3.5" /> EOD Boss Report
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenNewProof();
              }}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold inline-flex items-center gap-1.5 justify-center"
            >
              <MapPin className="w-3.5 h-3.5 text-rose-600" /> Quick Proof
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSwitchTab('intelligence');
              }}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold inline-flex items-center gap-1.5 justify-center"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-600" /> AI Reply &amp; ROI
            </button>
          </div>

          {/* Spot EMI Calculator */}
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="font-bold text-[11px] flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <Calculator className="w-3.5 h-3.5 text-emerald-600" /> Spot EMI Estimator
            </div>
            <select
              value={vehId}
              onChange={(e) => setVehId(e.target.value)}
              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.model}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-1.5">
              <div>
                <label className="text-[10px] text-slate-500">DP %</label>
                <input
                  type="number"
                  value={dpPct}
                  onChange={(e) => setDpPct(Math.max(0, Math.min(90, Number(e.target.value) || 0)))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Months</label>
                <input
                  type="number"
                  value={months}
                  onChange={(e) => setMonths(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Rate %</label>
                <input
                  type="number"
                  value={rate}
                  onChange={(e) => setRate(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
            </div>
            <div className="flex justify-between items-center pt-1 font-mono-num">
              <span className="text-[11px] text-slate-500">DP: {bdt(spotCalc.dp)}</span>
              <span className="text-sm font-black text-emerald-700 dark:text-emerald-400">
                EMI: {bdt(spotCalc.emi)}/mo
              </span>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-[#0b1f3b] hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xl border border-white/15 transition"
      >
        <Zap className="w-4 h-4 text-amber-300" />
        <span>{lang === 'bn' ? 'কুইক টুলস' : 'Quick Dock'}</span>
      </button>
    </div>
  );
};
