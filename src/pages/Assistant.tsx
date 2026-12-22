import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  CalendarDays,
  Copy,
  Hash,
  Info,
  Lightbulb,
  Megaphone,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import { BusinessAvatar } from '@/components/ui/BusinessAvatar';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LogoMark } from '@/components/ui/Logo';
import { PageHeader } from '@/components/ui/PageHeader';
import { cn, copyToClipboard, errorMessage, formatTime, uid } from '@/lib/utils';
import { ai } from '@/services/aiService';
import { useAppStore } from '@/store/useAppStore';
import type { ChatMessage } from '@/types';

const SMART_PROMPTS = [
  { icon: Lightbulb, text: 'Give me 10 Instagram post ideas for my business.', hint: '10 fresh post angles' },
  { icon: Megaphone, text: 'Create a promotional caption for my new product.', hint: '3 caption styles' },
  { icon: TrendingUp, text: 'Suggest trending content ideas.', hint: 'What is working now' },
  { icon: CalendarDays, text: 'Create a 7-day Instagram content plan.', hint: 'A full week planned' },
  { icon: Hash, text: 'Generate hashtags for my business.', hint: '20 mixed hashtags' },
  { icon: Sparkles, text: 'Suggest a festival marketing campaign.', hint: 'A 4-phase campaign' },
  { icon: TrendingUp, text: 'Analyze my Shopify sales and tell me what to focus on next.', hint: 'Store performance review' },
  { icon: Megaphone, text: 'Which of my Shopify products should I promote this week and why?', hint: 'Product promotion ideas' },
];

