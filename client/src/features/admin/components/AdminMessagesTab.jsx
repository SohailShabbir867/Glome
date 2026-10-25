import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Send,
  Phone,
  Mail,
  Loader2,
  Inbox,
} from 'lucide-react';
import { get, post } from '@/lib/api';
import { toast } from 'sonner';

export default function AdminMessagesTab() {
  const [selectedId, setSelectedId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [search, setSearch] = useState('');
  const queryClient = useQueryClient();

  const { data: messagesData, isLoading } = useQuery({
    queryKey: ['staffMessages'],
    queryFn: async () => {
      const res = await get('/staff/messages?limit=50');
      return res.data;
    },
    refetchInterval: 10000,
  });

  const rawMessages = messagesData || [];

  const conversations = rawMessages.map((msg) => {
    const thread = [
      {
        sender: 'customer',
        text: msg.message,
        time: new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      ...(msg.replies || []).map((r) => ({
        sender: 'admin',
        text: r.body,
        time: new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      })),
    ];

    const initials = (msg.name || 'CU')
      .split(' ')
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

    return {
      id: msg._id,
      customer: msg.name,
      email: msg.email,
      phone: msg.phone || 'Direct Customer Chat',
      avatar: initials,
      topic: msg.subject || 'Customer Inquiries & Concierge',
      status: msg.status,
      unread: msg.status === 'open',
      time: new Date(msg.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' }),
      messages: thread,
    };
  });

  const filteredConversations = conversations.filter(
    (c) =>
      c.customer.toLowerCase().includes(search.toLowerCase()) ||
      c.topic.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase())
  );

  const activeConv = filteredConversations.find((c) => c.id === selectedId) || filteredConversations[0] || null;

  const replyMutation = useMutation({
    mutationFn: async ({ id, text }) => {
      const res = await post(`/staff/messages/${id}/reply`, { body: text });
      return res.data;
    },
    onSuccess: () => {
      toast.success('Reply sent to customer');
      setReplyText('');
      queryClient.invalidateQueries({ queryKey: ['staffMessages'] });
    },
    onError: (err) => {
      toast.error(err?.message || 'Failed to send reply');
    },
  });

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!replyText.trim() || !activeConv || replyMutation.isPending) return;
    replyMutation.mutate({ id: activeConv.id, text: replyText.trim() });
  };

  const handleQuickReply = (text) => {
    setReplyText(text);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="font-serif text-2xl font-bold text-[#14211d]">
          Contacts & Customer Communications
        </h2>
        <p className="text-xs text-gray-500 mt-1">
          Real-time inquiries, customer support desk, exchange communications, and dispatch notifications.
        </p>
      </div>

      {/* 2-Pane Chat Layout */}
      <div className="rounded-3xl bg-white border border-gray-200/80 shadow-2xs overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[620px]">
        {/* Left Pane: Conversation List (4 Cols) */}
        <div className="md:col-span-5 lg:col-span-4 border-r border-gray-100 flex flex-col bg-[#fcfdfd]">
          <div className="p-4 border-b border-gray-100">
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-3 min-h-[44px] text-xs text-[#14211d] placeholder-gray-400 focus:border-[#012D1D] focus:outline-none"
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-gray-50">
            {isLoading ? (
              <div className="p-8 text-center text-gray-400">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#012D1D]" />
                <span className="text-xs">Loading customer conversations...</span>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-gray-400">
                <Inbox className="w-8 h-8 mx-auto mb-2 stroke-[1.5] text-gray-300" />
                <p className="text-xs font-semibold text-gray-600">No conversations found</p>
                <p className="text-[11px] text-gray-400 mt-1">Customer chats and store contact forms will appear here in real-time.</p>
              </div>
            ) : (
              filteredConversations.map((c) => {
                const isSelected = c.id === activeConv?.id;
                const lastMsg = c.messages[c.messages.length - 1];

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-4 transition-all cursor-pointer flex items-start gap-3 ${
                      isSelected ? 'bg-emerald-50/60 border-l-4 border-[#012D1D]' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="h-10 w-10 rounded-full bg-emerald-100 text-[#012D1D] flex items-center justify-center font-extrabold text-xs shrink-0 mt-0.5">
                      {c.avatar}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="font-bold text-xs text-[#14211d] truncate">{c.customer}</span>
                        <span className="text-xs text-gray-400 shrink-0">{c.time}</span>
                      </div>
                      <div className="font-medium text-xs text-[#012D1D] truncate">{c.topic}</div>
                      <p className="text-xs text-gray-500 truncate mt-0.5">{lastMsg?.text}</p>
                    </div>
                    {c.unread && (
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0 mt-2" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Live Chat Window (8 Cols) */}
        <div className="md:col-span-7 lg:col-span-8 flex flex-col justify-between bg-white">
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-gray-400">
              <Mail className="w-12 h-12 stroke-[1.5] text-gray-300 mb-3" />
              <h4 className="text-sm font-semibold text-gray-700">Select a Conversation</h4>
              <p className="text-xs text-gray-400 max-w-sm mt-1">
                Choose a customer thread from the left to view messages and send real-time replies.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between bg-[#fcfdfd]">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-[#012D1D] text-white flex items-center justify-center font-extrabold text-xs">
                    {activeConv.avatar}
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-[#14211d]">{activeConv.customer}</h4>
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <Mail className="h-3 w-3 text-emerald-600" />
                      <span>{activeConv.email}</span>
                      <span>•</span>
                      <span className="text-emerald-700 font-semibold">{activeConv.topic}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`mailto:${activeConv.email}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] rounded-xl bg-emerald-50 text-[#012D1D] font-bold text-xs hover:bg-[#012D1D] hover:text-white transition-all cursor-pointer"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Email Customer</span>
                  </a>
                </div>
              </div>

              {/* Chat Message Bubble History */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-gray-50/40">
                {activeConv.messages.map((m, idx) => {
                  const isAdminMsg = m.sender === 'admin';
                  return (
                    <div
                      key={idx}
                      className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl p-3.5 text-xs shadow-2xs leading-relaxed ${
                          isAdminMsg
                            ? 'bg-[#012D1D] text-white rounded-br-xs'
                            : 'bg-white text-[#14211d] border border-gray-100 rounded-bl-xs'
                        }`}
                      >
                        {m.text}
                      </div>
                      <span className="text-xs text-gray-400 mt-1 px-1">{m.time}</span>
                    </div>
                  );
                })}
              </div>

              {/* Quick Replies & Input Bar */}
              <div className="p-4 border-t border-gray-100 space-y-3 bg-white">
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <span className="text-xs text-gray-400 font-bold shrink-0">Quick Templates:</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickReply(
                        'Yes! We have size 42 in stock and our warehouse can dispatch it today.'
                      )
                    }
                    className="px-2.5 py-1 min-h-[44px] rounded-lg bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-[#012D1D] text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                  >
                    Available in Stock
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickReply(
                        'Your order is packed and will be picked up by the courier this afternoon.'
                      )
                    }
                    className="px-2.5 py-1 min-h-[44px] rounded-lg bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-[#012D1D] text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                  >
                    Courier Pick Up
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickReply(
                        'We have approved your size exchange request. A return label is being generated.'
                      )
                    }
                    className="px-2.5 py-1 min-h-[44px] rounded-lg bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-[#012D1D] text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
                  >
                    Exchange Approved
                  </button>
                </div>

                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type your response to the customer..."
                    className="flex-1 rounded-xl border border-gray-200 py-2.5 px-4 min-h-[44px] text-xs text-[#14211d] placeholder-gray-400 focus:border-[#012D1D] focus:outline-none"
                    disabled={replyMutation.isPending}
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim() || replyMutation.isPending}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#012D1D] text-white px-5 py-2.5 min-h-[44px] text-xs font-bold hover:bg-[#124e3b] disabled:opacity-40 transition-all cursor-pointer shadow-md shrink-0"
                  >
                    {replyMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Send</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
