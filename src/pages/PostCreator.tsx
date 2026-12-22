import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  Hash,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  MessageSquare,
  Palette,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { ScheduleModal } from '@/components/ui/ScheduleModal';
import { Select } from '@/components/ui/Select';
import { StockPhotoPicker } from '@/components/ui/StockPhotoPicker';
import { StatusBadge } from '@/components/ui/Badge';
import { InstagramPreviewCard } from '@/components/creative/InstagramPreviewCard';
import { QuickBrief } from '@/components/creative/QuickBrief';
import { QuickResult } from '@/components/creative/QuickResult';
import { QUICK_CHIPS, buildLooks, parseOffer, photoTone, type QuickChipId, type QuickLook } from '@/lib/quickPost';
import { FormatGrid, OfferingPicker, PhotoFeedback, type PhotoResult } from '@/components/creative/BriefPicker';
import { POST_REFINE_OPTIONS, RefinePanel, approvedCaptionCount } from '@/components/creative/RefinePanel';
import { useOfferings, usePlaybooks } from '@/hooks/useBriefOptions';
import { findPostType, offeringKey, offeringNeedFor } from '@/lib/playbooks';
import {
  AUDIENCES,
  CATEGORIES,
  DEFAULT_DESIGN,
  DESIGN_BACKGROUNDS,
  DESIGN_FONTS,
  OBJECTIVES,
  POST_FORMATS,
  POST_TEMPLATES,
  SAMPLE_IMAGES,
  STATUS_META,
  TONES,
  sampleTopicForBusiness,
} from '@/lib/constants';
import {
  cn,
  copyToClipboard,
  errorMessage,
  formatDateShort,
  formatDateTime,
  readImageAsDataUrl,
  truncate,
  uid,
} from '@/lib/utils';
import { ai } from '@/services/aiService';
import { publishPostToInstagram } from '@/services/metaApi';
import { publishToFacebook, scheduleFacebookPost } from '@/services/facebookApi';
import { DestinationPicker, type PublishDestinationSelection } from '@/components/social/DestinationPicker';
import { renderPostDesignToJpeg } from '@/lib/renderPostImage';
import { formatProductPrice, loadProductPhotoDataUrl } from '@/lib/productPhoto';
import { useAppStore } from '@/store/useAppStore';
import type { ContentPost, ContentStatus, DesignFont, GeneratedPostCopy, Objective, OfferingRef, PostDesign, PostTemplateId, TextAlign, Tone } from '@/types';

const MODE_KEY = 'luma.postcreator.mode';

interface QuickOverride {
  topic: string;
  category: string;
  objective: Objective;
  photoDataUrl: string | null;
}

const STEPS = [
  { n: 1, label: 'Post details', icon: FileText },
  { n: 2, label: 'AI copy', icon: Sparkles },
  { n: 3, label: 'Design', icon: Palette },
  { n: 4, label: 'Review & publish', icon: Rocket },
];

function sampleImageForBusiness(category: string): string {
  if (/flor/i.test(category)) return '/samples/bloom.svg';
  if (/cafe|coffee|food|beverage/i.test(category)) return '/samples/cedar.svg';
  if (/fitness|gym|wellness/i.test(category)) return '/samples/nova.svg';
  return '/samples/studio.svg';
}

