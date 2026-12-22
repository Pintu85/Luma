import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Clapperboard,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  Film,
  Hash,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Volume2,
  Wand2,
  Zap,
  FolderOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { ScheduleModal } from '@/components/ui/ScheduleModal';
import { Select } from '@/components/ui/Select';
import { StockPhotoPicker } from '@/components/ui/StockPhotoPicker';
import { StatusBadge } from '@/components/ui/Badge';
import { ReelPlayer } from '@/components/creative/ReelPlayer';
import { QuickReelBrief } from '@/components/creative/QuickReelBrief';
import { QuickReelResult } from '@/components/creative/QuickReelResult';
import { QUICK_REEL_CHIPS, QUICK_REEL_DURATION, composeReelTopic, type QuickReelChipId } from '@/lib/quickReel';
import { loadProductPhotoDataUrl } from '@/lib/productPhoto';
import { FormatGrid, OfferingPicker, PhotoFeedback, type PhotoResult } from '@/components/creative/BriefPicker';
import { REEL_REFINE_OPTIONS, RefinePanel, approvedCaptionCount } from '@/components/creative/RefinePanel';
import { useOfferings, usePlaybooks } from '@/hooks/useBriefOptions';
import { findReelTemplate, offeringKey } from '@/lib/playbooks';
import {
  REEL_CATEGORIES,
  REEL_COVER_GRADIENTS,
  REEL_DURATIONS,
  REEL_STYLES,
  SAMPLE_IMAGES,
  sampleTopicForBusiness,
} from '@/lib/constants';
import { cn, copyToClipboard, errorMessage, formatDateTime, readImageAsDataUrl, truncate, uid } from '@/lib/utils';
import { ai } from '@/services/aiService';
import { publishReelToInstagram } from '@/services/metaApi';
import { publishToFacebook } from '@/services/facebookApi';
import { DestinationPicker, type PublishDestinationSelection } from '@/components/social/DestinationPicker';
import { exportReelMp4, type ReelExportSceneInput } from '@/services/reelExportApi';
import { MAX_VIDEO_UPLOAD_BYTES, uploadVideo } from '@/services/mediaApi';
import { readApiSession } from '@/services/authService';
import { MediaPicker } from '@/components/media/MediaPicker';
import { assetRef, fetchMediaBlob } from '@/services/mediaLibraryApi';
import type { MediaAsset } from '@/services/mediaLibraryApi';
import { renderReelScene, renderReelSceneOverlay } from '@/lib/renderReelScene';
import { ReelAudioPanel } from '@/components/reel/ReelAudioPanel';
import { ReelSubtitlePanel, type TranscriptionSource } from '@/components/reel/ReelSubtitlePanel';
import { ReelAudioTimeline } from '@/components/reel/ReelAudioTimeline';
import { buildExportAudio, defaultReelAudio, getReelAudioStatus, scriptFromScenes, type ReelAudioSettings, type ReelAudioStatus } from '@/services/reelAudioApi';
import { useAppStore } from '@/store/useAppStore';
import type { ContentStatus, OfferingRef, Reel, ReelDuration, ReelMedia, ReelScene, ReelStyle } from '@/types';

const STEPS = [
  { n: 1, label: 'Reel details', icon: FileText },
  { n: 2, label: 'AI script', icon: Sparkles },
  { n: 3, label: 'Media & timeline', icon: Clapperboard },
  { n: 4, label: 'Preview & save', icon: Eye },
];

const STYLE_HINTS: Record<ReelStyle, string> = {
  Promotional: 'Punchy, upbeat and action-focused',
  Educational: 'Clear steps, tips and how-to value',
  Cinematic: 'Slow, moody and story-led',
  Trending: 'Fast, playful and made to loop',
};

const MAX_MEDIA = 8;
const MAX_QUICK_PHOTOS = 6;
const MODE_KEY = 'luma.reelcreator.mode';

function readMode(): 'quick' | 'advanced' {
  try {
    return window.localStorage.getItem(MODE_KEY) === 'advanced' ? 'advanced' : 'quick';
  } catch {
    return 'quick';
  }
}

interface QuickOverride {
  topic: string;
  category: string;
  style: ReelStyle;
  duration: ReelDuration;
  photoDataUrl?: string | null;
}

function sampleReelTopic(category: string): string {
  if (/flor/i.test(category)) return 'A behind-the-scenes look at how we prepare a customer bouquet from stem to ribbon';
  if (/cafe|coffee|food|beverage/i.test(category)) return 'A calm, simple pour-over method anyone can follow at home';
  if (/fitness|gym|wellness/i.test(category)) return 'A simple three-cue guide to your first kettlebell swing';
  return 'A quick behind-the-scenes look at how we make what we make';
}

