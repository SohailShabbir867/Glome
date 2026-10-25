import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import {
  MessageCircle,
  X,
  Send,
  UserCheck,
  Headphones,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { get, post } from '@/lib/api';
import { toast } from 'sonner';

export default function CustomerSupportChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef(null);
  const queryClient = useQueryClient();

  const user = useSelector((state) => state.auth.user);

  // Poll chat history every 10 seconds if chat window is open and user is logged in
  const { data, isLoading } = useQuery({
    queryKey: ['customerChat'],
    queryFn: async () => {
      const res = await get('/messages/mine');
      return res.data;
    },
    enabled: !!user && isOpen,
    refetchInterval: isOpen ? 10000 : false,
  });

  const chatData = data || { assignedSalesman: null, messages: [] };
  const messages = chatData.messages || [];
  const assignedSalesman = chatData.assignedSalesman;

  const sendMutation = useMutation({
    mutationFn: async (message) => {
      const res = await post('/messages/chat', { message });
      return res.data;
    },
    onSuccess: () => {
      setInputText('');
      queryClient.invalidateQueries({ queryKey: ['customerChat'] });
    },
    onError: (err) => {
      toast.error(err?.message || 'Could not send message. Please try again.');
    },
  });

  const handleSend = (e) => {
    e.preventDefault();
    if (!inputText.trim() || sendMutation.isPending) return;
    sendMutation.mutate(inputText.trim());
  };

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages]);

  return (
    <div className="fixed bottom-6 right-6 z-50 font-sans">
      {/* Floating Trigger Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="group relative flex items-center gap-3 px-4 py-3.5 rounded-full bg-[#012D1D] text-white shadow-2xl hover:bg-[#023e28] transition-all duration-300 hover:scale-105 active:scale-95 border border-[#8E4E14]/30"
          aria-label="Open Customer Concierge Chat"
        >
          <div className="relative">
            <MessageCircle className="w-5 h-5 text-[#FFAB69]" />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 rounded-full animate-pulse" />
          </div>
          <span className="text-xs font-medium tracking-wide pr-1">Concierge & Sales Support</span>
        </button>
      )}

      {/* Floating Chat Window */}
      {isOpen && (
        <div className="w-[360px] sm:w-[400px] h-[540px] rounded-3xl bg-white shadow-2xl border border-gray-200/90 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-200">
          {/* Header */}
          <div className="px-5 py-4 bg-[#012D1D] text-white flex items-center justify-between border-b border-emerald-900/60">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center text-[#FFAB69] border border-white/10">
                <Headphones className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold tracking-wide flex items-center gap-1.5">
                  Glome Concierge
                  <Sparkles className="w-3 h-3 text-[#FFAB69]" />
                </h3>
                <p className="text-[11px] text-emerald-200/80">
                  {assignedSalesman
                    ? `Dedicated Rep: ${assignedSalesman.name}`
                    : 'Personal Footwear & Style Concierge'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-xl hover:bg-white/10 text-emerald-200 hover:text-white transition-colors"
              aria-label="Close Chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Assigned Salesman Card */}
          {assignedSalesman && (
            <div className="px-4 py-2.5 bg-[#F7F4EF] border-b border-[#E8E2D9] flex items-center justify-between text-xs text-[#012D1D]">
              <div className="flex items-center gap-2">
                <UserCheck className="w-3.5 h-3.5 text-[#8E4E14]" />
                <span className="font-medium">Assigned Representative:</span>
                <span className="font-semibold">{assignedSalesman.name}</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800">
                Online
              </span>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF9F6]">
            {!user ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3 text-gray-600">
                <Headphones className="w-10 h-10 text-gray-400 stroke-[1.5]" />
                <h4 className="text-sm font-semibold text-[#012D1D]">Direct Staff Support</h4>
                <p className="text-xs leading-relaxed text-gray-500">
                  Sign in to chat directly with your assigned salesman for order updates, sizing guidance, and custom requests.
                </p>
                <Link
                  to="/login"
                  onClick={() => setIsOpen(false)}
                  className="mt-2 inline-flex items-center px-4 py-2 rounded-xl text-xs font-semibold bg-[#8E4E14] text-white hover:bg-[#743e0f] transition-colors shadow-sm"
                >
                  Sign In to Start Chat
                </Link>
              </div>
            ) : isLoading ? (
              <div className="h-full flex items-center justify-center text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#8E4E14]" />
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-2 text-gray-500">
                <MessageCircle className="w-8 h-8 text-gray-300 stroke-[1.5]" />
                <p className="text-xs font-medium text-gray-700">No messages yet</p>
                <p className="text-[11px] leading-relaxed text-gray-400 max-w-xs">
                  Ask us anything about sizing, product availability, custom orders, or your deliveries.
                </p>
              </div>
            ) : (
              messages.map((item) => (
                <div key={item._id} className="space-y-2">
                  {/* Customer Question Bubble */}
                  <div className="flex justify-end">
                    <div className="max-w-[80%] rounded-2xl rounded-br-xs px-3.5 py-2.5 bg-[#012D1D] text-white text-xs shadow-sm">
                      <p className="whitespace-pre-wrap">{item.message}</p>
                      <span className="block text-[10px] text-emerald-200/60 mt-1 text-right">
                        {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>

                  {/* Staff Replies */}
                  {item.replies && item.replies.map((reply, idx) => (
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
          {user && (
            <form onSubmit={handleSend} className="p-3 bg-white border-t border-gray-100 flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask your assigned salesman..."
                className="flex-1 px-3.5 py-2.5 text-xs bg-[#FAF9F6] border border-gray-200 rounded-xl focus:outline-none focus:border-[#8E4E14] focus:ring-1 focus:ring-[#8E4E14]"
                disabled={sendMutation.isPending}
              />
              <button
                type="submit"
                disabled={!inputText.trim() || sendMutation.isPending}
                className="p-2.5 rounded-xl bg-[#8E4E14] text-white hover:bg-[#743e0f] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                aria-label="Send message"
              >
                {sendMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
