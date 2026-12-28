import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router-dom';
import {
  MessageCircle,
  X,
  Send,
  UserCheck,
  Headphones,
  Loader2,
  Sparkles,
  Bot,
  ArrowUpRight,
  RotateCcw,
} from 'lucide-react';
import { get, post, getErrorMessage } from '@/lib/api';
import { money, imageUrl } from '@/lib/format';
import { toast } from 'sonner';

const SESSION_KEY = 'glome_ai_guide_chat_v1';

const DEFAULT_STARTER_PROMPTS = [
  "Recommend men's sneakers",
  "What's on sale right now?",
  'Shipping fees & free delivery',
  '14-day returns & promo codes',
];

const MARKDOWN_LINK_RE =
  /(\[[^\]]+\]\(\/(?:products?\/[a-z0-9-]+|shop(?:\?[a-z0-9=&_-]+)?|sale|sales-deals|men|women|shoes|accessories|cart|wishlist|shipping|returns|faqs|track-order|contact|about|register|login|account\/orders)\))/gi;

const INTERNAL_ROUTE_RE =
  /(\/(?:products?\/[a-z0-9-]+|shop(?:\?[a-z0-9=&_-]+)?|sale|sales-deals|men|women|shoes|accessories|cart|wishlist|shipping|returns|faqs|track-order|contact|about|register|login|account\/orders))/gi;

const loadSavedAiMessages = () => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-30) : [];
  } catch {
    return [];
  }
};

// Renders **bold**, markdown links [Label](/route), and bare /route paths safely without innerHTML.
function RichLine({ text, onNavigate }) {
  const mdParts = text.split(MARKDOWN_LINK_RE);
  return mdParts.map((mdSeg, mIdx) => {
    const mdMatch = mdSeg.match(/^\[([^\]]+)\]\((\/[^)]+)\)$/);
    if (mdMatch) {
      return (
        <Link
          key={`md-${mIdx}`}
          to={mdMatch[2]}
          onClick={onNavigate}
          className="inline-flex items-center gap-0.5 font-medium text-[#8E4E14] underline decoration-[#8E4E14]/40 underline-offset-2 hover:text-[#012D1D]"
        >
          {mdMatch[1]}
        </Link>
      );
    }

    const parts = mdSeg.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((segment, idx) => {
      if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
        return (
          <strong key={`${mIdx}-${idx}`} className="font-semibold text-[#012D1D]">
            {segment.slice(2, -2)}
          </strong>
        );
      }

      const linkPieces = segment.split(INTERNAL_ROUTE_RE);
      return linkPieces.map((piece, j) => {
        if (piece && piece.startsWith('/') && INTERNAL_ROUTE_RE.test(piece)) {
          INTERNAL_ROUTE_RE.lastIndex = 0;
          return (
            <Link
              key={`${mIdx}-${idx}-${j}`}
              to={piece}
              onClick={onNavigate}
              className="inline-flex items-center gap-0.5 font-medium text-[#8E4E14] underline decoration-[#8E4E14]/40 underline-offset-2 hover:text-[#012D1D]"
            >
              {piece}
            </Link>
          );
        }
        INTERNAL_ROUTE_RE.lastIndex = 0;
        return <span key={`${mIdx}-${idx}-${j}`}>{piece}</span>;
      });
    });
  });
}

function FormattedReply({ text, onNavigate }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1.5 leading-relaxed text-gray-800">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-0.5">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#8E4E14]" />
              <span className="flex-1">
                <RichLine text={bulletMatch[1]} onNavigate={onNavigate} />
              </span>
            </div>
          );
        }
        return (
          <p key={idx}>
            <RichLine text={line} onNavigate={onNavigate} />
          </p>
        );
      })}
    </div>
  );
}

