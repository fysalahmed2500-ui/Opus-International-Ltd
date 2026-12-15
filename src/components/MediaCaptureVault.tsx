import React, { useEffect, useRef, useState } from 'react';
import { Camera, FolderOpen, Mic, MicOff, Music, Trash2, Video } from 'lucide-react';
import { uploadMediaFile } from '../lib/firebaseSync';
import { idbGetMedia, stampWatermarkOnImageFile } from '../lib/utils';
import { MediaItem } from '../types';

interface MediaPreviewProps {
  item: MediaItem;
  onRemove?: () => void;
  compact?: boolean;
}

export const MediaPreviewCard: React.FC<MediaPreviewProps> = ({ item, onRemove, compact }) => {
  const [resolvedUrl, setResolvedUrl] = useState(item.url);

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    if (!item.url && item.localId) {
      idbGetMedia(item.localId).then((blob) => {
        if (blob && active) {
          objectUrl = URL.createObjectURL(blob);
          setResolvedUrl(objectUrl);
        }
      });
    } else {
      setResolvedUrl(item.url);
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.url, item.localId]);

  return (
    <div className="relative rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
          {item.type === 'image' ? '📷' : item.type === 'video' ? '📹' : '🎙️'} {item.name}
        </span>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="text-rose-600 hover:text-rose-700 p-0.5 rounded"
            title="মুছে ফেলুন"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {item.type === 'image' && resolvedUrl && (
        <img
          src={resolvedUrl}
          alt={item.name}
          referrerPolicy="no-referrer"
          className={`w-full ${compact ? 'max-h-36' : 'max-h-52'} object-contain rounded-md bg-slate-50 dark:bg-slate-950`}
        />
      )}
      {item.type === 'video' && resolvedUrl && (
        <video
          controls
          playsInline
          src={resolvedUrl}
          className={`w-full ${compact ? 'max-h-40' : 'max-h-56'} rounded-md bg-black`}
        />
      )}
      {item.type === 'audio' && resolvedUrl && (
        <audio controls src={resolvedUrl} className="w-full h-9" />
      )}
      {!resolvedUrl && (
        <div className="text-[11px] text-slate-400 py-2 text-center">মিডিয়া লোড হচ্ছে...</div>
      )}
    </div>
  );
};

interface MediaCaptureVaultProps {
  uid: string | null;
  recordId: string;
  items: MediaItem[];
  onChange: (next: MediaItem[]) => void;
  defaultWatermark?: boolean;
  watermarkLines?: string[];
}

export const MediaCaptureVault: React.FC<MediaCaptureVaultProps> = ({
  uid,
  recordId,
  items,
  onChange,
  defaultWatermark = false,
  watermarkLines,
}) => {
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState('');
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [useWatermark, setUseWatermark] = useState(defaultWatermark);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadNote(`আপলোড হচ্ছে (${files.length}টি ফাইল)...`);
    const nextList = [...items];

    for (const rawFile of Array.from(files)) {
      if (nextList.length >= 12) break;
      const type: 'image' | 'video' | 'audio' = rawFile.type.startsWith('image/')
        ? 'image'
        : rawFile.type.startsWith('video/')
          ? 'video'
          : 'audio';
      try {
        const processedFile =
          type === 'image' && useWatermark
            ? await stampWatermarkOnImageFile(
                rawFile,
                watermarkLines?.length
                  ? watermarkLines
                  : [new Date().toLocaleString(), 'Opus Field Visit Proof']
              )
            : rawFile;
        const res = await uploadMediaFile(
          uid,
          'proofs',
          recordId,
          processedFile,
          processedFile.name,
          type
        );
        nextList.push({
          id: res.id,
          type: res.type,
          name: res.name,
          url: res.url,
          ...(res.storagePath ? { storagePath: res.storagePath } : {}),
          mimeType: res.mimeType,
          ...(res.localId ? { localId: res.localId } : {}),
        });
      } catch {
        setUploadNote('⚠️ একটি ফাইল আপলোড করতে সমস্যা হয়েছে।');
      }
    }

    onChange(nextList);
    setUploading(false);
    setUploadNote(`✅ মোট ${nextList.length}টি মিডিয়া ফাইল সংযুক্ত`);
  };

  const toggleVoiceRecord = async () => {
    if (recording) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size > 0) {
          setUploading(true);
          setUploadNote('ভয়েস রেকর্ড সেভ হচ্ছে...');
          const filename = `Voice_Record_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.${
            mimeType.includes('webm') ? 'webm' : 'm4a'
          }`;
          const res = await uploadMediaFile(uid, 'proofs', recordId, blob, filename, 'audio');
          const updated = [
            ...items,
            {
              id: res.id,
              type: res.type,
              name: res.name,
              url: res.url,
              ...(res.storagePath ? { storagePath: res.storagePath } : {}),
              mimeType: res.mimeType,
              ...(res.localId ? { localId: res.localId } : {}),
            },
          ];
          onChange(updated);
          setUploading(false);
          setUploadNote('✅ ভয়েস রেকর্ড যুক্ত হয়েছে! নিচে প্লে করে শুনুন।');
        }
      };

      recorder.start();
      recorderRef.current = recorder;
      setRecSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setUploadNote('⚠️ মাইক্রোফোন পারমিশন পাওয়া যায়নি। ব্রাউজার থেকে অনুমতি দিন বা অডিও ফাইল বাছুন।');
    }
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
          গ্যালারি থেকে ছবি, ভিডিও, অডিও ও লাইভ ভয়েস রেকর্ড (সর্বোচ্চ ১২টি ফাইল):
        </label>
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer">
          <input
            type="checkbox"
            checked={useWatermark}
            onChange={(e) => setUseWatermark(e.target.checked)}
          />
          ছবিতে সময় ও লোকেশন ওয়াটারমার্ক
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer whitespace-nowrap">
          <Camera className="w-3.5 h-3.5" /> ক্যামেরা ছবি
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
        </label>

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer whitespace-nowrap">
          <Video className="w-3.5 h-3.5" /> ক্যামেরা ভিডিও
          <input
            type="file"
            accept="video/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
        </label>

        <button
          type="button"
          onClick={toggleVoiceRecord}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
            recording
              ? 'bg-rose-700 text-white'
              : 'bg-blue-800 hover:bg-blue-900 text-white'
          }`}
        >
          {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          {recording ? `থামুন (${formatTimer(recSeconds)})` : 'ভয়েস রেকর্ড'}
        </button>

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer whitespace-nowrap">
          <Music className="w-3.5 h-3.5" /> অডিও ফাইল
          <input
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
        </label>

        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer whitespace-nowrap">
          <FolderOpen className="w-3.5 h-3.5" /> গ্যালারি (ছবি/ভিডিও/অডিও)
          <input
            type="file"
            accept="image/*,video/*,audio/*"
            multiple
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
        </label>
      </div>

      {(uploading || uploadNote) && (
        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          {uploadNote}
        </div>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {items.map((item) => (
            <MediaPreviewCard
              key={item.id}
              item={item}
              compact
              onRemove={() => onChange(items.filter((x) => x.id !== item.id))}
            />
          ))}
        </div>
      )}
    </div>
  );
};