export function PostCreator() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const draftId = searchParams.get('id');
  const initialTopic = searchParams.get('topic') ?? '';
  const initialCategory = searchParams.get('category') ?? '';

  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const posts = useAppStore((state) => state.posts);
  const reels = useAppStore((state) => state.reels);
  const settings = useAppStore((state) => state.settings);
  const savePost = useAppStore((state) => state.savePost);
  const spendCredit = useAppStore((state) => state.spendCredit);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const aiStatus = useAppStore((state) => state.aiStatus);
  const setActiveBusiness = useAppStore((state) => state.setActiveBusiness);
  const toast = useAppStore((state) => state.toast);

  const initialPost = draftId ? posts.find((post) => post.id === draftId) ?? null : null;
  const fallbackBusiness = businesses.find((item) => item.id === activeBusinessId) ?? businesses[0];

  const [businessId, setBusinessId] = useState(initialPost?.businessId ?? activeBusinessId);
  const [category, setCategory] = useState(initialPost?.category ?? (initialCategory || CATEGORIES[0]));
  const [topic, setTopic] = useState(initialPost?.topic ?? initialTopic);
  const [audience, setAudience] = useState(initialPost?.audience ?? fallbackBusiness?.targetAudience ?? AUDIENCES[0]);
  const [tone, setTone] = useState<Tone>(initialPost?.tone ?? settings.brand.defaultTone);
  const [objective, setObjective] = useState<Objective>(initialPost?.objective ?? settings.brand.defaultObjective);
  const [playbookChoice, setPlaybookChoice] = useState(initialPost?.playbookId ?? '');
  const [postTypeId, setPostTypeId] = useState(initialPost?.postTypeId ?? '');
  const [offeringSel, setOfferingSel] = useState<string | null>(
    initialPost?.offering ? offeringKey(initialPost.offering.source, initialPost.offering.id) : null,
  );
  const [offeringError, setOfferingError] = useState('');
  const [tip, setTip] = useState('');
  const [usePhoto, setUsePhoto] = useState(true);
  const [photoResult, setPhotoResult] = useState<PhotoResult | null>(null);

  const [captions, setCaptions] = useState<string[]>(initialPost ? [initialPost.caption] : []);
  const [hashtagPool, setHashtagPool] = useState<string[]>(initialPost?.hashtags ?? []);
  const [hashtags, setHashtags] = useState<string[]>(initialPost?.hashtags ?? []);
  const [ideas, setIdeas] = useState<string[]>([]);
  const [headlines, setHeadlines] = useState<string[]>(initialPost ? [initialPost.headline] : []);
  const [ctas, setCtas] = useState<string[]>(initialPost ? [initialPost.cta] : []);
  const [badges, setBadges] = useState<string[]>([]);

  // Quick post: a photo, a purpose and a line of text instead of the long form.
  const [mode, setMode] = useState<'quick' | 'advanced'>(() => {
    if (initialPost) return 'advanced';
    try {
      return window.localStorage.getItem(MODE_KEY) === 'advanced' ? 'advanced' : 'quick';
    } catch {
      return 'quick';
    }
  });
  const [quickMore, setQuickMore] = useState(false);
  const [quickChip, setQuickChip] = useState<QuickChipId>('new');
  const [quickText, setQuickText] = useState('');
  const [quickOffer, setQuickOffer] = useState('');
  const [quickPhoto, setQuickPhoto] = useState<string | null>(null);
  const [quickError, setQuickError] = useState('');
  const [looks, setLooks] = useState<QuickLook[]>([]);
  const [lookId, setLookId] = useState('');
  const [selectedCaption, setSelectedCaption] = useState(0);
  const [selectedHeadline, setSelectedHeadline] = useState(0);
  const [selectedCta, setSelectedCta] = useState(0);

  const [design, setDesign] = useState<PostDesign>(initialPost ? { ...initialPost.design } : { ...DEFAULT_DESIGN });
  const [hasCopy, setHasCopy] = useState(Boolean(initialPost));
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(initialPost ? 4 : 1);
  const [generating, setGenerating] = useState(false);
  const [topicError, setTopicError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(initialPost?.id ?? null);
  const [savedStatus, setSavedStatus] = useState<ContentStatus | null>(initialPost?.status ?? null);
  const [scheduledAt, setScheduledAt] = useState<string | null>(initialPost?.scheduledAt ?? null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [destinations, setDestinations] = useState<PublishDestinationSelection>({ instagram: true, facebookPageIds: [] });
  const [resetOpen, setResetOpen] = useState(false);
  const [stockOpen, setStockOpen] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const designFileRef = useRef<HTMLInputElement>(null);

  const business = businesses.find((item) => item.id === businessId) ?? businesses[0];
  const { playbooks, suggestedId, loading: playbooksLoading } = usePlaybooks(business?.id);
  const { offerings, loading: offeringsLoading } = useOfferings(business?.id);

  const resetBrief = () => {
    setPlaybookChoice('');
    setPostTypeId('');
    setOfferingSel(null);
    setOfferingError('');
  };

  // Keep selected business & default audience in sync with the top-bar switcher for new posts.
  useEffect(() => {
    if (editingId || !activeBusinessId || activeBusinessId === businessId) return;
    const next = businesses.find((item) => item.id === activeBusinessId);
    if (!next) return;
    setBusinessId(next.id);
    resetBrief();
    if (next.targetAudience) setAudience(next.targetAudience);
  }, [activeBusinessId, businesses, businessId, editingId]);

  if (!business) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Create one in My Business.</div>;
  }

  const currentCaption = captions[selectedCaption] ?? captions[0] ?? '';
  const currentHeadline = headlines[selectedHeadline] ?? headlines[0] ?? '';
  const currentCta = ctas[selectedCta] ?? ctas[0] ?? '';
  const quickFlow = mode === 'quick' && !editingId;
  const quickBriefScreen = quickFlow && step === 1;
  const quickResultScreen = quickFlow && step === 2 && !quickMore;
  const quickScreen = quickBriefScreen || quickResultScreen;
  const showPreviewAside = step !== 1 && (hasCopy || captions.length > 0);
  const credits = settings.ai.credits;
  const aiNotConfigured = authMode === 'api' && dataMode === 'real' && aiStatus !== null && !aiStatus.configured;

  const playbook = playbooks.find((item) => item.id === (playbookChoice || suggestedId)) ?? playbooks[0];
  const postType = findPostType(playbook, postTypeId);
  const offeringNeed = offeringNeedFor(postType);
  const selectedOffering =
    offeringNeed === 'none' ? null : offerings.find((item) => offeringKey(item.source, item.id) === offeringSel) ?? null;
  const hasStructure = Boolean(postType || selectedOffering);

  const savedOfferingRef = (): OfferingRef | null => {
    if (selectedOffering) return { source: selectedOffering.source, id: selectedOffering.id, name: selectedOffering.name };
    // Products may still be loading: keep the draft's product rather than dropping it.
    const previous = initialPost?.offering;
    return previous && offeringNeed !== 'none' && offeringKey(previous.source, previous.id) === offeringSel ? previous : null;
  };

  const handleBusinessChange = (id: string) => {
    setBusinessId(id);
    setActiveBusiness(id);
    resetBrief();
    const next = businesses.find((item) => item.id === id);
    if (next) setAudience(next.targetAudience);
  };

  const voiceEnabled = settings.ai.brandVoice !== false;
  const voiceCount = approvedCaptionCount(business.id, [...posts, ...reels]);

  /** The version the owner is looking at, so a refine changes it instead of starting over. */
  const currentVersionText = () =>
    [
      `Caption: ${currentCaption}`,
      currentHeadline && `Headline: ${currentHeadline}`,
      currentCta && `Call to action: ${currentCta}`,
    ].filter(Boolean).join('\n').slice(0, 3500);

  const handleGenerate = async (isRegenerate = false, feedback?: string, override?: QuickOverride) => {
    if (generating) return;
    const clean = (override?.topic ?? topic).trim();
    if (offeringNeed === 'required' && !selectedOffering) {
      setOfferingError(`Pick the product for this ${postType?.name.toLowerCase() ?? 'post'}.`);
      setStep(1);
      return;
    }
    if (!hasStructure && !clean) {
      setTopicError('Pick a post type or a product, or describe what you want to post about.');
      setStep(1);
      return;
    }
    if (!hasStructure && clean.length < 10) {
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
    setOfferingError('');
    setGenerating(true);
    setStep(2);
    setMaxStep((previous) => Math.max(previous, 2));
    try {
      const result = await ai.generatePostCopy({
        business,
        category: override?.category ?? category,
        topic: clean,
        audience,
        tone,
        objective: override?.objective ?? objective,
        hashtagCount: settings.brand.hashtagCount,
        emojiUsage: settings.ai.emojiUsage,
        playbookId: playbook?.id,
        postTypeId: postType?.id,
        offering: selectedOffering,
        feedback,
        previousVersion: feedback && currentCaption ? currentVersionText() : undefined,
        useBrandVoice: voiceEnabled,
        usePhoto,
        photoDataUrl: override?.photoDataUrl ?? undefined,
      });
      setCaptions(result.captions);
      setTip(result.tip ?? '');
      setPhotoResult({
        requested: Boolean(selectedOffering?.imageUrl) && usePhoto && authMode === 'api' && dataMode === 'real',
        used: Boolean(result.usedPhoto),
        note: result.photoNote ?? '',
      });
      setHashtagPool(result.hashtags);
      setHashtags(result.hashtags);
      setIdeas(result.ideas);
      setHeadlines(result.headlines);
      setCtas(result.ctas);
      setSelectedCaption(0);
      setSelectedHeadline(0);
      setSelectedCta(0);
      setBadges(result.badges ?? []);
      if (quickFlow) {
        await prepareLooks(result, override);
      } else {
        setDesign((previous) => ({
          ...previous,
          overlayTitle: result.headlines[0] ?? '',
          overlayBody: truncate(result.captions[0] ?? '', 125),
          overlayCta: result.ctas[0] ?? '',
          overlayBadge: result.badges?.[0] ?? previous.overlayBadge ?? '',
          overlayPrice: selectedOffering ? formatProductPrice(selectedOffering.price, selectedOffering.currency) : previous.overlayPrice ?? '',
        }));
        if (selectedOffering?.imageUrl && !design.uploadImage) void applyProductPhoto(selectedOffering.imageUrl, true);
      }
      setHasCopy(true);
      setMaxStep(4);
      toast(
        feedback
          ? 'Copy updated with your change. Pick your favourites.'
          : isRegenerate
            ? 'Fresh copy generated. Pick your new favourites.'
            : 'AI copy generated. Pick your favourites and shape the design.',
        'success',
      );
    } catch (error) {
      toast(errorMessage(error) || 'Could not generate copy. Please try again.', 'error');
      // A failed refine keeps the owner on their existing copy.
      setStep(feedback && hasCopy ? 2 : 1);
    } finally {
      setGenerating(false);
    }
  };

  const selectCaption = (index: number) => {
    setSelectedCaption(index);
    setDesign((previous) => ({ ...previous, overlayBody: truncate(captions[index] ?? '', 125) }));
  };
  const selectHeadline = (index: number) => {
    setSelectedHeadline(index);
    setDesign((previous) => ({ ...previous, overlayTitle: headlines[index] ?? '' }));
  };
  const selectCta = (index: number) => {
    setSelectedCta(index);
    setDesign((previous) => ({ ...previous, overlayCta: ctas[index] ?? '' }));
  };

  const copyText = async (text: string, label: string) => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    toast(ok ? `${label} copied to your clipboard.` : 'Could not copy. Select the text and copy it manually.', ok ? 'success' : 'error');
  };

  const toggleHashtag = (tag: string) => {
    setHashtags((previous) => (previous.includes(tag) ? previous.filter((item) => item !== tag) : [...previous, tag]));
  };

  const useIdeaAsTopic = (idea: string) => {
    setTopic(idea);
    setTopicError('');
    setStep(1);
    toast('Idea moved to your topic. Generate again to refresh the copy.', 'info');
  };

  /** Builds four finished looks from the generated copy, the photo and the owner's offer text. */
  const prepareLooks = async (result: GeneratedPostCopy, override?: QuickOverride) => {
    let photo: string | null = override?.photoDataUrl ?? null;
    if (!photo && selectedOffering?.imageUrl) {
      try {
        photo = await loadProductPhotoDataUrl(selectedOffering.imageUrl);
      } catch {
        toast('Your product photo could not be placed in the design, so the post uses a plain background.', 'info');
      }
    }
    const tone = photo ? await photoTone(photo) : null;
    const offer = parseOffer(quickOffer);
    const productPrice = selectedOffering ? formatProductPrice(selectedOffering.price, selectedOffering.currency) : '';
    const built = buildLooks(tone, Boolean(photo), business);
    setLooks(built);
    setLookId(built[0].id);
    setDesign((previous) => ({
      ...DEFAULT_DESIGN,
      format: previous.format,
      ...built[0].patch,
      uploadImage: photo,
      overlayTitle: result.headlines[0] ?? '',
      overlayBody: truncate(result.captions[0] ?? '', 125),
      overlayCta: result.ctas[0] ?? '',
      overlayBadge: offer.badge || (result.badges?.[0] ?? ''),
      overlayPrice: offer.price || productPrice,
    }));
  };

  const handleQuickGenerate = async () => {
    if (generating) return;
    const text = quickText.trim();
    if (!quickPhoto && !selectedOffering) {
      setQuickError('Choose one of your products or upload a photo first.');
      return;
    }
    if (!selectedOffering && text.length < 10) {
      setQuickError('Add a few words about it, for example "Men\'s black steel watch".');
      return;
    }
    setQuickError('');
    setQuickMore(false);
    const chip = QUICK_CHIPS.find((item) => item.id === quickChip) ?? QUICK_CHIPS[0];
    const offerText = quickOffer.trim();
    const composed = [chip.topic, text, offerText && `Offer or price: ${offerText}`].filter(Boolean).join('. ').slice(0, 300);
    await handleGenerate(false, undefined, { topic: composed, category: chip.category, objective: chip.objective, photoDataUrl: quickPhoto });
  };

  const selectLook = (look: QuickLook) => {
    setLookId(look.id);
    setDesign((previous) => ({ ...previous, ...look.patch }));
  };

  const editQuickCaption = (value: string) => {
    setCaptions((previous) => previous.map((item, index) => (index === selectedCaption ? value : item)));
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

  const updateDesign = <K extends keyof PostDesign>(key: K, value: PostDesign[K]) => {
    setDesign((previous) => ({ ...previous, [key]: value }));
  };

  const selectTemplate = (templateId: PostTemplateId) => {
    setDesign((previous) => ({
      ...previous,
      templateId,
      sampleImage: null,
    }));
  };

  const selectBackground = (background: string, textColor: string) => {
    setDesign((previous) =>
      previous.templateId === 'showcase'
        ? { ...previous, background, textColor }
        : { ...previous, background, textColor, sampleImage: null, uploadImage: null },
    );
  };

  /** Puts the selected product's own photo into the design, in the Product showcase layout. */
  const applyProductPhoto = async (url: string, quiet = false) => {
    setUploadBusy(true);
    try {
      const dataUrl = await loadProductPhotoDataUrl(url);
      setDesign((previous) => ({ ...previous, uploadImage: dataUrl, sampleImage: null, templateId: 'showcase' }));
      if (!quiet) toast('Your product photo is now in the design.', 'success');
    } catch (error) {
      toast(quiet ? 'Could not place the product photo in the design. You can upload it in the design step.' : errorMessage(error), quiet ? 'info' : 'error');
    } finally {
      setUploadBusy(false);
    }
  };

  const selectSampleImage = (src: string) => {
    setDesign((previous) => ({ ...previous, sampleImage: src, uploadImage: null }));
  };

  const handleDesignUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadBusy(true);
    try {
      const dataUrl = await readImageAsDataUrl(file, 1000, 0.78);
      setDesign((previous) => ({ ...previous, uploadImage: dataUrl, sampleImage: null }));
      toast('Image added to your creative.', 'success');
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setUploadBusy(false);
      if (designFileRef.current) designFileRef.current.value = '';
    }
  };

  const applyAiCopyToDesign = () => {
    setDesign((previous) => ({
      ...previous,
      overlayTitle: currentHeadline,
      overlayBody: truncate(currentCaption, 125),
      overlayCta: currentCta,
    }));
    toast('The design now uses your selected AI copy.', 'success');
  };

  const persistPost = (overrides: Partial<ContentPost>): ContentPost | null => {
    const now = new Date().toISOString();
    const saved = editingId ? posts.find((post) => post.id === editingId) : null;
    const post: ContentPost = {
      id: editingId ?? uid('post'),
      type: 'post',
      businessId: business.id,
      title: truncate(currentHeadline || topic.trim() || selectedOffering?.name || 'Untitled post', 60),
      topic: topic.trim(),
      category,
      audience,
      tone,
      objective,
      caption: currentCaption,
      hashtags: [...hashtags],
      headline: currentHeadline,
      cta: currentCta,
      design: { ...design },
      playbookId: playbook?.id,
      postTypeId: postType?.id,
      offering: savedOfferingRef(),
      status: 'draft',
      scheduledAt: null,
      publishedAt: null,
      createdAt: saved?.createdAt ?? now,
      updatedAt: now,
      ...overrides,
    };
    if (!savePost(post)) return null;
    setEditingId(post.id);
    return post;
  };

  const saveDraft = () => {
    if (!hasCopy) {
      toast('Generate copy first, then save your draft.', 'info');
      setStep(1);
      return;
    }
    const post = persistPost({ status: 'draft', scheduledAt: null, publishedAt: null });
    if (post) {
      setSavedStatus('draft');
      setScheduledAt(null);
      toast('Draft saved to your Content Library.', 'success');
      navigate('/library');
    }
  };

  const handleScheduleConfirm = (iso: string) => {
    const post = persistPost({ status: 'scheduled', scheduledAt: iso, publishedAt: null });
    if (post) {
      setSavedStatus('scheduled');
      setScheduledAt(iso);
      setScheduleOpen(false);
      toast(`Post scheduled for ${formatDateTime(iso)}.`, 'success');

      // Also schedule on the selected Facebook Pages (backend worker publishes them).
      const isRealPublish = authMode === 'api' && dataMode === 'real';
      const fbPageIds = destinations.facebookPageIds;
      if (isRealPublish && fbPageIds.length > 0) {
        const fullCaption = hashtags.length > 0 ? `${currentCaption}\n\n${hashtags.join(' ')}` : currentCaption;
        const key = uid('fb-sched');
        void (async () => {
          try {
            let image: string | null = null;
            try {
              image = await renderPostDesignToJpeg(design, business);
            } catch {
              image = design.uploadImage?.trim() ?? null;
            }
            const res = await scheduleFacebookPost({
              businessId: business.id,
              accountIds: fbPageIds,
              contentType: image ? 'image' : 'text',
              message: fullCaption,
              mediaUrls: image ? [image] : [],
              scheduledAtUtc: iso,
              idempotencyKey: key,
            });
            if (res.schedules.length > 0) {
              toast(`Scheduled on ${res.schedules.length} Facebook Page${res.schedules.length === 1 ? '' : 's'} for ${formatDateTime(iso)}.`, 'success');
            }
            if (res.errors.length > 0) toast(res.errors.join(' '), 'error');
          } catch (err) {
            toast(`Facebook schedule failed: ${errorMessage(err) || 'try again.'}`, 'error');
          }
        })();
      }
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
      const fullCaption = hashtags.length > 0 ? `${currentCaption}\n\n${hashtags.join(' ')}` : currentCaption;
      setPublishing(true);
      try {
        // Render the exact designed graphic (with uploaded photo if present) to a 1080px JPEG.
        let imageToPublish: string;
        try {
          imageToPublish = await renderPostDesignToJpeg(design, business);
        } catch {
          if (design.uploadImage?.trim()) {
            imageToPublish = design.uploadImage.trim();
          } else {
            throw new Error('Could not render post design to an image.');
          }
        }

        const failures: string[] = [];
        let instagramPublished = false;
        let facebookPublished = 0;
        const idempotencyKey = uid('fb-pub');

        if (wantsInstagram) {
          try {
            await publishPostToInstagram(business.id, fullCaption, imageToPublish);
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
              contentType: 'image',
              message: fullCaption,
              mediaUrls: [imageToPublish],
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
        if (anyPublished) {
          const post = persistPost({ status: 'published', publishedAt: new Date().toISOString(), scheduledAt: null });
          if (post) {
            setSavedStatus('published');
            setScheduledAt(null);
          }
        }
        setPublishOpen(false);

        if (failures.length === 0) {
          const parts: string[] = [];
          if (instagramPublished) parts.push('Instagram');
          if (facebookPublished > 0) parts.push(`${facebookPublished} Facebook Page${facebookPublished === 1 ? '' : 's'}`);
          toast(`Post published live to ${parts.join(' and ')}!`, 'success');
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
      } catch (error) {
        setPublishOpen(false);
        toast(errorMessage(error) || 'Could not publish this post.', 'error');
      } finally {
        setPublishing(false);
      }
      return;
    }

    const post = persistPost({ status: 'published', publishedAt: new Date().toISOString(), scheduledAt: null });
    if (post) {
      setPublishOpen(false);
      toast('Post marked as published (simulation only).', 'success');
      navigate('/library');
    }
  };

  const resetAll = () => {
    const active = businesses.find((item) => item.id === activeBusinessId) ?? businesses[0];
    setBusinessId(activeBusinessId);
    setAudience(active?.targetAudience ?? AUDIENCES[0]);
    setCategory(CATEGORIES[0]);
    setTopic('');
    setTone(settings.brand.defaultTone);
    setObjective(settings.brand.defaultObjective);
    setCaptions([]);
    setHashtagPool([]);
    setHashtags([]);
    setIdeas([]);
    setHeadlines([]);
    setCtas([]);
    setSelectedCaption(0);
    setSelectedHeadline(0);
    setSelectedCta(0);
    setDesign({ ...DEFAULT_DESIGN });
    setHasCopy(false);
    setLooks([]);
    setLookId('');
    setQuickText('');
    setQuickOffer('');
    setQuickPhoto(null);
    setQuickError('');
    setQuickMore(false);
    setOfferingSel(null);
    setStep(1);
    setMaxStep(1);
    setTopicError('');
    setEditingId(null);
    setSavedStatus(null);
    setScheduledAt(null);
    setResetOpen(false);
    setPreviewOpen(false);
  };

  const imageActive = Boolean(design.uploadImage || design.sampleImage);
  /** A photo that fills the whole post forces white text; the Product showcase keeps your colours. */
  const photoCovers = imageActive && design.templateId !== 'showcase';
  const selectedTemplate = POST_TEMPLATES.find((template) => template.id === design.templateId);
  const selectedFormat = POST_FORMATS.find((format) => format.id === design.format);

  return (
    <div>
      <PageHeader
        eyebrow="AI Studio"
        icon={Sparkles}
        title="AI Post Creator"
        description="Turn one idea into a caption, hashtags and a designed post — all in one place."
        actions={
          <>
            {savedStatus && editingId && (
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted shadow-soft">
                Editing <StatusBadge status={savedStatus} />
              </span>
            )}
            {mode === 'advanced' && !editingId && (
              <Button variant="ghost" onClick={() => switchMode('quick')}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Quick post
              </Button>
            )}
            <Button variant="secondary" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Start over
            </Button>
          </>
        }
      />

      {draftId && !initialPost && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          We could not find that post, so a new post is open instead.
        </div>
      )}

      {/* Stepper */}
      <div className={cn('mb-5 flex items-center gap-1 overflow-x-auto rounded-2xl border border-line bg-surface p-1.5 shadow-soft sm:gap-1.5', quickScreen && 'hidden')} role="tablist" aria-label="Post creation steps">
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
                active
                  ? 'bg-brand-600 text-white shadow-glow'
                  : unlocked
                    ? 'text-ink hover:bg-ink/[0.045]'
                    : 'cursor-not-allowed text-muted/45',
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

      <div className={cn('grid gap-5', !quickScreen && 'xl:grid-cols-[minmax(0,1fr)_400px]')}>
        <div className="min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              {/* QUICK POST */}
              {quickBriefScreen && (
                <div className="mx-auto w-full max-w-4xl">
                  <QuickBrief
                    offerings={offerings}
                    loading={offeringsLoading}
                    selectedKey={offeringSel}
                    onSelectOffering={(key) => { setOfferingSel(key); setOfferingError(''); setQuickError(''); }}
                    photo={quickPhoto}
                    onPhoto={(value) => { setQuickPhoto(value); setQuickError(''); }}
                    chip={quickChip}
                    onChip={setQuickChip}
                    text={quickText}
                    onText={(value) => { setQuickText(value); setQuickError(''); }}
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
                <div className="mx-auto w-full max-w-3xl">
                  <QuickResult
                    business={business}
                    design={design}
                    looks={looks}
                    lookId={lookId}
                    onSelectLook={selectLook}
                    captions={captions}
                    selectedCaption={selectedCaption}
                    onSelectCaption={setSelectedCaption}
                    onEditCaption={editQuickCaption}
                    hashtags={hashtags}
                    badges={badges}
                    onDesign={updateDesign}
                    generating={generating}
                    credits={credits}
                    onRegenerate={() => void handleQuickGenerate()}
                    onContinue={() => { setStep(4); setMaxStep(4); }}
                    onCustomize={() => { setStep(3); setMaxStep(4); }}
                    onMoreOptions={() => { setQuickMore(true); setMaxStep(4); }}
                    onBack={() => setStep(1)}
                  />
                </div>
              )}

              {/* STEP 1 */}
              {step === 1 && !quickFlow && (
                <section className="card p-5 sm:p-6" aria-label="Post details">
                  <div className="mb-5">
                    <span className="eyebrow">Step 1 of 4</span>
                    <h2 className="mt-2 text-xl font-extrabold tracking-tight text-ink">What do you want to post?</h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">Pick a post type and the product to feature. Luma writes from your real product details and a content plan made for your kind of business.</p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="post-business" className="label">Business</label>
                      <Select id="post-business" value={business.id} onChange={(event) => handleBusinessChange(event.target.value)}>
                        {businesses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </Select>
                    </div>
                    <div>
                      <label htmlFor="post-playbook" className="label">Content plan for</label>
                      <Select
                        id="post-playbook"
                        value={playbook?.id ?? ''}
                        onChange={(event) => { setPlaybookChoice(event.target.value); setPostTypeId(''); }}
                        disabled={playbooks.length < 2}
                      >
                        {playbooks.map((item) => (
                          <option key={item.id} value={item.id}>{item.name}{item.id === suggestedId ? ' (suggested)' : ''}</option>
                        ))}
                      </Select>
                    </div>

                    <div className="sm:col-span-2">
                      <FormatGrid
                        label="Post type"
                        hint="Each type follows a proven structure. Tap again to clear it and write from your own idea."
                        options={playbook?.postTypes ?? []}
                        value={postType?.id ?? ''}
                        onChange={(id) => { setPostTypeId(id); setOfferingError(''); }}
                        loading={playbooksLoading}
                      />
                    </div>

                    {offeringNeed !== 'none' && (
                      <div className="sm:col-span-2">
                        <OfferingPicker
                          offerings={offerings}
                          loading={offeringsLoading}
                          value={offeringSel}
                          onChange={(key) => { setOfferingSel(key); setOfferingError(''); }}
                          need={offeringNeed}
                          error={offeringError}
                          usePhoto={usePhoto}
                          onUsePhotoChange={setUsePhoto}
                        />
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="post-topic" className="label">
                          {hasStructure ? <>Extra details <span className="font-normal text-muted">(optional)</span></> : <>Post topic or description <span className="text-rose-500">*</span></>}
                        </label>
                        <button
                          type="button"
                          onClick={() => { setTopic(sampleTopicForBusiness(business)); setTopicError(''); }}
                          className="mb-1.5 inline-flex items-center gap-1 rounded-md text-[11px] font-bold text-brand-600 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:text-brand-300"
                        >
                          <Wand2 className="h-3 w-3" aria-hidden="true" />
                          Try an example
                        </button>
                      </div>
                      <textarea
                        id="post-topic"
                        value={topic}
                        onChange={(event) => { setTopic(event.target.value); if (topicError) setTopicError(''); }}
                        rows={3}
                        maxLength={300}
                        placeholder={hasStructure ? 'e.g. Launching this Friday, only 40 pieces, free shipping above ₹999' : 'e.g. Our new spring bouquet collection is here, with same-day delivery'}
                        className={cn('input resize-y leading-relaxed', topicError && 'input-error')}
                        aria-invalid={Boolean(topicError)}
                      />
                      <div className="mt-1.5 flex items-center justify-between gap-3">
                        {topicError ? (
                          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{topicError}</p>
                        ) : (
                          <p className="text-xs text-muted">{hasStructure ? 'Add offers, dates or anything to highlight. Luma only uses facts you give it.' : 'Be specific: what is new, and why should people care?'}</p>
                        )}
                        <span className="shrink-0 text-[11px] tabular-nums text-muted">{topic.length}/300</span>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="post-audience" className="label">Target audience</label>
                      <Select id="post-audience" value={audience} onChange={(event) => setAudience(event.target.value)}>
                        {Array.from(new Set([audience, ...AUDIENCES])).map((item) => <option key={item} value={item}>{item}</option>)}
                      </Select>
                    </div>
                    <div>
                      <label htmlFor="post-tone" className="label">Tone</label>
                      <Select id="post-tone" value={tone} onChange={(event) => setTone(event.target.value as Tone)}>
                        {TONES.map((item) => <option key={item} value={item}>{item}</option>)}
                      </Select>
                    </div>
                    <div>
                      <label htmlFor="post-category" className="label">Library category</label>
                      <Select id="post-category" value={category} onChange={(event) => setCategory(event.target.value)}>
                        {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
                      </Select>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="label">Post objective</span>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {OBJECTIVES.map((item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setObjective(item)}
                            aria-pressed={objective === item}
                            className={cn(
                              'rounded-xl border px-3 py-2.5 text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25',
                              objective === item
                                ? 'border-brand-300 bg-brand-50 text-brand-700 shadow-[0_1px_2px_rgba(109,74,255,0.08)] dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200'
                                : 'border-line bg-surface text-muted hover:border-brand-200 hover:text-ink',
                            )}
                          >
                            {item}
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
                      <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-300" aria-hidden="true" />
                      Uses 1 AI credit · {credits} left
                    </p>
                    <Button size="lg" onClick={() => void handleGenerate(false)} loading={generating} disabled={aiNotConfigured} className="sm:min-w-[230px]">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      {hasCopy ? 'Regenerate with AI' : 'Generate post with AI'}
                    </Button>
                  </div>
                </section>
              )}

              {/* STEP 2 */}
              {step === 2 && !quickResultScreen && (
                <div className="space-y-5">
                  {generating ? (
                    <section className="card p-5 sm:p-6" aria-label="Generating copy" aria-busy="true">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300">
                          <Sparkles className="h-5 w-5 animate-pulse-soft" aria-hidden="true" />
                        </span>
                        <div>
                          <h2 className="text-base font-bold text-ink">Luma AI is writing for {business.name}…</h2>
                          <p className="text-xs text-muted">Mixing your topic, tone and audience into fresh options.</p>
                        </div>
                      </div>
                      <div className="mt-6 space-y-3">
                        <div className="skeleton h-4 w-36" />
                        <div className="skeleton h-24 w-full" />
                        <div className="skeleton h-24 w-full" />
                        <div className="skeleton h-24 w-full" />
                        <div className="skeleton h-4 w-28 pt-2" />
                        <div className="flex flex-wrap gap-2">
                          {Array.from({ length: 8 }).map((_, index) => <div key={index} className="skeleton h-8 w-24 rounded-full" />)}
                        </div>
                      </div>
                    </section>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="eyebrow">Step 2 of 4</span>
                          <p className="mt-1 text-sm text-muted">Pick one option from each group. Your choices update the preview.</p>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => void handleGenerate(true)} loading={generating} disabled={credits <= 0}>
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Regenerate all
                        </Button>
                      </div>

                      {tip && (
                        <div className="flex gap-3 rounded-2xl border border-amber-200/70 bg-amber-50/70 p-4 dark:border-amber-500/25 dark:bg-amber-500/10" role="note">
                          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                          <p className="text-[13px] leading-relaxed text-amber-950 dark:text-amber-50">
                            <span className="font-bold">Why this works: </span>{tip}
                          </p>
                        </div>
                      )}

                      {/* Captions */}
                      <section className="card p-5 sm:p-6" aria-label="Caption options">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300"><MessageSquare className="h-4 w-4" aria-hidden="true" /></span>
                            <div>
                              <h2 className="text-[15px] font-bold text-ink">Captions</h2>
                              <p className="text-xs text-muted">{captions.length} options · written in a {tone.toLowerCase()} tone</p>
                            </div>
                          </div>
                          <button type="button" onClick={() => void copyText(currentCaption, 'Caption')} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-600 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:text-brand-300 dark:hover:bg-white/5">
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />Copy selected
                          </button>
                        </div>
                        <div className="space-y-2.5">
                          {captions.map((caption, index) => {
                            const selected = selectedCaption === index;
                            return (
                              <button
                                key={index}
                                type="button"
                                onClick={() => selectCaption(index)}
                                aria-pressed={selected}
                                className={cn(
                                  'flex w-full gap-3 rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25',
                                  selected ? 'border-brand-300 bg-brand-50/60 ring-1 ring-brand-300 dark:border-brand-500/50 dark:bg-brand-500/10 dark:ring-brand-500/40' : 'border-line bg-surface hover:border-brand-200 hover:bg-surface2/60',
                                )}
                              >
                                <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-extrabold', selected ? 'border-brand-600 bg-brand-600 text-white' : 'border-line text-muted')}>
                                  {selected ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" /> : index + 1}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Option {index + 1}{selected ? ' · Selected' : ''}</span>
                                  <span className="block whitespace-pre-line text-[13.5px] leading-relaxed text-ink">{caption}</span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      <PhotoFeedback result={photoResult} />

                      <RefinePanel
                        options={POST_REFINE_OPTIONS}
                        onRefine={(instruction) => void handleGenerate(true, instruction)}
                        busy={generating}
                        disabled={credits <= 0 || aiNotConfigured}
                        voiceCount={voiceCount}
                        voiceEnabled={voiceEnabled}
                      />

                      {/* Hashtags */}
                      <section className="card p-5 sm:p-6" aria-label="Hashtag options">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300"><Hash className="h-4 w-4" aria-hidden="true" /></span>
                            <div>
                              <h2 className="text-[15px] font-bold text-ink">Hashtags</h2>
                              <p className="text-xs text-muted">{hashtags.length} of {hashtagPool.length} selected · tap to toggle</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => setHashtags(hashtags.length === hashtagPool.length ? [] : [...hashtagPool])} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-muted transition hover:bg-ink/5 hover:text-ink">
                              {hashtags.length === hashtagPool.length ? 'Clear all' : 'Select all'}
                            </button>
                            <button type="button" onClick={() => void copyText(hashtags.join(' '), 'Hashtags')} disabled={hashtags.length === 0} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-600 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-brand-300 dark:hover:bg-white/5">
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />Copy
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {hashtagPool.map((tag) => {
                            const active = hashtags.includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => toggleHashtag(tag)}
                                aria-pressed={active}
                                className={cn('inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', active ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200' : 'border-line bg-surface text-muted line-through hover:text-ink')}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      <div className="grid gap-5 lg:grid-cols-2">
                        {/* Headlines */}
                        <section className="card p-5 sm:p-6" aria-label="Headline options">
                          <div className="mb-4 flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-300"><Lightbulb className="h-4 w-4" aria-hidden="true" /></span>
                            <div>
                              <h2 className="text-[15px] font-bold text-ink">Marketing headlines</h2>
                              <p className="text-xs text-muted">Used as the big text on your design.</p>
                            </div>
                          </div>
                          <div className="space-y-2">
                            {headlines.map((headline, index) => {
                              const selected = selectedHeadline === index;
                              return (
                                <button key={index} type="button" onClick={() => selectHeadline(index)} aria-pressed={selected} className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', selected ? 'border-brand-300 bg-brand-50/60 text-brand-800 dark:border-brand-500/50 dark:bg-brand-500/10 dark:text-brand-100' : 'border-line text-ink hover:border-brand-200 hover:bg-surface2/60')}>
                                  <span>{headline}</span>
                                  {selected && <Check className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />}
                                </button>
                              );
                            })}
                          </div>
                        </section>

                        {/* CTAs */}
                        <section className="card p-5 sm:p-6" aria-label="Call to action options">
                          <div className="mb-4 flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-300"><ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
                            <div>
                              <h2 className="text-[15px] font-bold text-ink">Call to action</h2>
                              <p className="text-xs text-muted">Tell people what to do next.</p>
                            </div>
                          </div>
                          <div className="space-y-2">
                            {ctas.map((cta, index) => {
                              const selected = selectedCta === index;
                              return (
                                <button key={index} type="button" onClick={() => selectCta(index)} aria-pressed={selected} className={cn('flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', selected ? 'border-brand-300 bg-brand-50/60 text-brand-800 dark:border-brand-500/50 dark:bg-brand-500/10 dark:text-brand-100' : 'border-line text-ink hover:border-brand-200 hover:bg-surface2/60')}>
                                  <span>{cta}</span>
                                  {selected && <Check className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />}
                                </button>
                              );
                            })}
                          </div>
                        </section>
                      </div>

                      {/* Ideas */}
                      {ideas.length > 0 && (
                        <section className="card p-5 sm:p-6" aria-label="More content ideas">
                          <div className="mb-4 flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-300"><Sparkles className="h-4 w-4" aria-hidden="true" /></span>
                            <div>
                              <h2 className="text-[15px] font-bold text-ink">More content ideas</h2>
                              <p className="text-xs text-muted">Use one as your next topic.</p>
                            </div>
                          </div>
                          <div className="space-y-2">
                            {ideas.map((idea, index) => (
                              <div key={index} className="flex flex-col gap-2 rounded-xl border border-line bg-surface2/40 p-3.5 sm:flex-row sm:items-center">
                                <p className="flex-1 text-[13px] leading-relaxed text-ink">{idea}</p>
                                <button type="button" onClick={() => useIdeaAsTopic(idea)} className="shrink-0 self-start rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-bold text-brand-600 shadow-soft transition hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 dark:text-brand-300 dark:hover:bg-white/5 sm:self-auto">
                                  Use as topic
                                </button>
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      <div className="flex flex-col-reverse items-stretch justify-between gap-2 sm:flex-row sm:items-center">
                        <Button variant="secondary" onClick={() => setStep(1)}>
                          <ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to details
                        </Button>
                        <Button size="lg" onClick={() => setStep(3)}>
                          Continue to design <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* STEP 3 */}
              {step === 3 && (
                <div className="space-y-5">
                  <section className="card p-5 sm:p-6" aria-label="Choose a template">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="eyebrow">Step 3 of 4 · Design studio</span>
                        <h2 className="mt-1.5 text-lg font-extrabold tracking-tight text-ink">Pick a look, then make it yours</h2>
                      </div>
                      <Button variant="secondary" size="sm" onClick={applyAiCopyToDesign}>
                        <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />Use selected AI copy
                      </Button>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {POST_TEMPLATES.map((template) => {
                        const selected = design.templateId === template.id;
                        return (
                          <button
                            key={template.id}
                            type="button"
                            onClick={() => selectTemplate(template.id)}
                            aria-pressed={selected}
                            className={cn('flex items-center gap-3 rounded-2xl border p-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', selected ? 'border-brand-300 bg-brand-50/60 ring-1 ring-brand-300 dark:border-brand-500/50 dark:bg-brand-500/10 dark:ring-brand-500/40' : 'border-line bg-surface hover:border-brand-200 hover:bg-surface2/50')}
                          >
                            <span className="h-[62px] w-[50px] shrink-0 overflow-hidden rounded-lg shadow-soft ring-1 ring-black/[0.06]" aria-hidden="true">
                              <PostThumb design={{ ...design, templateId: template.id }} business={business} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13px] font-bold text-ink">{template.name}</span>
                              <span className="mt-0.5 block text-[11px] leading-snug text-muted">{template.description}</span>
                            </span>
                            {selected && <Check className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className="card p-5 sm:p-6" aria-label="Format and background">
                    <h2 className="text-[15px] font-bold text-ink">Format & background</h2>
                    <div className="mt-4">
                      <span className="label">Post format</span>
                      <div className="grid grid-cols-3 gap-2">
                        {POST_FORMATS.map((format) => {
                          const selected = design.format === format.id;
                          return (
                            <button key={format.id} type="button" onClick={() => updateDesign('format', format.id)} aria-pressed={selected} className={cn('rounded-xl border px-2 py-2.5 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25', selected ? 'border-brand-300 bg-brand-50/60 ring-1 ring-brand-300 dark:border-brand-500/50 dark:bg-brand-500/10 dark:ring-brand-500/40' : 'border-line bg-surface hover:border-brand-200')}>
                              <span className="block text-[13px] font-bold text-ink">{format.label}</span>
                              <span className="mt-0.5 block text-[10.5px] text-muted">{format.hint}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="label mb-0">Background colour</span>
                        {photoCovers && <span className="text-[11px] text-muted">Picking a colour removes the image.</span>}
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2.5">
                        {DESIGN_BACKGROUNDS.map((background) => {
                          const selected = design.background === background.value && !photoCovers;
                          return (
                            <button key={background.name} type="button" onClick={() => selectBackground(background.value, background.text)} title={background.name} aria-label={`Background: ${background.name}`} aria-pressed={selected} className={cn('relative h-10 w-10 rounded-xl border border-black/5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)] transition hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25', selected && 'ring-2 ring-brand-500 ring-offset-2 ring-offset-surface')} style={{ background: background.value }}>
                              {selected && <Check className="absolute inset-0 m-auto h-4 w-4 drop-shadow" style={{ color: background.text }} aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="design-font" className="label">Font</label>
                        <Select id="design-font" value={design.font} onChange={(event) => updateDesign('font', event.target.value as DesignFont)}>
                          {DESIGN_FONTS.map((font) => <option key={font.id} value={font.id}>{font.label}</option>)}
                        </Select>
                      </div>
                      <div>
                        <span className="label">Text alignment</span>
                        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-line bg-surface2 p-1">
                          {([['left', AlignLeft, 'Align left'], ['center', AlignCenter, 'Align center'], ['right', AlignRight, 'Align right']] as Array<[TextAlign, typeof AlignLeft, string]>).map(([value, Icon, label]) => (
                            <button key={value} type="button" onClick={() => updateDesign('align', value)} aria-label={label} aria-pressed={design.align === value} title={label} className={cn('flex h-9 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30', design.align === value ? 'bg-surface text-ink shadow-soft' : 'text-muted hover:text-ink')}>
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="design-text-color" className="label">Text colour</label>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <input id="design-text-color" type="color" value={design.textColor} onChange={(event) => updateDesign('textColor', event.target.value)} className="h-10 w-12 rounded-xl border border-line" disabled={photoCovers} />
                          <span className="font-mono text-xs font-bold uppercase text-muted">{design.textColor}</span>
                          <button type="button" disabled={photoCovers} onClick={() => { const palette = DESIGN_BACKGROUNDS.find((item) => item.value === design.background); updateDesign('textColor', palette?.text ?? '#241454'); }} className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-muted transition hover:border-brand-200 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40">
                            Auto contrast
                          </button>
                          {photoCovers && <span className="text-[11px] text-muted">Images use white text for contrast.</span>}
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="card p-5 sm:p-6" aria-label="Image options">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[15px] font-bold text-ink">Image</h2>
                        <p className="mt-0.5 text-xs text-muted">Use a sample visual, upload your own, or keep a clean colour background.</p>
                      </div>
                      {imageActive && (
                        <Button variant="ghost" size="sm" onClick={() => setDesign((previous) => ({ ...previous, sampleImage: null, uploadImage: null }))}>
                          Remove image
                        </Button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {SAMPLE_IMAGES.map((sample) => {
                        const selected = design.sampleImage === sample.src && !design.uploadImage;
                        return (
                          <button key={sample.id} type="button" onClick={() => selectSampleImage(sample.src)} aria-pressed={selected} title={sample.name} className={cn('group overflow-hidden rounded-xl border-2 bg-surface text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25', selected ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-transparent hover:border-brand-200')}>
                            <img src={sample.src} alt={sample.name} className="h-[86px] w-[78px] object-cover" />
                            <span className="block truncate px-1.5 pb-1.5 pt-1 text-[10px] font-semibold text-muted">{sample.name}</span>
                          </button>
                        );
                      })}
                      <input ref={designFileRef} id="design-upload" type="file" accept="image/*" className="sr-only" onChange={(event) => void handleDesignUpload(event.target.files?.[0])} />
                      <label htmlFor="design-upload" className={cn('flex h-[112px] w-[92px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line text-center text-[11px] font-bold text-muted transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-700 dark:hover:bg-white/[0.03]', uploadBusy && 'pointer-events-none opacity-60', design.uploadImage && 'border-brand-500 bg-brand-50/40 text-brand-700')}>
                        {uploadBusy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Upload className="h-5 w-5" aria-hidden="true" />}
                        {design.uploadImage ? 'Image added' : 'Upload image'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setStockOpen(true)}
                        className="flex h-[112px] w-[104px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/30 text-center text-[11px] font-bold text-brand-700 transition hover:border-brand-400 hover:bg-brand-50 dark:border-brand-500/35 dark:bg-brand-500/10 dark:text-brand-200"
                      >
                        <ImageIcon className="h-5 w-5" aria-hidden="true" />
                        Stock photos
                      </button>
                    </div>
                    <p className="help">Uploads are resized and stored in this browser. Keep them small if you add many posts.</p>
                  </section>

                  <section className="card p-5 sm:p-6" aria-label="Text overlay">
                    <h2 className="text-[15px] font-bold text-ink">Text on your design</h2>
                    <div className="mt-4 grid gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="overlay-title" className="label">Headline</label>
                          <span className="mb-1.5 text-[11px] tabular-nums text-muted">{design.overlayTitle.length}/70</span>
                        </div>
                        <input id="overlay-title" value={design.overlayTitle} onChange={(event) => updateDesign('overlayTitle', event.target.value)} maxLength={70} placeholder="A short, strong headline" className="input" />
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="overlay-body" className="label">Supporting text</label>
                          <span className="mb-1.5 text-[11px] tabular-nums text-muted">{design.overlayBody.length}/160</span>
                        </div>
                        <textarea id="overlay-body" value={design.overlayBody} onChange={(event) => updateDesign('overlayBody', event.target.value)} rows={2} maxLength={160} placeholder="One clear sentence that adds context" className="input resize-y leading-relaxed" />
                      </div>
                      <div>
                        <label htmlFor="overlay-cta" className="label">Call to action</label>
                        <input id="overlay-cta" value={design.overlayCta} onChange={(event) => updateDesign('overlayCta', event.target.value)} maxLength={40} placeholder="e.g. Order today — link in bio" className="input" />
                      </div>
                      {design.templateId === 'showcase' && (
                        <>
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <label htmlFor="overlay-badge" className="label">Offer sticker</label>
                              <span className="mb-1.5 text-[11px] tabular-nums text-muted">{(design.overlayBadge ?? '').length}/18</span>
                            </div>
                            <input id="overlay-badge" value={design.overlayBadge ?? ''} onChange={(event) => updateDesign('overlayBadge', event.target.value.toUpperCase())} maxLength={18} placeholder="e.g. NEW ARRIVAL or 40% OFF" className="input" />
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {[...badges, '40% OFF', 'FLAT 30% OFF', 'SALE'].filter((value, index, all) => all.indexOf(value) === index).slice(0, 6).map((value) => (
                                <button key={value} type="button" onClick={() => updateDesign('overlayBadge', value)} className={cn('rounded-full border px-2.5 py-1 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30', design.overlayBadge === value ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-white/5 dark:text-brand-200' : 'border-line text-muted hover:border-brand-200 hover:text-ink')}>
                                  {value}
                                </button>
                              ))}
                              {(design.overlayBadge ?? '') && (
                                <button type="button" onClick={() => updateDesign('overlayBadge', '')} className="rounded-full px-2 py-1 text-[11px] font-bold text-muted underline-offset-2 hover:text-ink hover:underline">No sticker</button>
                              )}
                            </div>
                            <p className="help">Only add a discount that is really running. The AI never invents one.</p>
                          </div>
                          <div>
                            <label htmlFor="overlay-price" className="label">Price on the design</label>
                            <input id="overlay-price" value={design.overlayPrice ?? ''} onChange={(event) => updateDesign('overlayPrice', event.target.value)} maxLength={16} placeholder="e.g. ₹1,099 (leave empty to hide)" className="input" />
                          </div>
                        </>
                      )}
                      {selectedOffering?.imageUrl && (
                        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface2/40 p-3">
                          <img src={selectedOffering.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
                          <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted">Use the photo of <span className="font-semibold text-ink">{selectedOffering.name}</span> as the hero of this post.</p>
                          <Button variant="secondary" size="sm" onClick={() => void applyProductPhoto(selectedOffering.imageUrl)} disabled={uploadBusy}>
                            {uploadBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}Use product photo
                          </Button>
                        </div>
                      )}
                    </div>
                  </section>

                  <div className="flex flex-col-reverse items-stretch justify-between gap-2 sm:flex-row sm:items-center">
                    <Button variant="secondary" onClick={() => setStep(2)} disabled={generating}>
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to copy
                    </Button>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button variant="secondary" size="lg" onClick={saveDraft}>
                        <Save className="h-4 w-4" aria-hidden="true" />Save as draft
                      </Button>
                      <Button size="lg" onClick={() => setStep(4)}>
                        Continue to review <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4 */}
              {step === 4 && (
                <div className="space-y-5">
                  <section className="card p-5 sm:p-6" aria-label="Review and publish">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="eyebrow">Step 4 of 4</span>
                        <h2 className="mt-1.5 text-xl font-extrabold tracking-tight text-ink">Ready for its moment?</h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-muted">Check the details, then save, schedule or mark this post as published.</p>
                      </div>
                      {savedStatus ? <StatusBadge status={savedStatus} /> : <span className="rounded-full bg-ink/[0.05] px-2.5 py-1 text-[11px] font-bold text-muted">Not saved yet</span>}
                    </div>

                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      {[
                        { label: 'Business', value: business.name },
                        { label: 'Category', value: category },
                        { label: 'Tone', value: tone },
                        { label: 'Objective', value: objective },
                        { label: 'Design', value: `${selectedTemplate?.name ?? 'Template'} · ${selectedFormat?.hint ?? design.format}` },
                        { label: 'Hashtags', value: `${hashtags.length} selected` },
                      ].map((row) => (
                        <div key={row.label} className="rounded-xl border border-line bg-surface2/40 px-3.5 py-3">
                          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{row.label}</div>
                          <div className="mt-1 truncate text-[13px] font-semibold text-ink">{row.value}</div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 rounded-2xl border border-line bg-surface2/50 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Caption</span>
                        <button type="button" onClick={() => void copyText(currentCaption, 'Caption')} className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-600 hover:underline dark:text-brand-300">
                          <Copy className="h-3 w-3" aria-hidden="true" />Copy
                        </button>
                      </div>
                      <p className="mt-2 text-[13px] leading-relaxed text-ink">{currentCaption}</p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {hashtags.slice(0, 8).map((tag) => <span key={tag} className="rounded-full bg-brand-500/10 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:text-brand-200">{tag}</span>)}
                        {hashtags.length > 8 && <span className="px-1 py-0.5 text-[11px] font-semibold text-muted">+{hashtags.length - 8} more</span>}
                      </div>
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
                              ? 'Publish to Instagram + Facebook'
                              : destinations.facebookPageIds.length > 0
                                ? 'Publish to Facebook'
                                : 'Publish to Instagram'
                            : 'Mark as Published'}
                      </Button>
                      <Button variant="secondary" onClick={() => setScheduleOpen(true)}>
                        <CalendarClock className="h-4 w-4" aria-hidden="true" />Schedule Post
                      </Button>
                      <Button variant="secondary" onClick={saveDraft}>
                        <Save className="h-4 w-4" aria-hidden="true" />Save as Draft
                      </Button>
                      <Button variant="ghost" onClick={() => setPreviewOpen(true)}>
                        <Eye className="h-4 w-4" aria-hidden="true" />Preview Post
                      </Button>
                    </div>
                    <p className="help">
                      {authMode === 'api' && dataMode === 'real'
                        ? 'Each selected destination is validated and published with its own Meta API call. Media is uploaded via Cloudflare R2 when needed. Facebook scheduled posts are published by the backend worker. Instagram scheduling is only a reminder in your calendar: Luma does not auto-publish to Instagram.'
                        : 'Demo mode: publishing and scheduling are simulated. Nothing is sent to Instagram or Facebook.'}
                    </p>
                  </section>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button variant="secondary" onClick={() => setStep(quickFlow && !quickMore ? 2 : 3)}>
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to design
                    </Button>
                    <button type="button" onClick={() => setStep(2)} className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-600 transition hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-white/5">
                      Edit AI copy
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Right column */}
        <aside className={cn('min-w-0 xl:sticky xl:top-[96px] xl:self-start', quickScreen && 'hidden')}>
          {showPreviewAside ? (
            <div>
              <div className="mb-3 flex items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  Live preview
                </span>
                <span className="text-[11px] font-medium text-muted">{selectedFormat?.hint}</span>
              </div>
              <InstagramPreviewCard
                business={business}
                design={design}
                caption={currentCaption || 'Your generated caption will appear here.'}
                hashtags={hashtags}
                timestampLabel={savedStatus === 'scheduled' && scheduledAt ? `Scheduled for ${formatDateShort(scheduledAt)}` : 'Preview'}
              />
              <p className="mt-3 px-2 text-center text-xs leading-relaxed text-muted">This preview updates as you choose copy and edit the design.</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="border-b border-line bg-gradient-to-br from-brand-600 via-[#5a36e0] to-[#3d2594] p-5 text-white">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Sparkles className="h-4.5 w-4.5" style={{ width: 18, height: 18 }} aria-hidden="true" /></span>
                <h3 className="mt-3 text-base font-bold">What AI will create for you</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-white/70">One click gives you a complete first draft. You stay in control of the final post.</p>
              </div>
              <div className="space-y-3.5 p-5">
                {[
                  { icon: MessageSquare, title: '3 caption options', text: 'Written in your chosen tone and objective.' },
                  { icon: Hash, title: 'A hashtag set', text: 'Branded, local and niche tags you can toggle.' },
                  { icon: Lightbulb, title: 'Headlines & CTAs', text: 'Short, punchy lines for your design.' },
                  { icon: Sparkles, title: '4 extra ideas', text: 'More angles for your next post.' },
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
                  Your post uses <span className="font-semibold text-ink">{business.brandTone.toLowerCase()}</span> brand tone and writes for <span className="font-semibold text-ink">{audience.toLowerCase()}</span> in {business.location}.
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Post preview"
        description="A close look at how your post will appear on Instagram."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewOpen(false)}>Close</Button>
            <Button onClick={() => { setPreviewOpen(false); setStep(3); }}>
              <Palette className="h-4 w-4" aria-hidden="true" />Edit design
            </Button>
          </>
        }
      >
        <div className="mx-auto max-w-[420px]">
          <InstagramPreviewCard business={business} design={design} caption={currentCaption} hashtags={hashtags} timestampLabel="Preview" />
        </div>
      </Modal>

      <ScheduleModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        onConfirm={handleScheduleConfirm}
        title="Schedule post"
        description="Pick a date and time for this post in your content calendar."
        initialDate={scheduledAt}
        confirmLabel={savedStatus === 'scheduled' ? 'Update schedule' : 'Schedule post'}
      />

      <ConfirmDialog
        open={publishOpen}
        onClose={() => !publishing && setPublishOpen(false)}
        onConfirm={() => void handlePublish()}
        loading={publishing}
        title={authMode === 'api' && dataMode === 'real' ? 'Publish this post to the selected accounts?' : 'Mark this post as published?'}
        description={
          authMode === 'api' && dataMode === 'real'
            ? 'This uploads your image to Cloudflare R2 (if needed) and publishes live to each selected destination: Instagram Business account and/or Facebook Pages. A destination only counts as published when Meta confirms it.'
            : 'This is a simulation. Luma will mark the post as published and add it to your Content Library. Nothing will be sent to Instagram or Facebook.'
        }
        confirmLabel={publishing ? 'Publishing…' : authMode === 'api' && dataMode === 'real' ? 'Publish live' : 'Mark as published'}
        tone="primary"
      />

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={resetAll}
        title="Start over with a new post?"
        description="This clears the current post from the editor. Items already saved in your Content Library stay there."
        confirmLabel="Start over"
        cancelLabel="Keep editing"
      />

      <StockPhotoPicker
        open={stockOpen}
        onClose={() => setStockOpen(false)}
        initialQuery={topic.trim().split(/\s+/).slice(0, 3).join(' ') || business.category || 'fashion'}
        onSelect={(item) => {
          setDesign((previous) => ({ ...previous, uploadImage: item.url, sampleImage: null }));
          toast(`Added stock photo from ${item.source}.`, 'success');
        }}
      />
    </div>
  );
}

/** Small template thumbnail used in the design step. */
function PostThumb({ design, business }: { design: PostDesign; business: Parameters<typeof PostCreativeThumb>[0]['business'] }) {
  return <PostCreativeThumb design={design} business={business} />;
}

import { PostCreative } from '@/components/creative/PostCreative';

function PostCreativeThumb({ design, business }: { design: PostDesign; business: Parameters<typeof PostCreative>[0]['business'] }) {
  const thumbDesign: PostDesign = {
    ...design,
    format: '4:5',
    overlayTitle: design.templateId === 'overlay' && !design.sampleImage && !design.uploadImage ? 'Photo overlay' : design.overlayTitle || 'Your headline',
    overlayBody: '',
    overlayCta: '',
  };
  return (
    <span className="pointer-events-none block h-full w-full" aria-hidden="true">
      <PostCreative design={thumbDesign} business={business} />
    </span>
  );
}