function ProductSuggestionCard({ product, onNavigate }) {
  return (
    <Link
      to={`/product/${product.slug}`}
      onClick={onNavigate}
      className="group flex items-center gap-2.5 rounded-xl border border-[#E8E2D9] bg-[#FAF9F6] p-2 hover:border-[#8E4E14]/50 hover:bg-white transition-all"
    >
      <img
        src={imageUrl(product.image)}
        alt={product.name}
        className="h-12 w-12 shrink-0 rounded-lg object-cover bg-gray-100 border border-gray-200/70"
        loading="lazy"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <p className="truncate text-[11px] font-semibold text-[#012D1D] group-hover:text-[#8E4E14] transition-colors">
            {product.name}
          </p>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-gray-400 group-hover:text-[#8E4E14]" />
        </div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-[#012D1D]">{money(product.finalPrice)}</span>
          {product.discountPercent > 0 && (
            <>
              <span className="text-[10px] text-gray-400 line-through">{money(product.price)}</span>
              <span className="rounded bg-[#FFAB69]/25 px-1 py-0.2 text-[9px] font-semibold text-[#8E4E14]">
                -{product.discountPercent}%
              </span>
            </>
          )}
        </div>
        <p className="mt-0.5 truncate text-[10px] text-gray-500">
          {product.brand}
          {product.sizes?.length > 0 ? ` · Sizes: ${product.sizes.slice(0, 4).join(', ')}` : ''}
        </p>
      </div>
    </Link>
  );
}

export default function CustomerSupportChat({ isOpen, setIsOpen }) {
  const [mode, setMode] = useState('ai'); // 'ai' (guest + signed-in) | 'human' (signed-in concierge)
  const [aiInput, setAiInput] = useState('');
  const [aiMessages, setAiMessages] = useState(loadSavedAiMessages);
  const [humanInput, setHumanInput] = useState('');

  const messagesEndRef = useRef(null);
  const queryClient = useQueryClient();
  const location = useLocation();

  const user = useSelector((state) => state.auth.user);

  // Persist guest/customer AI conversation across storefront navigation
  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(aiMessages.slice(-30)));
    } catch {
      // ignore storage quota errors
    }
  }, [aiMessages]);

  // Human concierge polling (only when signed in and on Human Support tab)
  const { data: humanData, isLoading: humanLoading } = useQuery({
    queryKey: ['customerChat'],
    queryFn: async () => {
      const res = await get('/messages/mine');
      return res.data;
    },
    enabled: !!user && isOpen && mode === 'human',
    refetchInterval: isOpen && mode === 'human' ? 10000 : false,
  });

  const chatData = humanData || { assignedSalesman: null, messages: [] };
  const humanMessages = chatData.messages || [];
  const assignedSalesman = chatData.assignedSalesman;

  // AI Guide mutation (public — works even when not signed in!)
  const aiMutation = useMutation({
    mutationFn: async ({ text, history }) => {
      const res = await post(
        '/assistant/chat',
        {
          message: text,
          history,
          currentPath: location.pathname,
        },
        { timeout: 30000 },
      );
      return res.data;
    },
    onSuccess: (result) => {
      setAiMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          content: result.reply,
          recommendations: result.recommendations || [],
          suggestedPrompts: result.suggestedPrompts || [],
          at: new Date().toISOString(),
        },
      ]);
    },
    onError: (err) => {
      const msg = getErrorMessage(err);
      toast.error(msg);
      setAiMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content:
            'Sorry, I had trouble reaching our shopping guide right now. Please try again in a moment, or visit /shop and /contact.',
          recommendations: [],
          suggestedPrompts: DEFAULT_STARTER_PROMPTS.slice(0, 2),
          at: new Date().toISOString(),
        },
      ]);
    },
  });

  // Human Support mutation (signed-in customers)
  const humanMutation = useMutation({
    mutationFn: async (message) => {
      const res = await post('/messages/chat', { message });
      return res.data;
    },
    onSuccess: () => {
      setHumanInput('');
      queryClient.invalidateQueries({ queryKey: ['customerChat'] });
    },
    onError: (err) => {
      toast.error(getErrorMessage(err) || 'Could not send message. Please try again.');
    },
  });

  const sendAiPrompt = (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || aiMutation.isPending) return;

    const history = aiMessages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setAiMessages((prev) => [
      ...prev,
      {
        id: `usr-${Date.now()}`,
        role: 'user',
        content: text,
        at: new Date().toISOString(),
      },
    ]);
    setAiInput('');
    aiMutation.mutate({ text, history });
  };

  const handleAiSubmit = (e) => {
    e.preventDefault();
    sendAiPrompt(aiInput);
  };

  const handleHumanSubmit = (e) => {
    e.preventDefault();
    if (!humanInput.trim() || humanMutation.isPending) return;
    humanMutation.mutate(humanInput.trim());
  };

  const handleResetAi = () => {
    setAiMessages([]);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, mode, aiMessages, aiMutation.isPending, humanMessages]);

  // Close chat sheet on Escape key
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setIsOpen]);

  const latestAiReply = [...aiMessages].reverse().find((m) => m.role === 'assistant');
  const activeSuggestions =
    latestAiReply?.suggestedPrompts?.length > 0 ? latestAiReply.suggestedPrompts : DEFAULT_STARTER_PROMPTS;

  if (!isOpen) return null;

  return (
    // Full-width bottom sheet on mobile; compact floating panel on desktop.
    <div data-lenis-prevent className="fixed inset-0 z-[60] sm:inset-auto sm:bottom-4 sm:right-4 font-sans">
      <div
        className="fixed inset-0 bg-[#011810]/40 backdrop-blur-[2px] sm:hidden"
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
      />
      {/* Floating Chat Window / Mobile Bottom Sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Glome Concierge"
        className="fixed inset-x-0 bottom-0 h-[85dvh] w-full rounded-t-3xl bg-white shadow-2xl border-t border-gray-200/90 flex flex-col overflow-hidden sm:static sm:w-[400px] sm:max-w-[calc(100vw-2rem)] sm:h-[580px] sm:max-h-[calc(100dvh-3rem)] sm:rounded-3xl sm:border"
      >
          {/* Header */}
          <div className="px-5 py-3.5 bg-[#012D1D] text-white flex items-center justify-between border-b border-emerald-900/60">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-2xl bg-white/10 flex items-center justify-center text-[#FFAB69] border border-white/10">
                {mode === 'ai' ? <Bot className="w-5 h-5" /> : <Headphones className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-sm font-semibold tracking-wide flex items-center gap-1.5">
                  Glome Concierge
                  <Sparkles className="w-3 h-3 text-[#FFAB69]" />
                </h3>
                <p className="text-[11px] text-emerald-200/85">
                  {mode === 'ai'
                    ? 'AI Shopping Guide · No sign-in needed'
                    : assignedSalesman
                      ? `Dedicated Rep: ${assignedSalesman.name}`
                      : 'Direct Store Support Team'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {mode === 'ai' && aiMessages.length > 0 && (
                <button
                  onClick={handleResetAi}
                  className="grid size-11 sm:size-8 place-items-center rounded-xl hover:bg-white/10 text-emerald-200 hover:text-white transition-colors cursor-pointer"
                  title="Start new conversation"
                  aria-label="Start new conversation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                className="grid size-11 sm:size-8 place-items-center rounded-xl hover:bg-white/10 text-emerald-200 hover:text-white transition-colors cursor-pointer"
                aria-label="Close Chat"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 bg-[#F7F4EF] border-b border-[#E8E2D9] p-1 gap-1">
            <button
              type="button"
              onClick={() => setMode('ai')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'ai'
                  ? 'bg-white text-[#012D1D] shadow-xs border border-[#E8E2D9]'
                  : 'text-gray-500 hover:text-[#012D1D]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#8E4E14]" />
              AI Guide
            </button>
            <button
              type="button"
              onClick={() => setMode('human')}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'human'
                  ? 'bg-white text-[#012D1D] shadow-xs border border-[#E8E2D9]'
                  : 'text-gray-500 hover:text-[#012D1D]'
              }`}
            >
              <Headphones className="w-3.5 h-3.5 text-[#8E4E14]" />
              Human Support
            </button>
          </div>

          {/* Assigned Salesman Banner (Human mode only) */}
          {mode === 'human' && assignedSalesman && (
            <div className="px-4 py-2 bg-[#F7F4EF] border-b border-[#E8E2D9] flex items-center justify-between text-xs text-[#012D1D]">
              <div className="flex items-center gap-2">
                <UserCheck className="w-3.5 h-3.5 text-[#8E4E14]" />
                <span className="font-medium">Rep:</span>
                <span className="font-semibold">{assignedSalesman.name}</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800">
                Online
              </span>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF9F6]">
            {mode === 'ai' ? (
              <>
                {/* Welcome Card */}
                <div className="rounded-2xl bg-white border border-[#E8E2D9] p-3.5 shadow-2xs space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#012D1D] text-[#FFAB69]">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-semibold text-[#012D1D]">
                      {user ? `Hi ${user.name?.split(' ')[0]}! ` : 'Welcome to Glome! '}
                      How can I help?
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-gray-600">
                    Ask me about shoes, clothing, sizes, stock, active promo codes, shipping, or 14-day returns — even
                    without signing in.
                  </p>
                </div>

                {/* Starter Prompt Chips when empty */}
                {aiMessages.length === 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {DEFAULT_STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendAiPrompt(prompt)}
                        className="rounded-full border border-[#8E4E14]/25 bg-white px-3 py-1.5 text-[11px] font-medium text-[#012D1D] hover:border-[#8E4E14] hover:bg-[#F7F4EF] transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}

                {/* Conversation History */}
                {aiMessages.map((msg) => (
                  <div key={msg.id} className="space-y-2">
                    {msg.role === 'user' ? (
                      <div className="flex justify-end">
                        <div className="max-w-[82%] rounded-2xl rounded-br-xs px-3.5 py-2.5 bg-[#012D1D] text-white text-xs shadow-sm">
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-start">
                        <div className="max-w-[90%] rounded-2xl rounded-bl-xs px-3.5 py-2.5 bg-white border border-gray-200 text-xs shadow-2xs space-y-2.5">
                          <div className="flex items-center gap-1.5 text-[10px] text-[#8E4E14] font-semibold">
                            <Sparkles className="w-3 h-3" />
                            <span>Glome AI Guide</span>
                          </div>
                          <FormattedReply text={msg.content} onNavigate={() => setIsOpen(false)} />

                          {/* Inline RAG Product Recommendations */}
                          {msg.recommendations?.length > 0 && (
                            <div className="pt-1 space-y-1.5">
                              {msg.recommendations.map((product) => (
                                <ProductSuggestionCard
                                  key={product.slug}
                                  product={product}
                                  onNavigate={() => setIsOpen(false)}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Typing Indicator */}
                {aiMutation.isPending && (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-xs px-3.5 py-2.5 bg-white border border-gray-200 text-[11px] text-gray-500 shadow-2xs">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8E4E14]" />
                      <span>Searching Glome catalog & policies...</span>
                    </div>
                  </div>
                )}

                {/* Follow-up Suggestion Chips */}
                {aiMessages.length > 0 && !aiMutation.isPending && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeSuggestions.slice(0, 3).map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendAiPrompt(prompt)}
                        className="rounded-full border border-[#8E4E14]/20 bg-white px-2.5 py-1 text-[10.5px] font-medium text-[#012D1D] hover:border-[#8E4E14] hover:bg-[#F7F4EF] transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : !user ? (
              /* Human Support tab for Guests */
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3 text-gray-600">
                <Headphones className="w-10 h-10 text-gray-400 stroke-[1.5]" />
                <h4 className="text-sm font-semibold text-[#012D1D]">Direct Store Support</h4>
                <p className="text-xs leading-relaxed text-gray-500">
                  Sign in to message a human representative directly about your personal orders, exchanges, or custom
                  requests.
                </p>
                <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                  <Link
                    to="/login"
                    onClick={() => setIsOpen(false)}
                    className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-semibold bg-[#8E4E14] text-white hover:bg-[#743e0f] transition-colors shadow-sm"
                  >
                    Sign In for Human Support
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMode('ai')}
                    className="inline-flex items-center px-3 py-2 rounded-xl text-xs font-semibold text-[#012D1D] bg-white border border-gray-200 hover:bg-[#F7F4EF] transition-colors cursor-pointer"
                  >
                    Ask AI Guide Now
                  </button>
                </div>
              </div>
            ) : humanLoading ? (
              <div className="h-full flex items-center justify-center text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#8E4E14]" />
              </div>
            ) : humanMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-2 text-gray-500">
                <MessageCircle className="w-8 h-8 text-gray-300 stroke-[1.5]" />
                <p className="text-xs font-medium text-gray-700">No support messages yet</p>
                <p className="text-[11px] leading-relaxed text-gray-400 max-w-xs">
                  Send a message to our support team for order updates, custom requests, or exchange follow-ups.
                </p>
              </div>
            ) : (
              humanMessages.map((item) => (
                <div key={item._id} className="space-y-2">
                  <div className="flex justify-end">
                    <div className="max-w-[80%] rounded-2xl rounded-br-xs px-3.5 py-2.5 bg-[#012D1D] text-white text-xs shadow-sm">
                      <p className="whitespace-pre-wrap">{item.message}</p>
                      <span className="block text-[10px] text-emerald-200/60 mt-1 text-right">
                        {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                  {item.replies?.map((reply, idx) => (
                    <div key={idx} className="flex justify-start">
                      <div className="max-w-[80%] rounded-2xl rounded-bl-xs px-3.5 py-2.5 bg-white border border-gray-200 text-[#012D1D] text-xs shadow-2xs">
                        <div className="flex items-center gap-1.5 text-[10px] text-[#8E4E14] font-semibold mb-1">
                          <span>{assignedSalesman?.name || 'Concierge Support'}</span>
                        </div>
                        <p className="whitespace-pre-wrap text-gray-800">{reply.body}</p>
                        <span className="block text-[10px] text-gray-400 mt-1">
                          {new Date(reply.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Footer Input */}
          {mode === 'ai' ? (
            <form onSubmit={handleAiSubmit} className="p-3 pb-safe sm:pb-3 bg-white border-t border-gray-100 flex items-center gap-2">
              <input
                type="text"
                aria-label="Ask Glome AI Guide"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="Ask about shoes or shipping..."
                className="flex-1 min-h-11 sm:min-h-0 px-3.5 py-2.5 text-base sm:text-xs bg-[#FAF9F6] border border-gray-200 rounded-xl focus:outline-none focus:border-[#8E4E14] focus:ring-1 focus:ring-[#8E4E14]"
                disabled={aiMutation.isPending}
                maxLength={1000}
              />
              <button
                type="submit"
                disabled={!aiInput.trim() || aiMutation.isPending}
                className="grid size-11 sm:size-10 shrink-0 place-items-center rounded-xl bg-[#8E4E14] text-white hover:bg-[#743e0f] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm cursor-pointer"
                aria-label="Send message to AI Guide"
              >
                {aiMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
              </button>
            </form>
          ) : (
            user && (
              <form
                onSubmit={handleHumanSubmit}
                className="p-3 pb-safe sm:pb-3 bg-white border-t border-gray-100 flex items-center gap-2"
              >
                <input
                  type="text"
                  aria-label="Message store support"
                  value={humanInput}
                  onChange={(e) => setHumanInput(e.target.value)}
                  placeholder="Message store support..."
                  className="flex-1 min-h-11 sm:min-h-0 px-3.5 py-2.5 text-base sm:text-xs bg-[#FAF9F6] border border-gray-200 rounded-xl focus:outline-none focus:border-[#8E4E14] focus:ring-1 focus:ring-[#8E4E14]"
                  disabled={humanMutation.isPending}
                />
                <button
                  type="submit"
                  disabled={!humanInput.trim() || humanMutation.isPending}
                  className="grid size-11 sm:size-10 shrink-0 place-items-center rounded-xl bg-[#8E4E14] text-white hover:bg-[#743e0f] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm cursor-pointer"
                  aria-label="Send message to Human Support"
                >
                  {humanMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
                </button>
              </form>
            )
          )}
      </div>
    </div>
  );
}
