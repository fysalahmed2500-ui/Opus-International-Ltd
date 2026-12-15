import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  LayoutDashboard,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Store,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { uploadMediaFile } from '../lib/firebaseSync';
import { generateOnlineShowroomHtml } from '../lib/htmlExporter';
import { tr } from '../lib/i18n';
import { bdt, safeSaveFile } from '../lib/utils';
import { Lang, UserProfile, Vehicle } from '../types';
import { QrCodeCanvas } from './QrCodeCanvas';

interface ShowroomAdminHubProps {
  uid: string | null;
  lang: Lang;
  profile: UserProfile;
  vehicles: Vehicle[];
  connectedEmail: string | null;
  onConnectGmail: () => Promise<void>;
  onSaveProfile: (profile: UserProfile) => Promise<void>;
  onSaveVehicle: (vehicle: Vehicle, isNew: boolean) => Promise<void>;
  onDeleteVehicle: (id: string) => Promise<void>;
  onOpenCustomerPreview: () => void;
  onSyncLiveShowroomNow: () => Promise<void>;
  onOpenFullCrm?: () => void;
  onToast: (msg: string) => void;
}

export const ShowroomAdminHub: React.FC<ShowroomAdminHubProps> = ({
  uid,
  lang,
  profile,
  vehicles,
  connectedEmail,
  onConnectGmail,
  onSaveProfile,
  onSaveVehicle,
  onDeleteVehicle,
  onOpenCustomerPreview,
  onSyncLiveShowroomNow,
  onOpenFullCrm,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [headline, setHeadline] = useState(profile.showroomHeadline || '');
  const [subtitle, setSubtitle] = useState(profile.showroomSubtitle || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [address, setAddress] = useState(profile.address || '');
  const [workshop, setWorkshop] = useState(profile.workshop || '');
  const [savingBanner, setSavingBanner] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Quick edit / add modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVeh, setEditingVeh] = useState<Vehicle | null>(null);
  const [vId, setVId] = useState('');
  const [name, setName] = useState('FAW');
  const [model, setModel] = useState('');
  const [cat, setCat] = useState('ট্রাক');
  const [cashPrice, setCashPrice] = useState(0);
  const [askPrice, setAskPrice] = useState(0);
  const [instPrice, setInstPrice] = useState(0);
  const [engine, setEngine] = useState('');
  const [power, setPower] = useState('');
  const [dim, setDim] = useState('');
  const [warranty, setWarranty] = useState('');
  const [specs, setSpecs] = useState('');
  const [url, setUrl] = useState('');
  const [showInShowroom, setShowInShowroom] = useState(true);

  React.useEffect(() => {
    setHeadline(profile.showroomHeadline || '');
    setSubtitle(profile.showroomSubtitle || '');
    setPhone(profile.phone || '');
    setAddress(profile.address || '');
    setWorkshop(profile.workshop || '');
  }, [profile.showroomHeadline, profile.showroomSubtitle, profile.phone, profile.address, profile.workshop]);

  const originBase =
    typeof window !== 'undefined'
      ? window.location.origin.replace('://ais-dev-', '://ais-pre-')
      : '';

  const customerShowroomUrl = useMemo(() => {
    if (!originBase) return '/?mode=showroom#showroom';
    return uid
      ? `${originBase}/?mode=showroom&owner=${encodeURIComponent(uid)}#showroom`
      : `${originBase}/?mode=showroom#showroom`;
  }, [originBase, uid]);

  const adminControlUrl = originBase
    ? `${originBase}/?mode=showroom-admin#showroom-admin`
    : '/?mode=showroom-admin#showroom-admin';

  const visibleCount = useMemo(
    () => vehicles.filter((v) => v.showInShowroom !== false).length,
    [vehicles]
  );

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter(
      (v) => !q || `${v.name} ${v.model} ${v.cat} ${v.specs}`.toLowerCase().includes(q)
    );
  }, [vehicles, search]);

  const handleSaveShowroomBanner = async () => {
    setSavingBanner(true);
    try {
      await onSaveProfile({
        ...profile,
        showroomHeadline: headline.trim(),
        showroomSubtitle: subtitle.trim(),
        phone: phone.trim(),
        address: address.trim(),
        workshop: workshop.trim(),
      });
      await onSyncLiveShowroomNow();
      onToast(
        tr(
          lang,
          'শোরুমের শিরোনাম, অফার ও ঠিকানা লাইভ শোরুমে আপডেট হয়েছে!',
          'Showroom headline, offer & locations synced live!'
        )
      );
    } finally {
      setSavingBanner(false);
    }
  };

  const handleSyncNow = async () => {
    if (!uid) {
      await onConnectGmail();
      return;
    }
    setSyncingLive(true);
    try {
      await onSyncLiveShowroomNow();
      onToast(
        tr(
          lang,
          'সব গাড়ির আসল ছবি, দাম ও শোরুম তথ্য কাস্টমার লিংকে লাইভ সিঙ্ক হয়েছে!',
          'All genuine photos, prices & vehicles synced live to customer link!'
        )
      );
    } finally {
      setSyncingLive(false);
    }
  };

  const handleQuickPhotoUpload = async (
    v: Vehicle,
    file: File | undefined,
    target: 'cover' | 'gallery'
  ) => {
    if (!file) return;
    setUploadingId(v.id);
    try {
      const res = await uploadMediaFile(uid, 'vehicles', v.id, file, file.name, 'image');
      const next: Vehicle =
        target === 'cover'
          ? { ...v, img: res.url }
          : { ...v, galleryImgs: [...(Array.isArray(v.galleryImgs) ? v.galleryImgs : []), res.url].slice(0, 3) };
      await onSaveVehicle(next, false);
      onToast(
        tr(
          lang,
          `${v.name} ${v.model}-এর আসল ছবি সেভ ও শোরুমে আপডেট হয়েছে!`,
          `Updated real photo for ${v.name} ${v.model}!`
        )
      );
    } finally {
      setUploadingId(null);
    }
  };

  const handleRemoveGalleryPhoto = async (v: Vehicle, idx: number) => {
    const nextGallery = (v.galleryImgs || []).filter((_, i) => i !== idx);
    await onSaveVehicle({ ...v, galleryImgs: nextGallery }, false);
    onToast(tr(lang, 'গ্যালারি ছবি সরানো হয়েছে।', 'Gallery photo removed.'));
  };

  const handleRemoveCoverPhoto = async (v: Vehicle) => {
    await onSaveVehicle({ ...v, img: '' }, false);
    onToast(tr(lang, 'মূল ছবি সরানো হয়েছে।', 'Cover photo cleared.'));
  };

  const handleToggleVisible = async (v: Vehicle) => {
    const nextVis = v.showInShowroom === false;
    await onSaveVehicle({ ...v, showInShowroom: nextVis }, false);
    onToast(
      nextVis
        ? `${v.name} ${v.model} এখন কাস্টমার শোরুমে দেখাবে।`
        : `${v.name} ${v.model} কাস্টমার শোরুম থেকে লুকানো হয়েছে।`
    );
  };

  const openVehicleModal = (v?: Vehicle) => {
    setEditingVeh(v || null);
    setVId(v?.id || `v_${Date.now()}`);
    setName(v?.name || 'FAW');
    setModel(v?.model || '');
    setCat(v?.cat || 'ট্রাক');
    setCashPrice(v?.cashPrice || 0);
    setAskPrice(v?.askPrice || 0);
    setInstPrice(v?.instPrice || 0);
    setEngine(v?.engine || '');
    setPower(v?.power || '');
    setDim(v?.dim || '');
    setWarranty(v?.warranty || '');
    setSpecs(v?.specs || '');
    setUrl(v?.url || '');
    setShowInShowroom(v?.showInShowroom !== false);
    setModalOpen(true);
  };

  const handleSaveVehicleModal = async () => {
    if (!name.trim() || !model.trim() || cashPrice <= 0) {
      onToast(tr(lang, 'ব্র্যান্ড, মডেল ও ক্যাশ দাম লিখুন।', 'Enter brand, model & cash price.'));
      return;
    }
    const updated: Vehicle = {
      ...(editingVeh || {
        id: vId,
        name: name.trim(),
        model: model.trim(),
        cat,
        cashPrice,
        askPrice: askPrice || cashPrice,
        instPrice: instPrice || cashPrice,
        disc: 100000,
        comm: 50000,
        img: '',
        brochImg: '',
        url: '',
        specs: '',
      }),
      id: vId,
      name: name.trim(),
      model: model.trim(),
      cat,
      cashPrice,
      askPrice: askPrice || cashPrice,
      instPrice: instPrice || cashPrice,
      engine: engine.trim(),
      power: power.trim(),
      dim: dim.trim(),
      warranty: warranty.trim(),
      specs: specs.trim(),
      url: url.trim(),
      showInShowroom,
    };
    await onSaveVehicle(updated, !editingVeh);
    setModalOpen(false);
    onToast(tr(lang, 'গাড়ির তথ্য সেভ ও শোরুমে আপডেট হয়েছে!', 'Vehicle details saved & live!'));
  };

  const handleDownloadHtml = () => {
    const html = generateOnlineShowroomHtml(profile, vehicles);
    safeSaveFile('opus-faw-changan-showroom.html', html, 'text/html');
    onToast(
      tr(
        lang,
        'সব আসল ছবি ও নতুন দাম সহ অফলাইন .HTML শোরুম ফাইল ডাউনলোড হয়েছে!',
        'Standalone .HTML showroom with real photos & current prices downloaded!'
      )
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Hero Banner Explaining Clear Admin Control */}
      <div className="bg-[#0b1f3b] text-white rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              AI Online Showroom · Dedicated Admin Controller
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
              <Store className="w-5 h-5 text-emerald-300 shrink-0" />
              {tr(
                lang,
                'অনলাইন শোরুম কন্ট্রোল সেন্টার (আসল ছবি, দাম, লিংক ও .HTML নিয়ন্ত্রণ)',
                'Online Showroom Control Center (Photos, Prices, Links & HTML Export)'
              )}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {tr(
                lang,
                'এখান থেকেই আপনার কাস্টমারদের লাইভ শোরুম লিংক এবং ডাউনলোডযোগ্য .HTML ফাইল—দুইটাই একসাথে নিয়ন্ত্রণ হবে। কাস্টমার লিংকে কেউ আপনার SalesPro অ্যাপ বা প্রাইভেট ডেটা দেখতে পাবে না।',
                'Control both your live customer showroom link and downloadable .HTML showroom from this single workspace. Visitors using the customer link can never enter SalesPro.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {onOpenFullCrm && (
              <button
                type="button"
                onClick={onOpenFullCrm}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-semibold whitespace-nowrap"
              >
                <LayoutDashboard className="w-3.5 h-3.5" /> ফুল SalesPro ড্যাশবোর্ড
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCustomerPreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" /> কাস্টমার ভিউ প্রিভিউ
            </button>
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={syncingLive}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
              {uid ? 'লাইভ শোরুম সিঙ্ক করুন' : 'Gmail কানেক্ট করে লাইভ করুন'}
            </button>
          </div>
        </div>

        {/* Cloud Warning if not signed in */}
        {!uid && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
            <span className="flex items-center gap-2 font-semibold">
              <CloudOff className="w-4 h-4 shrink-0" />
              অন্য ডিভাইস বা কাস্টমারের ফোনে লাইভ আপডেট দেখাতে আগে Gmail ক্লাউড কানেক্ট করুন (তা না হলে শুধু .HTML ফাইল কাজ করবে)।
            </span>
            <button
              type="button"
              onClick={onConnectGmail}
              className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-bold hover:bg-amber-300"
            >
              Gmail ক্লাউড কানেক্ট করুন
            </button>
          </div>
        )}

        {/* Two Completely Separate Links Side by Side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          {/* Card 1: Strict Customer-Only Share Link + QR + HTML */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="font-extrabold text-emerald-300 flex items-center gap-1.5">
                <Lock className="w-4 h-4" /> ১. কাস্টমারদের শেয়ার করার লিংক ও QR (শুধু দেখবে)
              </div>
              <span className="text-[11px] text-slate-300">{visibleCount}টি গাড়ি দৃশ্যমান</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              এই লিংক বা QR কোড কাস্টমার স্ক্যান করলে <b>শুধুমাত্র শোরুম পেজ</b> ওপেন হবে — PIN স্ক্রিন বা আপনার কোনো অফিসিয়াল CRM ডেটা কখনোই খুলবে না।
            </p>
            <div className="flex gap-2">
              <input
                readOnly
                value={customerShowroomUrl}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 font-mono text-[11px] text-emerald-200"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(customerShowroomUrl);
                  onToast('কাস্টমার-অনলি শোরুম লিংক কপি হয়েছে!');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold shrink-0"
              >
                <Copy className="w-3.5 h-3.5" /> কপি
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-900 font-bold hover:bg-slate-100"
              >
                <QrCode className="w-3.5 h-3.5" /> QR কোড দেখুন
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `আমাদের OPUS International ও FAW Changan-এর অফিশিয়াল অনলাইন শোরুম ভিজিট করুন — গাড়ির আসল ছবি, দাম ও ০% হাইব্রিড কিস্তি দেখুন:\n${customerShowroomUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 font-bold"
              >
                <Send className="w-3.5 h-3.5" /> WhatsApp শেয়ার
              </a>
              <button
                type="button"
                onClick={handleDownloadHtml}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/20 font-bold"
              >
                <Download className="w-3.5 h-3.5" /> অফলাইন .HTML ডাউনলোড
              </button>
            </div>
          </div>

          {/* Card 2: Dedicated Admin Controller Link */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="font-extrabold text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> ২. আপনার নিজস্ব শোরুম কন্ট্রোল (Admin Link)
              </div>
              <span className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1">
                {connectedEmail ? (
                  <>
                    <Cloud className="w-3.5 h-3.5" /> {connectedEmail}
                  </>
                ) : (
                  'Local Mode'
                )}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              এই আলাদা লিংকটি আপনার নিজের জন্য বুকমার্ক করে রাখুন। এখান থেকে শুধুই শোরুমের ছবি, গ্যালারি, দাম, শিরোনাম ও তথ্য পরিবর্তন করতে পারবেন।
            </p>
            <div className="flex gap-2">
              <input
                readOnly
                value={adminControlUrl}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-white/15 font-mono text-[11px] text-amber-200"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(adminControlUrl);
                  onToast('অ্যাডমিন শোরুম কন্ট্রোল লিংক কপি হয়েছে!');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shrink-0"
              >
                <Copy className="w-3.5 h-3.5" /> কপি
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={customerShowroomUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" /> নতুন ট্যাবে কাস্টমার লিংক খুলুন
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Showroom Headline, Offer Subtitle & Contact Info Editor */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-emerald-700" />
              শোরুম ব্যানার, অফার টেক্সট ও যোগাযোগ তথ্য পরিবর্তন করুন
            </h3>
            <p className="text-[11px] text-slate-500">
              কাস্টমার লিংকের উপরের শিরোনাম, অফার লাইন ও কল/হোয়াটসঅ্যাপ নাম্বার এখান থেকে আপডেট করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={handleSaveShowroomBanner}
            disabled={savingBanner}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
          >
            <Save className="w-3.5 h-3.5" /> {savingBanner ? 'সেভ হচ্ছে...' : 'টেক্সট সেভ ও সিঙ্ক'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              শোরুম হিরো শিরোনাম (Headline)
            </label>
            <input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="যেমন: আপনার ব্যবসার জন্য সঠিক FAW ও Changan কমার্শিয়াল গাড়ি বেছে নিন"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              কাস্টমার কল ও WhatsApp নাম্বার
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              অফার সাবটাইটেল (ক্যাশ ছাড়, কিস্তি ও সার্ভিস বার্তা)
            </label>
            <textarea
              rows={2}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="যেমন: ক্যাশ ক্রয়ে ফ্ল্যাট ৳১,০০,০০০ ছাড়, ০% সুদে ১২–২৪ মাসের হাইব্রিড কিস্তি..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              প্রধান শোরুম ঠিকানা
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              ওয়ার্কশপ ঠিকানা
            </label>
            <input
              value={workshop}
              onChange={(e) => setWorkshop(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Direct Vehicle Photo, Gallery, Price & Visibility Control */}
      <div className="space-y-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold">
              গাড়িগুলোর আসল ছবি, গ্যালারি ও শোরুম প্রদর্শন নিয়ন্ত্রণ ({vehicles.length}টি মডেল)
            </h3>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="মডেল বা ব্র্যান্ড খুঁজুন..."
              className="w-48 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <button
            type="button"
            onClick={() => openVehicleModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" /> নতুন গাড়ি যোগ করুন
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredVehicles.map((v) => {
            const visible = v.showInShowroom !== false;
            const gallery = Array.isArray(v.galleryImgs) ? v.galleryImgs : [];
            const busy = uploadingId === v.id;
            return (
              <div
                key={v.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="h-44 bg-slate-900 relative flex items-center justify-center overflow-hidden">
                    {v.img ? (
                      <img
                        src={v.img}
                        alt={`${v.name} ${v.model}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-center text-white px-4 space-y-1">
                        <Truck className="w-8 h-8 text-amber-300 mx-auto" />
                        <div className="font-extrabold text-sm">
                          {v.name} {v.model}
                        </div>
                        <div className="text-[11px] text-amber-200">এখনো আসল ছবি আপলোড হয়নি</div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleVisible(v)}
                      className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold shadow ${
                        visible
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-rose-600 text-white hover:bg-rose-700'
                      }`}
                    >
                      {visible ? (
                        <>
                          <Eye className="w-3.5 h-3.5" /> শোরুমে চালু
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> লুকানো
                        </>
                      )}
                    </button>
                    {v.img && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCoverPhoto(v)}
                        className="absolute bottom-2 right-2 p-1 rounded bg-black/70 hover:bg-rose-600 text-white"
                        title="মূল ছবি সরান"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-slate-500 font-semibold">
                          {v.name} · {v.cat}
                        </div>
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                          {v.model}
                        </h4>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <div className="text-[10px] text-slate-500">ক্যাশ মূল্য</div>
                        <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                          {bdt(v.cashPrice)}
                        </div>
                      </div>
                    </div>

                    {/* Direct 1-Click Real Photo + Gallery Upload Buttons */}
                    <div className="flex flex-wrap gap-2">
                      <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-white font-bold cursor-pointer text-[11px] text-center">
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                        {busy ? 'আপলোড হচ্ছে...' : v.img ? 'মূল ছবি পরিবর্তন' : 'মূল ছবি আপলোড'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            void handleQuickPhotoUpload(v, e.target.files?.[0], 'cover');
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {gallery.length < 3 && (
                        <label className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer text-[11px]">
                          <ImagePlus className="w-3.5 h-3.5 text-emerald-700" />
                          + গ্যালারি ({gallery.length}/3)
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              void handleQuickPhotoUpload(v, e.target.files?.[0], 'gallery');
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {/* Gallery Thumbnails */}
                    {gallery.length > 0 && (
                      <div className="flex gap-2 overflow-x-auto pt-1">
                        {gallery.map((g, gi) => (
                          <div key={gi} className="relative shrink-0">
                            <img
                              src={g}
                              alt={`Gallery ${gi + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-16 h-12 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveGalleryPhoto(v, gi)}
                              className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white rounded-full p-0.5"
                              title="মুছুন"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                      {v.specs}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => openVehicleModal(v)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-bold"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> দাম ও তথ্য এডিট
                  </button>

                  {confirmDeleteId === v.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteVehicle(v.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-2 rounded-lg bg-rose-600 text-white font-bold text-[11px]"
                      >
                        নিশ্চিত মুছুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-2 rounded-lg border text-[11px]"
                      >
                        না
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(v.id)}
                      className="p-2 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      title="গাড়ি মুছুন"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Vehicle Quick Info & Price Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm">
                {editingVeh ? `তথ্য ও দাম পরিবর্তন — ${editingVeh.name} ${editingVeh.model}` : 'নতুন গাড়ি যোগ করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">ব্র্যান্ড *</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">মডেল *</label>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">ক্যাটাগরি</label>
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="পিকআপ">পিকআপ</option>
                  <option value="ট্রাক">ট্রাক</option>
                  <option value="প্যাসেঞ্জার ভেহিকল">প্যাসেঞ্জার ভেহিকল</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">ক্যাশ মূল্য (৳) *</label>
                <input
                  type="number"
                  value={cashPrice}
                  onChange={(e) => setCashPrice(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">কিস্তি মূল্য (৳)</label>
                <input
                  type="number"
                  value={instPrice}
                  onChange={(e) => setInstPrice(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">চাওয়া দাম (৳)</label>
                <input
                  type="number"
                  value={askPrice}
                  onChange={(e) => setAskPrice(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Engine</label>
                <input
                  value={engine}
                  onChange={(e) => setEngine(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Power</label>
                <input
                  value={power}
                  onChange={(e) => setPower(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Dimensions / Capacity</label>
                <input
                  value={dim}
                  onChange={(e) => setDim(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Warranty</label>
                <input
                  value={warranty}
                  onChange={(e) => setWarranty(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  স্পেসিফিকেশন (কাস্টমার শোরুমে দেখাবে)
                </label>
                <textarea
                  rows={2}
                  value={specs}
                  onChange={(e) => setSpecs(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                <span className="font-semibold">কাস্টমার অনলাইন শোরুমে এই গাড়ি দেখান</span>
                <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showInShowroom}
                    onChange={(e) => setShowInShowroom(e.target.checked)}
                  />
                  {showInShowroom ? 'চালু' : 'লুকানো'}
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleSaveVehicleModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> সেভ ও শোরুমে আপডেট করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Share Modal */}
      {qrOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm">কাস্টমার AI শোরুম QR কোড ও শেয়ার লিংক</h3>
              <button type="button" onClick={() => setQrOpen(false)} className="px-2 py-1 rounded border">
                ✕
              </button>
            </div>
            <div className="flex justify-center bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <QrCodeCanvas value={customerShowroomUrl} size={172} alt="OPUS Customer Showroom QR" />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              এই QR কোড স্ক্যান করলে কাস্টমারের ফোনে <b>শুধুমাত্র কাস্টমার শোরুম</b> খুলবে—কখনোই আপনার SalesPro পিন বা অ্যাডমিন অ্যাপ খুলবে না।
            </p>
            <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[11px] break-all">
              {customerShowroomUrl}
            </div>
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(customerShowroomUrl);
                  onToast('কাস্টমার শোরুম লিংক কপি হয়েছে!');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border font-semibold"
              >
                <Copy className="w-3.5 h-3.5" /> লিংক কপি
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `আমাদের OPUS & FAW Changan অফিশিয়াল অনলাইন শোরুম দেখুন:\n${customerShowroomUrl}`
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
    </div>
  );
};