export function Assistant() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const settings = useAppStore((state) => state.settings);
  const messages = useAppStore((state) => state.chat);
  const setChatMessages = useAppStore((state) => state.setChatMessages);
  const clearChat = useAppStore((state) => state.clearChat);
  const spendCredit = useAppStore((state) => state.spendCredit);
  const authMode = useAppStore((state) => state.authMode);
  const dataMode = useAppStore((state) => state.dataMode);
  const aiStatus = useAppStore((state) => state.aiStatus);
  const toast = useAppStore((state) => state.toast);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const sendingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoSentRef = useRef(false);

  const business = businesses.find((item) => item.id === activeBusinessId) ?? businesses[0];
  const credits = settings.ai.credits;
  const aiNotConfigured = authMode === 'api' && dataMode === 'real' && aiStatus !== null && !aiStatus.configured;

  async function send(raw: string) {
    const clean = raw.trim();
    if (!clean || sendingRef.current || !business) return;
    if (aiNotConfigured) {
      toast('AI is not configured on the server. Add GEMINI_API_KEY or GROQ_API_KEY to the API and restart it.', 'error');
      return;
    }
    if (!spendCredit()) {
      toast('No AI credits left. Open Settings → AI preferences.', 'error');
      return;
    }
    sendingRef.current = true;
    setSending(true);
    const userMessage: ChatMessage = { id: uid('msg'), role: 'user', content: clean, createdAt: new Date().toISOString() };
    const nextMessages = [...useAppStore.getState().chat, userMessage];
    setChatMessages(nextMessages);
    setInput('');
    try {
      const reply = await ai.chat(clean, {
        business,
        history: nextMessages,
        hashtagCount: settings.brand.hashtagCount,
        emojiUsage: settings.ai.emojiUsage,
      });
      const assistantMessage: ChatMessage = { id: uid('msg'), role: 'assistant', content: reply, createdAt: new Date().toISOString() };
      setChatMessages([...useAppStore.getState().chat, assistantMessage]);
    } catch (error) {
      toast(errorMessage(error) || 'Luma AI could not reply. Please try again.', 'error');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  // Auto-send a prompt passed from another page, for example Dashboard quick actions.
  useEffect(() => {
    const prompt = searchParams.get('prompt');
    if (!prompt || autoSentRef.current) return;
    autoSentRef.current = true;
    setSearchParams({}, { replace: true });
    void send(prompt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };

  const copyText = async (text: string) => {
    const ok = await copyToClipboard(text);
    toast(ok ? 'Reply copied to your clipboard.' : 'Could not copy. Select the text and copy it manually.', ok ? 'success' : 'error');
  };

  const confirmClear = () => {
    clearChat();
    setInput('');
    setClearOpen(false);
    toast('Conversation cleared. Ask anything to start again.', 'success');
  };

  if (!business) {
    return <div className="card p-8 text-center text-sm text-muted">No business profile found. Create one in My Business.</div>;
  }

  const lastMessage = messages[messages.length - 1];
  const showWelcome = messages.length === 0 && !sending;

  return (
    <div>
      <PageHeader
        eyebrow="AI Studio"
        icon={MessageSquare}
        title="AI Content Assistant"
        description="Ask for ideas, captions, hashtags or a full content plan. Luma answers using your active business profile."
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Chat panel */}
        <section className="card flex h-[calc(100vh-270px)] min-h-[560px] max-h-[800px] min-w-0 flex-col overflow-hidden" aria-label="Chat with Luma AI">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative">
                <LogoMark size={36} />
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-emerald-500" aria-hidden="true" />
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[13.5px] font-bold text-ink">Luma AI</div>
                <div className="truncate text-[11px] text-muted">Using context: {business.name} · {business.brandTone}</div>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setClearOpen(true)} disabled={messages.length === 0 || sending} title="Start a new chat">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              New chat
            </Button>
          </div>

          <div ref={scrollRef} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            {showWelcome ? (
              <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center py-6 text-center">
                <div className="relative mb-5">
                  <div className="absolute inset-0 rounded-3xl bg-brand-500/25 blur-2xl" aria-hidden="true" />
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-glow">
                    <Sparkles className="h-6 w-6" aria-hidden="true" />
                  </div>
                </div>
                <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.03em] text-ink sm:text-[25px]">
                  What should we create for {business.name}?
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
                  I know your brand tone, audience and city. Pick an idea below or type your own question to get a head start.
                </p>
                <div className="mt-6 grid w-full gap-2 sm:grid-cols-3">
                  {SMART_PROMPTS.slice(0, 3).map((prompt) => {
                    const Icon = prompt.icon;
                    return (
                      <button
                        key={prompt.text}
                        type="button"
                        onClick={() => void send(prompt.text)}
                        disabled={sending}
                        className="flex flex-col items-start gap-2 rounded-2xl border border-line bg-surface2/40 p-3.5 text-left transition hover:border-brand-200 hover:bg-brand-50/50 hover:shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 disabled:opacity-50 dark:hover:border-brand-500/30 dark:hover:bg-white/[0.04]"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                        <span className="text-[12.5px] font-semibold leading-snug text-ink">{prompt.text}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col gap-6">
                {messages.map((message) =>
                  message.role === 'user' ? (
                    <div key={message.id} className="flex items-start justify-end gap-2.5">
                      <div className="max-w-[88%] sm:max-w-[78%]">
                        <div className="whitespace-pre-wrap break-words rounded-2xl rounded-tr-md bg-brand-600 px-4 py-3 text-[13.5px] leading-relaxed text-white shadow-glow">
                          {message.content}
                        </div>
                        <div className="mt-1.5 text-right text-[10.5px] font-medium text-muted">You · {formatTime(message.createdAt)}</div>
                      </div>
                      <span className="mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-muted sm:flex">
                        <UserRound className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  ) : (
                    <div key={message.id} className="flex items-start gap-3">
                      <LogoMark size={32} className="mt-0.5 rounded-[10px] shadow-soft" />
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">
                          Luma AI
                          <span className="font-medium normal-case tracking-normal text-muted/70">· {formatTime(message.createdAt)}</span>
                        </div>
                        <div className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.75] text-ink">{message.content}</div>
                        <button
                          type="button"
                          onClick={() => void copyText(message.content)}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold text-muted transition hover:bg-ink/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25"
                        >
                          <Copy className="h-3 w-3" aria-hidden="true" />Copy reply
                        </button>
                      </div>
                    </div>
                  ),
                )}

                <AnimatePresence>
                  {sending && (
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-start gap-3">
                      <LogoMark size={32} className="mt-0.5 rounded-[10px] shadow-soft" />
                      <div>
                        <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Luma AI</div>
                        <div className="inline-flex items-center gap-2.5 rounded-2xl border border-line bg-surface2/60 px-4 py-3 text-[13px] text-muted">
                          <span className="flex items-center gap-1" aria-hidden="true">
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500" />
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500 [animation-delay:120ms]" />
                            <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500 [animation-delay:240ms]" />
                          </span>
                          Writing ideas for {business.name}…
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-line bg-surface2/40 px-3.5 py-3 sm:px-5 sm:py-4">
            {aiNotConfigured && (
              <div className="mb-3 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
                AI is not configured on the server. Add GEMINI_API_KEY or GROQ_API_KEY to the API and restart it.
              </div>
            )}
            {credits <= 0 && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/70 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
                <span>No AI credits left. Top up demo credits to keep chatting.</span>
                <button type="button" onClick={() => navigate('/settings?tab=ai')} className="rounded-md font-bold underline underline-offset-2">Open Settings</button>
              </div>
            )}
            <form onSubmit={handleSubmit} className="flex items-end gap-2">
              <label htmlFor="assistant-input" className="sr-only">Message Luma AI</label>
              <textarea
                id="assistant-input"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void send(input);
                  }
                }}
                rows={2}
                maxLength={1200}
                placeholder={`Ask for captions, ideas or a plan for ${business.name}…`}
                className="input min-h-[52px] max-h-32 flex-1 resize-none py-3 text-[13.5px] leading-relaxed"
              />
              <Button type="submit" size="icon" className="!h-[52px] !w-[52px] shrink-0 rounded-xl" disabled={!input.trim() || sending || aiNotConfigured} loading={sending} aria-label="Send message">
                {!sending && <Send className="h-4 w-4" aria-hidden="true" />}
              </Button>
            </form>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-0.5 text-[10.5px] text-muted">
              <span>Enter to send · Shift + Enter for a new line</span>
              <span>Uses 1 AI credit per reply · {credits} left</span>
            </div>
          </div>
        </section>

        {/* Context and prompts */}
        <aside className="min-w-0 space-y-4 xl:sticky xl:top-[96px] xl:self-start">
          <section className="card p-5" aria-label="Business context">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300"><Sparkles className="h-4 w-4" aria-hidden="true" /></span>
              <div>
                <h2 className="text-[13.5px] font-bold text-ink">Business context</h2>
                <p className="text-[11px] text-muted">Every reply is tailored to this profile.</p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <BusinessAvatar business={business} size="md" />
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-bold text-ink">{business.name}</div>
                <div className="truncate text-[11.5px] text-muted">{business.category} · {business.location}</div>
              </div>
            </div>
            <dl className="mt-4 space-y-2.5 border-t border-line pt-3.5 text-xs">
              <div><dt className="font-bold uppercase tracking-[0.1em] text-[10px] text-muted">Brand tone</dt><dd className="mt-0.5 text-ink">{business.brandTone}</dd></div>
              <div><dt className="font-bold uppercase tracking-[0.1em] text-[10px] text-muted">Audience</dt><dd className="mt-0.5 leading-relaxed text-ink">{business.targetAudience}</dd></div>
            </dl>
            <Button variant="secondary" size="sm" className="mt-4 w-full" onClick={() => navigate('/business')}>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />Edit business profile
            </Button>
          </section>

          <section className="card p-5" aria-label="Smart prompts">
            <h2 className="text-[13.5px] font-bold text-ink">Smart prompts</h2>
            <p className="mt-0.5 text-[11.5px] text-muted">Tap one to ask right away.</p>
            <div className="mt-3 flex flex-col gap-1.5">
              {SMART_PROMPTS.map((prompt) => {
                const Icon = prompt.icon;
                const disabled = sending || credits <= 0 || aiNotConfigured;
                return (
                  <button
                    key={prompt.text}
                    type="button"
                    disabled={disabled}
                    onClick={() => void send(prompt.text)}
                    className="group flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition hover:bg-brand-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/25 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/[0.04]"
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-ink/[0.05] text-muted transition group-hover:bg-brand-500/10 group-hover:text-brand-600 dark:group-hover:text-brand-300"><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-semibold leading-snug text-ink">{prompt.text}</span>
                      <span className="mt-0.5 block text-[10.5px] text-muted">{prompt.hint}</span>
                    </span>
                    <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted/50 transition group-hover:text-brand-600" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </section>

          <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-surface2/50 p-4 text-[11.5px] leading-relaxed text-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {authMode === 'api'
                ? 'Replies come from the AI provider connected to your Luma server. Each reply uses 1 credit.'
                : 'Replies are generated locally from templates and your business profile. No external AI service is called in this demo.'}
            </span>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={confirmClear}
        title="Start a new chat?"
        description="This clears your conversation history from this browser. Saved posts, Reels and settings stay as they are."
        confirmLabel="Clear conversation"
        cancelLabel="Keep chat"
      />
    </div>
  );
}