export function ReelCreator() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const draftId = searchParams.get('id');
  const initialTopic = searchParams.get('topic') ?? '';
  const initialCategory = searchParams.get('category') ?? '';
  const initialStyleParam = searchParams.get('style') as ReelStyle | null;
  const initialDurationParam = Number(searchParams.get('duration'));

  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const reels = useAppStore((state) => state.reels);
  const posts = useAppStore((state) => state.posts);
  const settings = useAppStore((state) => state.settings);
  const saveReel = useAppStore((state) => state.saveReel);
  const spendCredit = useAppStore((state) => state.spendCredit);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const aiStatus = useAppStore((state) => state.aiStatus);
  const setActiveBusiness = useAppStore((state) => state.setActiveBusiness);
  const toast = useAppStore((state) => state.toast);

  const initialReel = draftId ? reels.find((reel) => reel.id === draftId) ?? null : null;
  const fallbackBusiness = businesses.find((item) => item.id === activeBusinessId) ?? businesses[0];

  const [businessId, setBusinessId] = useState(initialReel?.businessId ?? activeBusinessId);
  const [category, setCategory] = useState(
    initialReel?.category ?? (REEL_CATEGORIES.includes(initialCategory) ? initialCategory : REEL_CATEGORIES[0]),
  );
  const [topic, setTopic] = useState(initialReel?.topic ?? initialTopic);
  const [style, setStyle] = useState<ReelStyle>(
    initialReel?.style ?? (initialStyleParam && REEL_STYLES.includes(initialStyleParam) ? initialStyleParam : 'Promotional'),
  );
  const [duration, setDuration] = useState<ReelDuration>(
    initialReel?.duration ?? (REEL_DURATIONS.includes(initialDurationParam as ReelDuration) ? (initialDurationParam as ReelDuration) : 30),
  );

  const [title, setTitle] = useState(initialReel?.title ?? '');
  const [hook, setHook] = useState(initialReel?.hook ?? '');
  const [hookOptions, setHookOptions] = useState<string[]>(initialReel ? [initialReel.hook] : []);
  const [scenes, setScenes] = useState<ReelScene[]>(initialReel ? initialReel.scenes.map((scene) => ({ ...scene })) : []);
  const [caption, setCaption] = useState(initialReel?.caption ?? '');
  const [hashtagPool, setHashtagPool] = useState<string[]>(initialReel?.hashtags ?? []);
  const [hashtags, setHashtags] = useState<string[]>(initialReel?.hashtags ?? []);
  const [music, setMusic] = useState(initialReel?.music ?? '');
  const [cta, setCta] = useState(initialReel?.cta ?? '');
  const [media, setMedia] = useState<ReelMedia[]>(initialReel ? initialReel.media.map((item) => ({ ...item })) : []);
  const [coverGradient, setCoverGradient] = useState(initialReel?.coverGradient ?? REEL_COVER_GRADIENTS[0].value);
  const [playbookChoice, setPlaybookChoice] = useState(initialReel?.playbookId ?? '');
  const [reelTemplateId, setReelTemplateId] = useState(initialReel?.reelTemplateId ?? '');
  const [offeringSel, setOfferingSel] = useState<string | null>(
    initialReel?.offering ? offeringKey(initialReel.offering.source, initialReel.offering.id) : null,
  );
  const [tip, setTip] = useState('');
  const [usePhoto, setUsePhoto] = useState(true);
  const [photoResult, setPhotoResult] = useState<PhotoResult | null>(null);

  const [hasScript, setHasScript] = useState(Boolean(initialReel));
  const [step, setStep] = useState(initialReel ? 4 : 1);
  const [maxStep, setMaxStep] = useState(initialReel ? 4 : 1);
  const [mode, setMode] = useState<'quick' | 'advanced'>(() => (initialReel ? 'advanced' : readMode()));
  const [quickMore, setQuickMore] = useState(false);
  const [quickChip, setQuickChip] = useState<QuickReelChipId>('show');
  const [quickText, setQuickText] = useState('');
  const [quickOffer, setQuickOffer] = useState('');
  const [quickError, setQuickError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [topicError, setTopicError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(initialReel?.id ?? null);
  const [savedStatus, setSavedStatus] = useState<ContentStatus | null>(initialReel?.status ?? null);
  const [scheduledAt, setScheduledAt] = useState<string | null>(initialReel?.scheduledAt ?? null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [destinations, setDestinations] = useState<PublishDestinationSelection>({ instagram: true, facebookPageIds: [] });
  const [resetOpen, setResetOpen] = useState(false);
  const [stockOpen, setStockOpen] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [saveReelToLibrary, setSaveReelToLibrary] = useState(true);
  const [reelAudio, setReelAudioState] = useState<ReelAudioSettings>(defaultReelAudio);
  const [audioStatus, setAudioStatus] = useState<ReelAudioStatus | null>(null);
  const [audioStatusError, setAudioStatusError] = useState('');
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [exportCredits, setExportCredits] = useState<string[]>([]);

  const business = businesses.find((item) => item.id === businessId) ?? businesses[0];
  const { playbooks, suggestedId, loading: playbooksLoading } = usePlaybooks(business?.id);
  const { offerings, loading: offeringsLoading } = useOfferings(business?.id);
  // (Hooks: kept above the early return below.)
  // A different sound means a different MP4: drop the earlier export so publishing renders it again.
  const setReelAudio = useCallback((next: ReelAudioSettings) => {
    setReelAudioState(next);
    setExportUrl(null);
  }, []);
  const audioAvailable = authMode === 'api' && dataMode === 'real';
  useEffect(() => {
    if (step !== 3 || !audioAvailable || audioStatus) return;
    getReelAudioStatus()
      .then((s) => { setAudioStatus(s); setAudioStatusError(''); })
      .catch((error) => setAudioStatusError(errorMessage(error) || 'Sound options could not be loaded.'));
  }, [step, audioAvailable, audioStatus]);

  if (!business) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Create one in My Business.</div>;
  }

  const credits = settings.ai.credits;
  const aiNotConfigured = authMode === 'api' && dataMode === 'real' && aiStatus !== null && !aiStatus.configured;
  const currentVoiceover = scenes.map((scene) => scene.voiceover.trim()).filter(Boolean).join(' ');
  const totalDuration = scenes.reduce((sum, scene) => sum + scene.duration, 0);
  const savedReel = editingId ? reels.find((reel) => reel.id === editingId) : null;
  const timestamp = savedReel?.createdAt ?? new Date().toISOString();
  const showPlayerAside = step !== 1 && (hasScript || scenes.length > 0);

  const playbook = playbooks.find((item) => item.id === (playbookChoice || suggestedId)) ?? playbooks[0];
  const reelTemplate = findReelTemplate(playbook, reelTemplateId);
  const selectedOffering = offerings.find((item) => offeringKey(item.source, item.id) === offeringSel) ?? null;
  const hasStructure = Boolean(reelTemplate || selectedOffering);

  const savedOfferingRef = (): OfferingRef | null => {
    if (selectedOffering) return { source: selectedOffering.source, id: selectedOffering.id, name: selectedOffering.name };
    // Products may still be loading: keep the draft's product rather than dropping it.
    const previous = initialReel?.offering;
    return previous && offeringKey(previous.source, previous.id) === offeringSel ? previous : null;
  };

  const previewReel: Reel = {
    id: editingId ?? 'reel-preview',
    type: 'reel',
    businessId: business.id,
    title: title.trim() || truncate(topic.trim() || 'Untitled Reel', 60),
    topic: topic.trim(),
    category,
    duration,
    style,
    hook,
    scenes,
    voiceover: currentVoiceover,
    caption,
    hashtags,
    music,
    cta,
    media,
    coverGradient,
    status: savedStatus ?? 'draft',
    scheduledAt,
    publishedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const handleBusinessChange = (id: string) => {
    setBusinessId(id);
    setActiveBusiness(id);
    setPlaybookChoice('');
    setReelTemplateId('');
    setOfferingSel(null);
  };

  const voiceEnabled = settings.ai.brandVoice !== false;
  const voiceCount = approvedCaptionCount(business.id, [...posts, ...reels]);

  /** The script the owner is looking at, so a refine changes it instead of starting over. */
  const currentVersionText = () =>
    [
      `Hook: ${hook}`,
      ...scenes.map((scene, index) => `Scene ${index + 1} (${scene.duration}s, ${scene.label}): on screen "${scene.onScreenText}"; voiceover "${scene.voiceover}"; shot: ${scene.visual}`),
      `Caption: ${caption}`,
      cta && `Call to action: ${cta}`,
    ].filter(Boolean).join('\n').slice(0, 3500);

  const handleGenerate = async (isRegenerate = false, feedback?: string, override?: QuickOverride) => {
    if (generating) return;
    const clean = (override?.topic ?? topic).trim();
    if (!override && !hasStructure && !clean) {
      setTopicError('Pick a Reel format or a product, or describe your Reel idea.');
      setStep(1);
      return;
    }
    if (!override && !hasStructure && clean.length < 10) {
      setTopicError('Add a little more detail. Use at least 10 characters.');
      setStep(1);
      return;
    }
    if (aiNotConfigured) {
      toast('AI is not configured on the server. Add GEMINI_API_KEY or GROQ_API_KEY to the API and restart it.', 'error');
      return;
    }
    if (!spendCredit()) {
      toast('No AI credits left. Open Settings → AI preferences.', 'error');
      return;
    }
    setTopicError('');
    setGenerating(true);
    setStep(2);
    setMaxStep((previous) => Math.max(previous, 2));
    try {
      const result = await ai.generateReel({
        business,
        topic: clean,
        category: override?.category ?? category,
        duration: override?.duration ?? duration,
        style: override?.style ?? style,
        photoDataUrl: override?.photoDataUrl,
        hashtagCount: settings.brand.hashtagCount,
        emojiUsage: settings.ai.emojiUsage,
        playbookId: playbook?.id,
        reelTemplateId: reelTemplate?.id,
        offering: selectedOffering,
        feedback,
        previousVersion: feedback && scenes.length > 0 ? currentVersionText() : undefined,
        useBrandVoice: voiceEnabled,
        usePhoto,
      });
      if (override) {
        setTopic(clean);
        setCategory(override.category);
        setStyle(override.style);
        setDuration(override.duration);
      }
      setTitle(result.title);
      setTip(result.tip ?? '');
      setPhotoResult({
        requested: Boolean(selectedOffering?.imageUrl) && usePhoto && authMode === 'api' && dataMode === 'real',
        used: Boolean(result.usedPhoto),
        note: result.photoNote ?? '',
      });
      setHook(result.hook);
      setHookOptions(result.hookOptions.length > 0 ? result.hookOptions : [result.hook]);
      setScenes(result.scenes);
      setCaption(result.caption);
      setHashtagPool(result.hashtags);
      setHashtags(result.hashtags);
      setMusic(result.music);
      setCta(result.cta);
      if (!editingId) {
        setCoverGradient(REEL_COVER_GRADIENTS[Math.floor(Math.random() * REEL_COVER_GRADIENTS.length)].value);
      }
      setHasScript(true);
      setMaxStep(4);
      toast(
        feedback
          ? 'Script updated with your change. Your media is unchanged.'
          : isRegenerate
            ? 'Fresh script generated. Your media and timeline are unchanged.'
            : 'Reel script generated. Shape the scenes, then add media.',
        'success',
      );
    } catch (error) {
      toast(errorMessage(error) || 'Could not generate the Reel script. Please try again.', 'error');
      // A failed refine keeps the owner on their existing script.
      setStep(feedback && hasScript ? 2 : 1);
    } finally {
      setGenerating(false);
    }
  };

  const selectHook = (option: string) => {
    setHook(option);
    setScenes((previous) => previous.map((scene, index) => (index === 0 ? { ...scene, onScreenText: option.replace(/[.!]+$/, '') } : scene)));
  };

  const updateScene = (index: number, patch: Partial<ReelScene>) => {
    setScenes((previous) => previous.map((scene, sceneIndex) => (sceneIndex === index ? { ...scene, ...patch } : scene)));
  };

  const toggleHashtag = (tag: string) => {
    setHashtags((previous) => (previous.includes(tag) ? previous.filter((item) => item !== tag) : [...previous, tag]));
  };

  const copyText = async (text: string, label: string) => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    toast(ok ? `${label} copied to your clipboard.` : 'Could not copy. Select the text and copy it manually.', ok ? 'success' : 'error');
  };

  const addSampleMedia = (src: string, name: string) => {
    if (media.length >= MAX_MEDIA) {
      toast(`You can add up to ${MAX_MEDIA} clips and images to one Reel.`, 'info');
      return;
    }
    if (media.some((item) => item.src === src)) {
      toast('That sample is already on your timeline.', 'info');
      return;
    }
    setMedia((previous) => [...previous, { id: uid('media'), name, kind: 'image', src }]);
    toast(`${name} added to your timeline.`, 'success');
  };

  const handleMediaUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setMediaBusy(true);
    const additions: ReelMedia[] = [];
    let skippedLarge = false;
    let hitLimit = false;

    for (const file of Array.from(files)) {
      if (media.length + additions.length >= MAX_MEDIA) {
        hitLimit = true;
        break;
      }
      if (file.type.startsWith('image/')) {
        try {
          const src = await readImageAsDataUrl(file, 900, 0.76);
          additions.push({ id: uid('media'), name: file.name, kind: 'image', src });
        } catch (error) {
          toast(`${file.name}: ${errorMessage(error)}`, 'error');
        }
      } else if (file.type.startsWith('video/')) {
        if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
          skippedLarge = true;
          continue;
        }
        const session = authMode === 'api' && dataMode === 'real' ? readApiSession() : null;
        if (!session) {
          // Without the Luma API there is nowhere to store the clip: keep it as a timeline placeholder.
          additions.push({ id: uid('media'), name: file.name, kind: 'video', src: null });
          continue;
        }
        try {
          const src = await uploadVideo(session.token, file);
          additions.push({ id: uid('media'), name: file.name, kind: 'video', src });
        } catch (error) {
          toast(`${file.name} was not uploaded: ${errorMessage(error)}`, 'error');
        }
      } else {
        toast(`${file.name} is not an image or video. Skipped.`, 'info');
      }
    }

    if (additions.length > 0) {
      setMedia((previous) => [...previous, ...additions]);
      toast(`${additions.length} media ${additions.length === 1 ? 'item' : 'items'} added to your Reel.`, 'success');
    }
    if (skippedLarge) toast('A video was skipped because it is larger than 100 MB.', 'info');
    if (hitLimit) toast(`Only ${MAX_MEDIA} media items can be added. Extra files were skipped.`, 'info');
    setMediaBusy(false);
    if (mediaInputRef.current) mediaInputRef.current.value = '';
  };

  /** A file picked from the Media Library. Images are read through the API so they can be drawn into scenes. */
  const addLibraryMedia = async (asset: MediaAsset) => {
    if (media.length >= MAX_MEDIA) {
      toast(`You can add up to ${MAX_MEDIA} clips and images to one Reel.`, 'info');
      return;
    }
    try {
      if (asset.mediaType === 'video') {
        setMedia((previous) => [...previous, { id: uid('media'), name: asset.fileName, kind: 'video', src: asset.previewUrl, assetId: asset.id }]);
      } else {
        setMediaBusy(true);
        const blob = await fetchMediaBlob(asset.id);
        const src = await readImageAsDataUrl(new File([blob], asset.fileName, { type: blob.type || 'image/jpeg' }), 900, 0.76);
        setMedia((previous) => [...previous, { id: uid('media'), name: asset.fileName, kind: 'image', src, assetId: asset.id }]);
      }
      toast(`${asset.fileName} added to your Reel.`, 'success');
    } catch (error) {
      toast(`${asset.fileName} could not be added: ${errorMessage(error)}`, 'error');
    } finally {
      setMediaBusy(false);
    }
  };

  const exportOptions = () => ({
    saveToLibrary: authMode === 'api' && saveReelToLibrary,
    businessId: business?.id ?? null,
    audio: audioAvailable ? buildExportAudio(reelAudio, totalDuration, sceneClips.some(Boolean)) : undefined,
  });
  const reportLibrary = (result: { assetId?: string | null; libraryMessage?: string | null; credits?: string[] | null }) => {
    setExportCredits(result.credits ?? []);
    if (result.libraryMessage) toast(result.libraryMessage, 'info');
    else if (result.assetId) toast('The MP4 was also saved to your Media Library.', 'success');
  };

  const addQuickPhotos = (items: { name: string; src: string }[]) => {
    setMedia((previous) => [...previous, ...items.slice(0, Math.max(0, MAX_QUICK_PHOTOS - previous.length)).map((item) => ({ id: uid('media'), name: item.name, kind: 'image' as const, src: item.src }))]);
  };

  const useProductPhoto = async (offering: { name: string; imageUrl?: string | null }) => {
    if (!offering.imageUrl) return;
    if (media.length >= MAX_QUICK_PHOTOS) {
      setQuickError(`A Reel can have up to ${MAX_QUICK_PHOTOS} photos. Remove one first.`);
      return;
    }
    if (media.some((item) => item.name === offering.name)) return;
    try {
      const src = await loadProductPhotoDataUrl(offering.imageUrl);
      setQuickError('');
      setMedia((previous) => (previous.some((item) => item.name === offering.name) ? previous : [...previous, { id: uid('media'), name: offering.name, kind: 'image', src }]));
    } catch (error) {
      setQuickError(errorMessage(error) || 'That product photo could not be loaded. Upload it instead.');
    }
  };

  const handleQuickGenerate = async () => {
    if (generating) return;
    const text = quickText.trim();
    const photos = media.filter((item) => item.kind === 'image' && item.src);
    if (photos.length === 0) {
      setQuickError('Add at least one photo, or pick one of your products.');
      return;
    }
    if (!selectedOffering && text.length < 10) {
      setQuickError('Add a few words about it, for example "Men\'s black steel watch".');
      return;
    }
    setQuickError('');
    setQuickMore(false);
    const chip = QUICK_REEL_CHIPS.find((item) => item.id === quickChip) ?? QUICK_REEL_CHIPS[0];
    const firstUpload = photos.find((item) => item.src?.startsWith('data:'))?.src ?? null;
    await handleGenerate(false, undefined, {
      topic: composeReelTopic(chip, text, quickOffer),
      category: chip.category,
      style: chip.style,
      duration: QUICK_REEL_DURATION,
      photoDataUrl: firstUpload,
    });
  };

  const switchMode = (next: 'quick' | 'advanced') => {
    setMode(next);
    setQuickMore(false);
    setStep(1);
    try {
      window.localStorage.setItem(MODE_KEY, next);
    } catch {
      /* the choice just will not be remembered */
    }
  };

  const removeMedia = (id: string) => setMedia((previous) => previous.filter((item) => item.id !== id));

  const persistReel = (overrides: Partial<Reel>): Reel | null => {
    const now = new Date().toISOString();
    const current = editingId ? reels.find((reel) => reel.id === editingId) : null;
    const reel: Reel = {
      id: editingId ?? uid('reel'),
      type: 'reel',
      businessId: business.id,
      title: title.trim() || truncate(topic.trim() || selectedOffering?.name || 'Untitled Reel', 60),
      topic: topic.trim(),
      category,
      duration,
      style,
      hook,
      scenes: scenes.map((scene) => ({ ...scene })),
      voiceover: currentVoiceover,
      caption: caption.trim(),
      hashtags: [...hashtags],
      music: music.trim(),
      cta: cta.trim(),
      media: media.map((item) => ({ ...item })),
      coverGradient,
      playbookId: playbook?.id,
      reelTemplateId: reelTemplate?.id,
      offering: savedOfferingRef(),
      status: 'draft',
      scheduledAt: null,
      publishedAt: null,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
      ...overrides,
    };
    if (!saveReel(reel)) return null;
    setEditingId(reel.id);
    return reel;
  };

  const saveDraft = () => {
    if (!hasScript) {
      toast('Generate a script first, then save your draft.', 'info');
      setStep(1);
      return;
    }
    const reel = persistReel({ status: 'draft', scheduledAt: null, publishedAt: null });
    if (reel) {
      setSavedStatus('draft');
      setScheduledAt(null);
      toast('Reel saved to your Content Library as a draft.', 'success');
      navigate('/library');
    }
  };

  const handleScheduleConfirm = (iso: string) => {
    const reel = persistReel({ status: 'scheduled', scheduledAt: iso, publishedAt: null });
    if (reel) {
      setSavedStatus('scheduled');
      setScheduledAt(iso);
      setScheduleOpen(false);
      toast(`Reel scheduled for ${formatDateTime(iso)}.`, 'success');
      navigate('/calendar');
    }
  };

  const handlePublish = async () => {
    const isRealPublish = authMode === 'api' && dataMode === 'real';
    if (isRealPublish) {
      const wantsInstagram = destinations.instagram;
      const fbPageIds = destinations.facebookPageIds;
      if (!wantsInstagram && fbPageIds.length === 0) {
        setPublishOpen(false);
        toast('Select at least one publishing account (Instagram or a Facebook Page).', 'info');
        return;
      }
      let videoUrl = exportUrl;
      if (!videoUrl) {
        if (scenes.length === 0) {
          setPublishOpen(false);
          toast('Add at least one scene before publishing a Reel.', 'error');
          return;
        }
        setPublishing(true);
        try {
          const renderedScenes = await buildExportScenes();
          const exported = await exportReelMp4(renderedScenes, title.trim() || 'Luma Reel', duration, exportOptions());
          reportLibrary(exported);
          videoUrl = exported.url.startsWith('http')
            ? exported.url
            : `${import.meta.env.VITE_API_URL ?? 'http://localhost:5066'}${exported.url}`;
          setExportUrl(videoUrl);
        } catch (error) {
          setPublishing(false);
          toast(errorMessage(error) || 'Could not export the Reel MP4.', 'error');
          return;
        }
      } else {
        setPublishing(true);
      }

      const fullCaption = hashtags.length > 0 ? `${caption.trim()}\n\n${hashtags.join(' ')}` : caption.trim();
      const failures: string[] = [];
      let instagramPublished = false;
      let facebookPublished = 0;
      const idempotencyKey = uid('fb-reel');

      if (wantsInstagram) {
        try {
          await publishReelToInstagram(business.id, fullCaption, videoUrl);
          instagramPublished = true;
        } catch (error) {
          failures.push(`Instagram: ${errorMessage(error) || 'publishing failed'}`);
        }
      }

      if (fbPageIds.length > 0) {
        try {
          const res = await publishToFacebook({
            businessId: business.id,
            accountIds: fbPageIds,
            contentType: 'reel',
            message: fullCaption,
            mediaUrls: [videoUrl],
            idempotencyKey,
          });
          for (const result of res.results) {
            if (result.success) facebookPublished += 1;
            else failures.push(`Facebook (${result.pageName}): ${result.errorMessage ?? 'publishing failed'}`);
          }
        } catch (error) {
          failures.push(`Facebook: ${errorMessage(error) || 'publishing failed'}`);
        }
      }

      const anyPublished = instagramPublished || facebookPublished > 0;
      try {
        if (anyPublished) {
          const reel = persistReel({ status: 'published', publishedAt: new Date().toISOString(), scheduledAt: null });
          if (reel) {
            setSavedStatus('published');
            setScheduledAt(null);
          }
        }
        setPublishOpen(false);
        if (failures.length === 0) {
          const parts: string[] = [];
          if (instagramPublished) parts.push('Instagram');
          if (facebookPublished > 0) parts.push(`${facebookPublished} Facebook Page${facebookPublished === 1 ? '' : 's'}`);
          toast(`Reel published live to ${parts.join(' and ')}!`, 'success');
          if (instagramPublished && fbPageIds.length === 0) navigate('/instagram');
          else navigate('/calendar');
        } else {
          const succeededParts: string[] = [];
          if (instagramPublished) succeededParts.push('Instagram');
          if (facebookPublished > 0) succeededParts.push(`${facebookPublished} Facebook Page${facebookPublished === 1 ? '' : 's'}`);
          toast(
            `${succeededParts.length > 0 ? `Published to ${succeededParts.join(' and ')}. ` : ''}Failed: ${failures.join(' | ')}`,
            anyPublished ? 'info' : 'error',
          );
        }
      } finally {
        setPublishing(false);
      }
      return;
    }

    const reel = persistReel({ status: 'published', publishedAt: new Date().toISOString(), scheduledAt: null });
    if (reel) {
      setPublishOpen(false);
      toast('Reel marked as published (simulation only).', 'success');
      navigate('/library');
    }
  };

  const handleExportMp4 = async () => {
    if (exporting) return;
    if (authMode !== 'api') {
      toast('MP4 export needs the Luma API. Sign in with the server to export.', 'info');
      return;
    }
    if (scenes.length === 0) {
      toast('Add at least one scene before exporting.', 'info');
      return;
    }
    setExporting(true);
    try {
      const renderedScenes = await buildExportScenes();
      const result = await exportReelMp4(renderedScenes, title.trim() || 'Luma Reel', duration, exportOptions());
      reportLibrary(result);
      const fullUrl = result.url.startsWith('http')
        ? result.url
        : `${import.meta.env.VITE_API_URL ?? 'http://localhost:5066'}${result.url}`;
      setExportUrl(fullUrl);
      toast('MP4 exported. Use the download link below.', 'success');
    } catch (error) {
      toast(errorMessage(error) || 'Could not export the Reel.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const resetAll = () => {
    setBusinessId(activeBusinessId);
    setCategory(REEL_CATEGORIES[0]);
    setTopic('');
    setStyle('Promotional');
    setDuration(30);
    setTitle('');
    setHook('');
    setHookOptions([]);
    setScenes([]);
    setCaption('');
    setHashtagPool([]);
    setHashtags([]);
    setMusic('');
    setCta('');
    setMedia([]);
    setCoverGradient(REEL_COVER_GRADIENTS[0].value);
    setHasScript(false);
    setStep(1);
    setMaxStep(1);
    setTopicError('');
    setEditingId(null);
    setSavedStatus(null);
    setScheduledAt(null);
    setQuickText('');
    setQuickOffer('');
    setQuickError('');
    setQuickMore(false);
    setOfferingSel(null);
    setResetOpen(false);
    setPreviewOpen(false);
  };

  const imageMedia = media.filter((item) => item.kind === 'image' && item.src);
  // Images and uploaded clips, in timeline order. Placeholder clips (no upload) are skipped.
  const exportMedia = media.filter((item) => (item.kind === 'video' && item.assetId) || (item.src && (item.kind === 'image' || /^https?:\/\//i.test(item.src))));
  const sceneMedia = scenes.map((_, index) => (exportMedia.length > 0 ? exportMedia[index % exportMedia.length] : null));
  const sceneClips = sceneMedia.map((item) => item?.kind === 'video' && Boolean(item.assetId || item.src));
  // Files whose speech can be transcribed, with where their sound starts on the Reel.
  const transcriptionSources: TranscriptionSource[] = [];
  if (reelAudio.voiceover.item && reelAudio.voiceover.item.ref.startsWith('asset:'))
    transcriptionSources.push({ assetId: reelAudio.voiceover.item.id, label: `Voiceover: ${reelAudio.voiceover.item.title}`, shift: reelAudio.voiceover.offset - reelAudio.voiceover.trimStart });
  {
    let start = 0;
    scenes.forEach((scene, index) => {
      const item = sceneMedia[index];
      if (item?.kind === 'video' && item.assetId && !transcriptionSources.some((s) => s.assetId === item.assetId))
        transcriptionSources.push({ assetId: item.assetId, label: `Clip in scene ${index + 1}: ${item.name}`, shift: start });
      start += scene.duration;
    });
  }
  const soundSummary = (() => {
    const parts: string[] = [];
    if (reelAudio.voiceover.enabled && reelAudio.voiceover.item) parts.push('voiceover');
    if (reelAudio.music.enabled && reelAudio.music.item) parts.push('music');
    if (reelAudio.keepClipAudio && sceneClips.some(Boolean)) parts.push('clip sound');
    if (reelAudio.subtitles.enabled && reelAudio.subtitles.cues.length > 0) parts.push('subtitles');
    return parts.length > 0 ? parts.join(', ') : 'Silent';
  })();

  /**
   * Scenes for the MP4 export. An image scene is drawn in the browser; a scene whose media is an
   * uploaded clip sends the clip (by its path on the API) plus a transparent text layer, and the API
   * draws the clip underneath. Clip sound, voiceover, music and subtitles come from the audio block (exportOptions).
   */
  const buildExportScenes = (): Promise<ReelExportSceneInput[]> => {
    // Burned-in subtitles replace the voiceover line under each headline, so the two never overlap.
    const subtitlesOn = Boolean(buildExportAudio(reelAudio, totalDuration, false)?.subtitles);
    return Promise.all(
      scenes.map(async (original, index) => {
        const scene = subtitlesOn ? { ...original, voiceover: '' } : original;
        const base = {
          label: scene.label || `Scene ${index + 1}`,
          duration: scene.duration,
          onScreenText: scene.onScreenText,
          voiceover: scene.voiceover,
        };
        const item = exportMedia.length > 0 ? exportMedia[index % exportMedia.length] : null;
        if (item?.kind === 'video' && (item.assetId || item.src)) {
          return {
            ...base,
            // Library clips go by reference; the server checks they are the user's own files.
            videoUrl: item.assetId ? assetRef(item.assetId) : new URL(item.src!).pathname,
            overlayUrl: renderReelSceneOverlay(scene, index, scenes.length, business),
            preRendered: true,
          };
        }
        const rendered = await renderReelScene(scene, index, scenes.length, { coverGradient }, business, item?.src ?? null);
        return { ...base, imageUrl: rendered.imageUrl, overlayUrl: rendered.overlayUrl, preRendered: rendered.preRendered };
      }),
    );
  };
  const quickFlow = mode === 'quick' && !quickMore;
  const quickBriefScreen = quickFlow && step === 1;
  const quickResultScreen = quickFlow && step === 2 && (generating || hasScript);
  const quickScreen = quickBriefScreen || quickResultScreen;

  return (
    <div>
      <PageHeader
        eyebrow="AI Studio"
        icon={Film}
        title="AI Reel Creator"
        description={mode === 'quick' ? 'Turn your photos into a ready-to-post vertical video with text and a caption. No camera, no editing.' : 'Turn one idea into a hook, storyboard, voiceover script and a vertical preview — without picking up a camera.'}
        actions={
          <>
            {savedStatus && editingId && (
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted shadow-soft">
                Editing <StatusBadge status={savedStatus} />
              </span>
            )}
            {mode === 'advanced' && (
              <Button variant="ghost" onClick={() => switchMode('quick')}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />Quick Reel
              </Button>
            )}
            <Button variant="secondary" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />Start over
            </Button>
          </>
        }
      />

      {draftId && !initialReel && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          We could not find that Reel, so a new Reel is open instead.
        </div>
      )}

      <div className={cn("mb-5 flex items-center gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1.5 shadow-soft sm:gap-1.5", quickScreen && "hidden")} role="tablist" aria-label="Reel creation steps">
        {STEPS.map((item) => {
          const Icon = item.icon;
          const active = step === item.n;
          const unlocked = item.n <= maxStep;
          return (
            <button
              key={item.n}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={!unlocked}
              onClick={() => unlocked && !generating && setStep(item.n)}
              className={cn(
                'flex min-w-fit flex-1 items-center justify-center gap-2 rounded-xl px-2.5 py-2.5 text-xs font-bold transition sm:px-3 sm:text-[13px]',
                active ? 'bg-brand-600 text-white shadow-glow' : unlocked ? 'text-ink hover:bg-ink/[0.045]' : 'cursor-not-allowed text-muted/45',
              )}
            >
              <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold', active ? 'bg-white/20 text-white' : unlocked ? 'bg-brand-500/10 text-brand-700 dark:text-brand-200' : 'bg-ink/[0.05]')}>
                {item.n}
              </span>
              <Icon className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className={cn('grid gap-5', !quickScreen && 'xl:grid-cols-[minmax(0,1fr)_380px]')}>
        <div className="min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2, ease: 'easeOut' }}>
              {quickBriefScreen && (
                <div className="mx-auto w-full max-w-4xl">
                  <QuickReelBrief
                    offerings={offerings}
                    loading={offeringsLoading}
                    selectedKey={offeringSel}
                    onSelectOffering={setOfferingSel}
                    photos={imageMedia}
                    maxPhotos={MAX_QUICK_PHOTOS}
                    onAddPhotos={addQuickPhotos}
                    onRemovePhoto={removeMedia}
                    onUseProductPhoto={(offering) => void useProductPhoto(offering)}
                    chip={quickChip}
                    onChip={setQuickChip}
                    text={quickText}
                    onText={setQuickText}
                    offer={quickOffer}
                    onOffer={setQuickOffer}
                    error={quickError}
                    generating={generating}
                    credits={credits}
                    onGenerate={() => void handleQuickGenerate()}
                    onSwitchToDetailed={() => switchMode('advanced')}
                    onError={setQuickError}
                  />
                </div>
              )}
              {quickResultScreen && (
                <div className="mx-auto w-full max-w-4xl">
                  <QuickReelResult
                    business={business}
                    reel={previewReel}
                    hookOptions={hookOptions}
                    hook={hook}
                    onSelectHook={selectHook}
                    scenes={scenes}
                    onSceneText={(index, text) => updateScene(index, { onScreenText: text })}
                    caption={caption}
                    onCaption={setCaption}
                    generating={generating}
                    credits={credits}
                    onRegenerate={() => void handleQuickGenerate()}
                    onContinue={() => { setStep(4); setMaxStep(4); }}
                    onCustomize={() => { setQuickMore(true); setMaxStep(4); }}
                    onBack={() => setStep(1)}
                  />
                </div>
              )}

              {/* STEP 1 */}
              {step === 1 && !quickFlow && (
                <section className="card p-5 sm:p-6" aria-label="Reel details">
                  <div className="mb-5">
                    <span className="eyebrow">Step 1 of 4</span>
                    <h2 className="mt-2 text-xl font-extrabold tracking-tight text-ink">What is your Reel about?</h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">Pick a proven Reel format and the product to show. Luma writes the hook, a shot list you can film on your phone, and the voiceover.</p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reel-business" className="label">Business</label>
                      <Select id="reel-business" value={business.id} onChange={(event) => handleBusinessChange(event.target.value)}>
                        {businesses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </Select>
                    </div>
                    <div>
                      <label htmlFor="reel-playbook" className="label">Content plan for</label>
                      <Select
                        id="reel-playbook"
                        value={playbook?.id ?? ''}
                        onChange={(event) => { setPlaybookChoice(event.target.value); setReelTemplateId(''); }}
                        disabled={playbooks.length < 2}
                      >
                        {playbooks.map((item) => (
                          <option key={item.id} value={item.id}>{item.name}{item.id === suggestedId ? ' (suggested)' : ''}</option>
                        ))}
                      </Select>
                    </div>

                    <div className="sm:col-span-2">
                      <FormatGrid
                        label="Reel format"
                        hint="Formats that work for your kind of business. Tap again to clear it and write from your own idea."
                        options={playbook?.reelTemplates ?? []}
                        value={reelTemplate?.id ?? ''}
                        onChange={setReelTemplateId}
                        loading={playbooksLoading}
                      />
                      {reelTemplate && reelTemplate.beats.length > 0 && (
                        <ol className="mt-2.5 flex flex-wrap gap-1.5" aria-label={`${reelTemplate.name} beats`}>
                          {reelTemplate.beats.map((beat, index) => (
                            <li key={beat} className="rounded-full bg-surface2 px-2.5 py-1 text-[11px] text-muted ring-1 ring-line">
                              <span className="font-bold text-ink">{index + 1}.</span> {beat}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>

                    <div className="sm:col-span-2">
                      <OfferingPicker
                        offerings={offerings}
                        loading={offeringsLoading}
                        value={offeringSel}
                        onChange={setOfferingSel}
                        need="optional"
                        usePhoto={usePhoto}
                        onUsePhotoChange={setUsePhoto}
                      />
                    </div>

                    <div>
                      <label htmlFor="reel-category" className="label">Library category</label>
                      <Select id="reel-category" value={category} onChange={(event) => setCategory(event.target.value)}>
                        {REEL_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                      </Select>
                    </div>

                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="reel-topic" className="label">
                          {hasStructure ? <>Extra details <span className="font-normal text-muted">(optional)</span></> : <>Reel topic or idea <span className="text-rose-500">*</span></>}
                        </label>
                        <button type="button" onClick={() => { setTopic(sampleReelTopic(business.category)); setTopicError(''); }} className="mb-1.5 inline-flex items-center gap-1 rounded-md text-[11px] font-bold text-brand-600 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:text-brand-300">
                          <Wand2 className="h-3 w-3" aria-hidden="true" />Try an example
                        </button>
                      </div>
                      <textarea id="reel-topic" value={topic} onChange={(event) => { setTopic(event.target.value); if (topicError) setTopicError(''); }} rows={3} maxLength={300} placeholder={hasStructure ? 'e.g. Show the new olive colour, mention it is back in stock' : 'e.g. A 30-second behind-the-scenes look at how we make our best-selling item'} className={cn('input resize-y leading-relaxed', topicError && 'input-error')} aria-invalid={Boolean(topicError)} />
                      <div className="mt-1.5 flex items-center justify-between gap-3">
                        {topicError ? <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{topicError}</p> : <p className="text-xs text-muted">{hasStructure ? 'Add offers, dates or anything to highlight. Luma only uses facts you give it.' : 'A clear idea gives you a sharper hook and script.'}</p>}
                        <span className="shrink-0 text-[11px] tabular-nums text-muted">{topic.length}/300</span>
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <span className="label">Video duration</span>
                      <div className="grid grid-cols-3 gap-2">
                        {REEL_DURATIONS.map((item) => (
                          <button key={item} type="button" onClick={() => setDuration(item)} aria-pressed={duration === item} className={cn('rounded-xl border px-3 py-3 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', duration === item ? 'border-brand-300 bg-brand-50/60 ring-1 ring-brand-300 dark:border-brand-500/50 dark:bg-brand-500/10 dark:ring-brand-500/40' : 'border-line bg-surface hover:border-brand-200')}>
                            <span className="block text-lg font-extrabold leading-none tracking-tight text-ink">{item}s</span>
                            <span className="mt-1 block text-[11px] text-muted">{item === 15 ? 'Quick hook' : item === 30 ? 'Most popular' : 'Deep story'}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <span className="label">Video style</span>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {REEL_STYLES.map((item) => (
                          <button key={item} type="button" onClick={() => setStyle(item)} aria-pressed={style === item} className={cn('flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', style === item ? 'border-brand-300 bg-brand-50/60 ring-1 ring-brand-300 dark:border-brand-500/50 dark:bg-brand-500/10 dark:ring-brand-500/40' : 'border-line bg-surface hover:border-brand-200')}>
                            <span>
                              <span className="block text-[13px] font-bold text-ink">{item}</span>
                              <span className="mt-0.5 block text-[11px] text-muted">{STYLE_HINTS[item]}</span>
                            </span>
                            {style === item && <Check className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {aiNotConfigured && (
                    <div className="mt-5 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
                      AI is not configured on the server. Add GEMINI_API_KEY or GROQ_API_KEY to the API and restart it.
                    </div>
                  )}
                  <div className="mt-6 flex flex-col-reverse items-stretch justify-between gap-3 border-t border-line pt-5 sm:flex-row sm:items-center">
                    <p className="flex items-center gap-1.5 text-xs text-muted">
                      <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-300" aria-hidden="true" />Uses 1 AI credit · {credits} left
                    </p>
                    <Button size="lg" onClick={() => void handleGenerate(false)} loading={generating} disabled={aiNotConfigured} className="sm:min-w-[230px]">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />{hasScript ? 'Regenerate with AI' : 'Generate Reel with AI'}
                    </Button>
                  </div>
                </section>
              )}

              {/* STEP 2 */}
              {step === 2 && !quickFlow && (
                <div className="space-y-5">
                  {generating ? (
                    <section className="card p-5 sm:p-6" aria-label="Generating script" aria-busy="true">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300"><Sparkles className="h-5 w-5 animate-pulse-soft" aria-hidden="true" /></span>
                        <div>
                          <h2 className="text-base font-bold text-ink">Luma AI is shaping your {duration}-second Reel…</h2>
                          <p className="text-xs text-muted">Writing a {style.toLowerCase()} hook, scenes and voiceover for {business.name}.</p>
                        </div>
                      </div>
                      <div className="mt-6 space-y-3">
                        <div className="skeleton h-4 w-36" />
                        <div className="skeleton h-14 w-full" />
                        <div className="skeleton h-14 w-full" />
                        <div className="skeleton h-28 w-full" />
                        <div className="skeleton h-28 w-full" />
                        <div className="skeleton h-28 w-full" />
                      </div>
                    </section>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="eyebrow">Step 2 of 4</span>
                          <p className="mt-1 text-sm text-muted">Edit any scene. Changes appear in the preview straight away.</p>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => void handleGenerate(true)} loading={generating} disabled={credits <= 0}>
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Regenerate script
                        </Button>
                      </div>

                      {tip && (
                        <div className="flex gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/70 p-4 dark:border-amber-500/25 dark:bg-amber-500/10" role="note">
                          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                          <p className="text-[13px] leading-relaxed text-amber-950 dark:text-amber-50">
                            <span className="font-bold">Filming tip: </span>{tip}
                          </p>
                        </div>
                      )}

                      {/* Hooks */}
                      <section className="card p-5 sm:p-6" aria-label="Opening hooks">
                        <div className="mb-4 flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-300"><Zap className="h-4 w-4" aria-hidden="true" /></span>
                          <div>
                            <h2 className="text-[15px] font-bold text-ink">Opening hooks</h2>
                            <p className="text-xs text-muted">The first three seconds decide whether people stop. Pick one.</p>
                          </div>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {hookOptions.map((option) => {
                            const selected = option === hook;
                            return (
                              <button key={option} type="button" onClick={() => selectHook(option)} aria-pressed={selected} className={cn('flex items-start justify-between gap-2 rounded-xl border px-3.5 py-3 text-left text-[13px] font-semibold leading-snug transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', selected ? 'border-brand-300 bg-brand-50/60 text-brand-800 ring-1 ring-brand-300 dark:border-brand-500/50 dark:bg-brand-500/10 dark:text-brand-100 dark:ring-brand-500/40' : 'border-line bg-surface text-ink hover:border-brand-200 hover:bg-surface2/60')}>
                                <span>{option}</span>
                                {selected && <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />}
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* Storyboard */}
                      <section className="card p-5 sm:p-6" aria-label="Scene by scene storyboard">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300"><Clapperboard className="h-4 w-4" aria-hidden="true" /></span>
                            <div>
                              <h2 className="text-[15px] font-bold text-ink">Scene-by-scene storyboard</h2>
                              <p className="text-xs text-muted">{scenes.length} scenes · {totalDuration}s total</p>
                            </div>
                          </div>
                          <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Editable</span>
                        </div>

                        <div className="space-y-4">
                          {scenes.map((scene, index) => (
                            <div key={scene.id} className="relative rounded-2xl border border-line bg-surface2/40 p-4">
                              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-[11px] font-extrabold text-white">{index + 1}</span>
                                  <span className="text-[13px] font-bold text-ink">{scene.label}</span>
                                </div>
                                <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[10.5px] font-bold text-muted ring-1 ring-line">
                                  <Clock className="h-3 w-3" aria-hidden="true" />{scene.duration}s
                                </span>
                              </div>
                              <div className="grid gap-3">
                                <div>
                                  <label htmlFor={`scene-text-${scene.id}`} className="label text-xs">On-screen text</label>
                                  <input id={`scene-text-${scene.id}`} value={scene.onScreenText} onChange={(event) => updateScene(index, { onScreenText: event.target.value })} maxLength={80} className="input py-2 text-[13px]" placeholder="Short text shown on screen" />
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                  <div>
                                    <label htmlFor={`scene-voice-${scene.id}`} className="label text-xs">Voiceover</label>
                                    <textarea id={`scene-voice-${scene.id}`} value={scene.voiceover} onChange={(event) => updateScene(index, { voiceover: event.target.value })} rows={3} maxLength={360} className="input resize-y py-2 text-[13px] leading-relaxed" placeholder="What the voiceover says in this scene" />
                                  </div>
                                  <div>
                                    <label htmlFor={`scene-visual-${scene.id}`} className="label text-xs">Shot to film</label>
                                    <textarea id={`scene-visual-${scene.id}`} value={scene.visual} onChange={(event) => updateScene(index, { visual: event.target.value })} rows={3} maxLength={220} className="input resize-y py-2 text-[13px] leading-relaxed" placeholder="What the camera shows" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-4 rounded-2xl border border-line bg-surface2/50 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Full voiceover script</span>
                            <button type="button" onClick={() => void copyText(currentVoiceover, 'Voiceover script')} className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-600 hover:underline dark:text-brand-300">
                              <Copy className="h-3 w-3" aria-hidden="true" />Copy
                            </button>
                          </div>
                          <p className="mt-2 text-[13px] leading-relaxed text-ink">{currentVoiceover || 'Your scene voiceovers will combine into a full script here.'}</p>
                        </div>
                      </section>

                      {/* Caption + hashtags + audio */}
                      <PhotoFeedback result={photoResult} />

                      <RefinePanel
                        options={REEL_REFINE_OPTIONS}
                        onRefine={(instruction) => void handleGenerate(true, instruction)}
                        busy={generating}
                        disabled={credits <= 0 || aiNotConfigured}
                        voiceCount={voiceCount}
                        voiceEnabled={voiceEnabled}
                      />

                      <section className="card p-5 sm:p-6" aria-label="Caption, hashtags and audio">
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300"><Hash className="h-4 w-4" aria-hidden="true" /></span>
                            <div>
                              <h2 className="text-[15px] font-bold text-ink">Caption & hashtags</h2>
                              <p className="text-xs text-muted">Ready for the Reel description.</p>
                            </div>
                          </div>
                          <button type="button" onClick={() => void copyText(caption, 'Caption')} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-white/5">
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />Copy caption
                          </button>
                        </div>
                        <label htmlFor="reel-caption" className="sr-only">Caption</label>
                        <textarea id="reel-caption" value={caption} onChange={(event) => setCaption(event.target.value)} rows={4} maxLength={800} className="input resize-y leading-relaxed" placeholder="Your Reel caption" />
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-muted">{hashtags.length} of {hashtagPool.length} hashtags selected</span>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => setHashtags(hashtags.length === hashtagPool.length ? [] : [...hashtagPool])} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-muted transition hover:bg-ink/5 hover:text-ink">
                              {hashtags.length === hashtagPool.length ? 'Clear all' : 'Select all'}
                            </button>
                            <button type="button" onClick={() => void copyText(hashtags.join(' '), 'Hashtags')} disabled={hashtags.length === 0} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-600 transition hover:bg-brand-50 disabled:opacity-40 dark:text-brand-300 dark:hover:bg-white/5">
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />Copy
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {hashtagPool.map((tag) => {
                            const active = hashtags.includes(tag);
                            return (
                              <button key={tag} type="button" onClick={() => toggleHashtag(tag)} aria-pressed={active} className={cn('inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', active ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200' : 'border-line bg-surface text-muted line-through hover:text-ink')}>
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-5 grid gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="reel-music" className="label">Suggested audio mood</label>
                            <div className="relative">
                              <Volume2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                              <input id="reel-music" value={music} onChange={(event) => setMusic(event.target.value)} maxLength={80} className="input pl-10" placeholder="e.g. Upbeat pop with a clap hook" />
                            </div>
                          </div>
                          <div>
                            <label htmlFor="reel-cta" className="label">Call to action</label>
                            <input id="reel-cta" value={cta} onChange={(event) => setCta(event.target.value)} maxLength={80} className="input" placeholder="e.g. Save this for later" />
                          </div>
                        </div>
                      </section>

                      <div className="flex flex-col-reverse items-stretch justify-between gap-2 sm:flex-row sm:items-center">
                        <Button variant="secondary" onClick={() => setStep(1)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to details</Button>
                        <Button size="lg" onClick={() => setStep(3)}>Continue to media <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* STEP 3 */}
              {step === 3 && (
                <div className="space-y-5">
                  <section className="card p-5 sm:p-6" aria-label="Media library">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="eyebrow">Step 3 of 4</span>
                        <h2 className="mt-1.5 text-[15px] font-bold text-ink">Clips & images</h2>
                        <p className="mt-0.5 text-xs text-muted">Add your own images and video clips, or use sample visuals.</p>
                      </div>
                      <span className="text-[11px] font-semibold text-muted">{media.length} of {MAX_MEDIA} used</span>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <input ref={mediaInputRef} id="reel-media-upload" type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(event) => void handleMediaUpload(event.target.files)} />
                      <label htmlFor="reel-media-upload" className={cn('inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-700', (mediaBusy || media.length >= MAX_MEDIA) && 'pointer-events-none opacity-55')}>
                        {mediaBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                        {mediaBusy ? 'Processing…' : 'Upload images or clips'}
                      </label>
                      {authMode === 'api' && (
                        <Button variant="secondary" onClick={() => setLibraryOpen(true)} disabled={mediaBusy || media.length >= MAX_MEDIA}>
                          <FolderOpen className="h-4 w-4" aria-hidden="true" />
                          Media Library
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        onClick={() => setStockOpen(true)}
                        disabled={media.length >= MAX_MEDIA}
                      >
                        <ImageIcon className="h-4 w-4" aria-hidden="true" />
                        Stock photos
                      </Button>
                      {SAMPLE_IMAGES.map((sample) => (
                        <button key={sample.id} type="button" onClick={() => addSampleMedia(sample.src, sample.name)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface pl-1.5 pr-3 text-xs font-semibold text-ink shadow-soft transition hover:border-brand-300 hover:bg-brand-50/50 dark:hover:bg-white/[0.04]">
                          <img src={sample.src} alt="" className="h-7 w-7 rounded-lg object-cover" />
                          <Plus className="h-3 w-3 text-muted" aria-hidden="true" />
                          {sample.name}
                        </button>
                      ))}
                    </div>

                    {media.length === 0 ? (
                      <div className="mt-5 rounded-2xl border border-dashed border-line px-4 py-8 text-center">
                        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-300"><Clapperboard className="h-5 w-5" aria-hidden="true" /></span>
                        <p className="mt-3 text-sm font-bold text-ink">Your timeline is empty</p>
                        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">Add images or video clips above. You can still preview and save the Reel without media.</p>
                      </div>
                    ) : (
                      <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        {media.map((item, index) => {
                          const thumbSrc = item.kind === 'image' ? item.src : imageMedia[index % Math.max(1, imageMedia.length)]?.src ?? null;
                          return (
                            <div key={item.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface2/40 p-2.5">
                              <div className="relative h-[58px] w-[46px] shrink-0 overflow-hidden rounded-xl bg-ink text-white">
                                {thumbSrc ? <img src={thumbSrc} alt="" className="h-full w-full object-cover" /> : <div className="h-full w-full" style={{ background: coverGradient }} />}
                                <span className="absolute inset-0 flex items-center justify-center">
                                  {item.kind === 'video' ? <Video className="h-4 w-4 drop-shadow" aria-hidden="true" /> : <ImageIcon className="h-4 w-4 opacity-0" aria-hidden="true" />}
                                </span>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[12.5px] font-bold text-ink">{item.name}</div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                                  {item.kind === 'video' ? 'Video clip' : 'Image'} · Scene {index + 1}
                                </div>
                                {item.kind === 'video' && (
                                  <div className="mt-0.5 text-[10.5px] text-muted">
                                    {item.src || item.assetId ? `Used in MP4 export · sound ${reelAudio.keepClipAudio ? 'kept' : 'muted'}` : 'Placeholder: sign in to the Luma API to upload clips'}
                                  </div>
                                )}
                              </div>
                              <button type="button" onClick={() => removeMedia(item.id)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-rose-500/10 hover:text-rose-600" aria-label={`Remove ${item.name}`}>
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <p className="help">Images are resized and saved in this browser. With the Luma API, video clips (MP4, MOV or WebM, up to 100 MB) are uploaded and used in the MP4 export, trimmed to each scene. Add a voiceover, music, clip sound or subtitles in the Sound and Subtitles sections below; without them the Reel exports silent.</p>
                  </section>

                  <section className="card p-5 sm:p-6" aria-label="Timeline preview">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[15px] font-bold text-ink">Timeline preview</h2>
                        <p className="mt-0.5 text-xs text-muted">Scene lengths add up to your selected {duration}-second format.</p>
                      </div>
                      <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[10.5px] font-bold text-muted">{totalDuration}s total</span>
                    </div>

                    <div className="flex gap-1.5 overflow-x-auto pb-1">
                      {scenes.map((scene, index) => {
                        const bg = imageMedia.length > 0 ? imageMedia[index % imageMedia.length]?.src ?? null : null;
                        return (
                          <div key={scene.id} className="relative min-w-[92px] overflow-hidden rounded-xl p-2.5 text-white ring-1 ring-black/5" style={{ flexGrow: scene.duration, flexBasis: 0, minHeight: 96, background: coverGradient }}>
                            {bg && <img src={bg} alt="" className="absolute inset-0 h-full w-full object-cover opacity-75" />}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" aria-hidden="true" />
                            <div className="relative z-10 flex h-full flex-col justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/75">Scene {index + 1}</span>
                              <div>
                                <div className="line-clamp-1 text-[11.5px] font-bold">{scene.label}</div>
                                <div className="mt-0.5 flex items-center gap-1 text-[10px] text-white/75"><Clock className="h-2.5 w-2.5" aria-hidden="true" />{scene.duration}s</div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {audioAvailable && scenes.length > 0 && (
                      <ReelAudioTimeline scenes={scenes} clipScenes={sceneClips} reelSeconds={totalDuration} audio={reelAudio} playhead={playhead} />
                    )}

                    <div className="mt-5">
                      <span className="label">Cover backdrop</span>
                      <div className="flex flex-wrap gap-2.5">
                        {REEL_COVER_GRADIENTS.map((gradient) => (
                          <button key={gradient.name} type="button" onClick={() => setCoverGradient(gradient.value)} title={gradient.name} aria-label={`Cover backdrop: ${gradient.name}`} aria-pressed={coverGradient === gradient.value} className={cn('h-10 w-10 rounded-xl border border-black/5 transition hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25', coverGradient === gradient.value && 'ring-2 ring-brand-500 ring-offset-2 ring-offset-surface')} style={{ background: gradient.value }}>
                            {coverGradient === gradient.value && <Check className="mx-auto h-4 w-4 text-white drop-shadow" aria-hidden="true" />}
                          </button>
                        ))}
                      </div>
                      <p className="help">Used behind scenes that do not have an image.</p>
                    </div>
                  </section>

                  {audioAvailable ? (
                    audioStatus ? (
                      <>
                        <ReelAudioPanel
                          status={audioStatus}
                          settings={reelAudio}
                          onChange={setReelAudio}
                          sceneScript={scriptFromScenes(scenes)}
                          reelSeconds={totalDuration}
                          businessId={business?.id ?? null}
                          hasClips={sceneClips.some(Boolean)}
                          onCredits={(credits) => setAudioStatus((s) => (s ? { ...s, credits } : s))}
                          onToast={toast}
                          onPlayhead={setPlayhead}
                        />
                        <ReelSubtitlePanel
                          status={audioStatus}
                          audio={reelAudio}
                          onChange={(subtitles) => setReelAudio({ ...reelAudio, subtitles })}
                          script={scriptFromScenes(scenes)}
                          reelSeconds={totalDuration}
                          businessId={business?.id ?? null}
                          sources={transcriptionSources}
                          onCredits={(credits) => setAudioStatus((s) => (s ? { ...s, credits } : s))}
                          onToast={toast}
                        />
                      </>
                    ) : (
                      <section className="card p-5 text-sm text-muted" aria-label="Sound">
                        {audioStatusError ? <span role="alert" className="text-rose-600">{audioStatusError}</span> : 'Loading sound options…'}
                      </section>
                    )
                  ) : (
                    <section className="card p-5 text-sm text-muted" aria-label="Sound">
                      Voiceovers, music and subtitles need the Luma API. Sign in with the server to add sound; demo Reels export silent.
                    </section>
                  )}

                  <div className="flex flex-col-reverse items-stretch justify-between gap-2 sm:flex-row sm:items-center">
                    <Button variant="secondary" onClick={() => setStep(2)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to script</Button>
                    <Button size="lg" onClick={() => setStep(4)}>Continue to preview <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
                  </div>
                </div>
              )}

              {/* STEP 4 */}
              {step === 4 && (
                <div className="space-y-5">
                  <section className="card p-5 sm:p-6" aria-label="Review and save Reel">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="eyebrow">Step 4 of 4</span>
                        <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-ink">Your Reel is ready to save</h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-muted">Play the preview, tidy the title, then keep it as a draft, schedule it or mark it as published.</p>
                      </div>
                      {savedStatus ? <StatusBadge status={savedStatus} /> : <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11px] font-bold text-muted">Not saved yet</span>}
                    </div>

                    <div className="mt-5">
                      <label htmlFor="reel-title" className="label">Reel title</label>
                      <input id="reel-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} className="input" placeholder="Give your Reel a clear title" />
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {[
                        { label: 'Business', value: business.name },
                        { label: 'Category', value: category },
                        { label: 'Style', value: `${style} · ${STYLE_HINTS[style].split(',')[0].toLowerCase()}` },
                        { label: 'Length', value: `${duration}s · ${scenes.length} scenes` },
                        { label: 'Media', value: `${media.length} item${media.length === 1 ? '' : 's'} · ${imageMedia.length} image${imageMedia.length === 1 ? '' : 's'}` },
                        { label: 'Hashtags', value: `${hashtags.length} selected` },
                        ...(audioAvailable ? [{ label: 'Sound', value: soundSummary }] : []),
                      ].map((row) => (
                        <div key={row.label} className="rounded-xl border border-line bg-surface2/40 px-3.5 py-3">
                          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{row.label}</div>
                          <div className="mt-1 truncate text-[13px] font-semibold text-ink">{row.value}</div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 rounded-2xl border border-line bg-surface2/50 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Opening hook</span>
                        <button type="button" onClick={() => void copyText(caption, 'Caption')} className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-600 hover:underline dark:text-brand-300"><Copy className="h-3 w-3" aria-hidden="true" />Copy caption</button>
                      </div>
                      <p className="mt-1.5 text-[14px] font-bold leading-snug text-ink">{hook}</p>
                      <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-muted">{caption}</p>
                      <p className="mt-3 text-[11px] font-semibold text-muted">Audio mood: {music || 'Not set'} · CTA: {cta || 'Not set'}</p>
                    </div>

                    {authMode === 'api' && dataMode === 'real' && (
                      <DestinationPicker businessId={business.id} value={destinations} onChange={setDestinations} disabled={publishing} className="mt-4" />
                    )}

                    <div className="mt-5 flex flex-wrap gap-2">
                      <Button onClick={() => setPublishOpen(true)} loading={publishing} disabled={publishing}>
                        {!publishing && <Rocket className="h-4 w-4" aria-hidden="true" />}
                        {publishing
                          ? 'Publishing…'
                          : authMode === 'api' && dataMode === 'real'
                            ? destinations.instagram && destinations.facebookPageIds.length > 0
                              ? 'Publish Reel to Instagram + Facebook'
                              : destinations.facebookPageIds.length > 0
                                ? 'Publish Reel to Facebook'
                                : 'Publish Reel to Instagram'
                            : 'Mark as Published'}
                      </Button>
                      <Button variant="secondary" onClick={() => setScheduleOpen(true)}><CalendarClock className="h-4 w-4" aria-hidden="true" />Schedule Reel</Button>
                      <Button variant="secondary" onClick={saveDraft}><Save className="h-4 w-4" aria-hidden="true" />Save as Draft</Button>
                      <Button variant="ghost" onClick={() => setPreviewOpen(true)}><Eye className="h-4 w-4" aria-hidden="true" />Preview Reel</Button>
                      <Button variant="secondary" onClick={() => void handleExportMp4()} loading={exporting} disabled={exporting || scenes.length === 0}><Download className="h-4 w-4" aria-hidden="true" />Export MP4</Button>
                    </div>
                    {authMode === 'api' && (
                      <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-muted">
                        <input type="checkbox" checked={saveReelToLibrary} onChange={(e) => setSaveReelToLibrary(e.target.checked)} className="h-4 w-4 accent-[#6d4aff]" />
                        Also save exported MP4s to my Media Library
                      </label>
                    )}
                    {exportUrl && (
                      <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm dark:border-emerald-500/30 dark:bg-emerald-500/10">
                        <a href={exportUrl} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 underline dark:text-emerald-300">Download exported MP4</a>
                        <span className="ml-2 text-xs text-emerald-700/80 dark:text-emerald-300/80">(1080×1920, H.264{soundSummary === 'Silent' ? ', silent' : ', AAC sound'})</span>
                        {exportCredits.length > 0 && (
                          <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-200">Add this credit to your caption: {exportCredits.join('; ')}</p>
                        )}
                      </div>
                    )}
                    <p className="help">
                      {authMode === 'api' && dataMode === 'real'
                        ? 'Exports a 1080×1920 MP4 (if not already exported), uploads via Cloudflare R2, and publishes live to Instagram Reels.'
                        : 'Demo mode: publishing is simulated. Use Export MP4 to create a real 1080×1920 video from your storyboard scenes.'}
                    </p>
                  </section>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button variant="secondary" onClick={() => setStep(quickFlow ? 2 : 3)}><ArrowLeft className="h-4 w-4" aria-hidden="true" />{quickFlow ? 'Back to your Reel' : 'Back to media'}</Button>
                    <button type="button" onClick={() => setStep(2)} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-white/5">Edit script</button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <aside className="min-w-0 xl:sticky xl:top-[96px] xl:self-start">
          {quickScreen ? null : showPlayerAside ? (
            <div>
              <div className="mb-3 flex items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />Live Reel preview
                </span>
                <span className="text-[11px] font-medium text-muted">9:16 · {duration}s</span>
              </div>
              <ReelPlayer reel={previewReel} business={business} className="max-w-[292px]" />
              <p className="mx-auto mt-3 max-w-[292px] text-center text-xs leading-relaxed text-muted">Press play to step through the scenes. This is a simulated preview — no AI video is generated.</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="border-b border-line bg-gradient-to-br from-[#221750] via-[#4a2bb8] to-[#7a54ff] p-5 text-white">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Clapperboard className="h-4.5 w-4.5" style={{ width: 18, height: 18 }} aria-hidden="true" /></span>
                <h3 className="mt-3 text-base font-bold">From one idea to a full Reel plan</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-white/70">Get a filmable script in seconds. Then add your clips and preview it in 9:16.</p>
              </div>
              <div className="space-y-3.5 p-5">
                {[
                  { icon: Zap, title: '4 opening hooks', text: 'Pick the first line that stops the scroll.' },
                  { icon: Clapperboard, title: 'Scene-by-scene storyboard', text: 'Timed beats with on-screen text and visuals.' },
                  { icon: FileText, title: 'Voiceover + caption', text: 'A full script, caption and hashtags to edit.' },
                  { icon: Film, title: 'Timeline preview', text: 'Add images or clips and play the storyboard.' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                      <div>
                        <div className="text-[13px] font-bold text-ink">{item.title}</div>
                        <div className="mt-0.5 text-xs leading-relaxed text-muted">{item.text}</div>
                      </div>
                    </div>
                  );
                })}
                <div className="mt-2 rounded-xl bg-surface2 px-3.5 py-3 text-[11.5px] leading-relaxed text-muted">
                  Written in a <span className="font-semibold text-ink">{style.toLowerCase()}</span> style for <span className="font-semibold text-ink">{business.targetAudience.toLowerCase()}</span> in {business.location}.
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Reel preview" description="A simulated 9:16 preview of your storyboard. No real video is generated." size="lg" footer={<><Button variant="secondary" onClick={() => setPreviewOpen(false)}>Close</Button><Button onClick={() => { setPreviewOpen(false); setStep(3); }}><Clapperboard className="h-4 w-4" aria-hidden="true" />Edit media</Button></>}>
        <ReelPlayer reel={previewReel} business={business} autoPlay className="max-w-[300px]" />
      </Modal>

      <ScheduleModal open={scheduleOpen} onClose={() => setScheduleOpen(false)} onConfirm={handleScheduleConfirm} title="Schedule Reel" description="Pick a date and time for this Reel in your content calendar." initialDate={scheduledAt} confirmLabel={savedStatus === 'scheduled' ? 'Update schedule' : 'Schedule Reel'} />

      <ConfirmDialog
        open={publishOpen}
        onClose={() => !publishing && setPublishOpen(false)}
        onConfirm={() => void handlePublish()}
        loading={publishing}
        title={authMode === 'api' && dataMode === 'real' ? 'Publish this Reel to the selected accounts?' : 'Mark this Reel as published?'}
        description={
          authMode === 'api' && dataMode === 'real'
            ? 'Luma exports the MP4 (if needed), uploads it to Cloudflare R2 when required, and publishes to each selected destination: Instagram Reels and/or Facebook Page Reels. A destination only counts as published when Meta confirms it.'
            : 'This is a simulation. Luma will mark the Reel as published and add it to your Content Library. Nothing will be sent to Instagram or Facebook.'
        }
        confirmLabel={publishing ? 'Publishing Reel…' : authMode === 'api' && dataMode === 'real' ? 'Publish Reel live' : 'Mark as published'}
        tone="primary"
      />

      <ConfirmDialog open={resetOpen} onClose={() => setResetOpen(false)} onConfirm={resetAll} title="Start over with a new Reel?" description="This clears the current Reel from the editor. Items already saved in your Content Library stay there." confirmLabel="Start over" cancelLabel="Keep editing" />

      {authMode === 'api' && (
        <MediaPicker
          open={libraryOpen}
          onClose={() => setLibraryOpen(false)}
          kinds={['video', 'image', 'design']}
          title="Add a clip or image from your Media Library"
          businessId={business?.id}
          onPick={(asset) => void addLibraryMedia(asset)}
        />
      )}
      <StockPhotoPicker
        open={stockOpen}
        onClose={() => setStockOpen(false)}
        initialQuery={topic.trim().split(/\s+/).slice(0, 3).join(' ') || business.category || 'fashion'}
        onSelect={(item) => {
          if (media.length >= MAX_MEDIA) {
            toast(`You can add up to ${MAX_MEDIA} clips and images to one Reel.`, 'info');
            return;
          }
          setMedia((previous) => [
            ...previous,
            { id: uid('media'), name: item.alt || `${item.source} photo`, kind: 'image', src: item.url },
          ]);
          toast(`Added stock photo from ${item.source} to your timeline.`, 'success');
        }}
      />
    </div>
  );
}
