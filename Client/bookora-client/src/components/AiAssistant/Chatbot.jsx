import React, { useState, useRef, useEffect } from 'react';
import { Bot, Send, X, Sparkles, ShoppingCart, Minimize2, Maximize2, RotateCcw } from 'lucide-react';
import { customerApi } from '../../services/customerApi.js';
import { useCart } from '../../contexts/CartContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import styles from './Chatbot.module.css';

// Hàm render định dạng Markdown cơ bản (in đậm **text**, danh sách gạch đầu dòng, số thứ tự, thẻ sách)
const renderFormattedMessage = (text) => {
  if (!text) return null;
  const lines = String(text).split('\n');

  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={lineIdx} className="h-2" />;
    }

    const isBullet = /^[•\-\*]\s+/.test(trimmed);
    const isNumbered = /^\d+\.\s+/.test(trimmed);
    const content = trimmed.replace(/^[•\-\*]\s+/, '').replace(/^\d+\.\s+/, '');

    // Tách văn bản theo **in đậm** và [BOOK:ID]
    const parts = (isBullet || isNumbered ? content : line).split(/(\*\*.*?\*\*|\[BOOK:\d+\])/g);

    const renderedParts = parts.map((part, partIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={partIdx} className="font-bold text-orange-950">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (/^\[BOOK:\d+\]$/.test(part)) {
        return (
          <span
            key={partIdx}
            className="inline-block px-1.5 py-0.2 mx-0.5 text-[10px] font-bold bg-orange-100 text-orange-700 rounded border border-orange-200"
          >
            📖 Sách
          </span>
        );
      }
      return <span key={partIdx}>{part}</span>;
    });

    if (isBullet) {
      return (
        <div key={lineIdx} className="flex items-start gap-1.5 ml-1 my-0.5 leading-relaxed">
          <span className="text-orange-500 font-bold shrink-0 leading-tight">•</span>
          <span className="flex-1">{renderedParts}</span>
        </div>
      );
    }

    if (isNumbered) {
      const match = trimmed.match(/^(\d+)\.\s+/);
      const num = match ? match[1] : '';
      return (
        <div key={lineIdx} className="flex items-start gap-1.5 ml-1 my-0.5 leading-relaxed">
          <span className="text-orange-600 font-bold text-xs shrink-0 leading-tight">{num}.</span>
          <span className="flex-1">{renderedParts}</span>
        </div>
      );
    }

    return (
      <div key={lineIdx} className="leading-relaxed">
        {renderedParts}
      </div>
    );
  });
};

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const { addToCart } = useCart();
  const { user } = useAuth();

  const currentUserId = user?.NguoiDungId || user?.userId || null;
  const storageKey = `bookora_customer_ai_history_${currentUserId || 'guest'}`;

  const initialWelcomeMessage = {
    id: 1,
    sender: 'AI',
    text: 'Xin chào! Mình là Bookora AI 📚✨ Bạn đang tìm kiếm truyện tranh, manga, manhwa hay sách thể loại gì? Hãy nói cho mình thể loại hoặc ngân sách nhé!',
    products: []
  };

  // Khôi phục lịch sử chat an toàn từ sessionStorage theo tài khoản
  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.warn('Lỗi đọc lịch sử chat từ sessionStorage:', e);
    }
    return [initialWelcomeMessage];
  });

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Đồng bộ lịch sử khi đổi tài khoản đăng nhập/đăng xuất
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch (e) {
      console.warn('Lỗi đồng bộ lịch sử theo user:', e);
    }
    setMessages([initialWelcomeMessage]);
  }, [storageKey]);

  // Lưu lịch sử vào sessionStorage mỗi khi có tin nhắn mới
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages));
    } catch (e) {
      console.warn('Lỗi lưu lịch sử chat vào sessionStorage:', e);
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      scrollToBottom();
    }
  }, [messages, isOpen, isMinimized, loading]);

  // Làm mới cuộc hội thoại
  const handleResetChat = () => {
    try {
      sessionStorage.removeItem(storageKey);
    } catch (e) {
      console.warn('Lỗi xóa lịch sử chat:', e);
    }
    setMessages([
      {
        ...initialWelcomeMessage,
        id: Date.now()
      }
    ]);
  };

  const handleSend = async (textToSend) => {
    const query = (textToSend || inputMessage).trim();
    if (!query || loading) return;

    const userMsg = {
      id: Date.now(),
      sender: 'NguoiDung',
      text: query,
      products: []
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputMessage('');
    setLoading(true);

    // Chuẩn bị 8-10 tin nhắn gần nhất gửi kèm để AI nhớ ngữ cảnh cuộc trò chuyện
    const historyPayload = nextMessages
      .slice(-10)
      .map(m => ({
        sender: m.sender === 'NguoiDung' ? 'user' : 'assistant',
        text: m.text
      }));

    try {
      const data = await customerApi.askAiAssistant({
        message: query,
        history: historyPayload,
        userId: currentUserId
      });

      const responsePayload = data?.data || data;
      const aiReply = responsePayload?.reply || responsePayload?.Reply || 'Xin lỗi, hiện tại mình chưa thể xử lý yêu cầu này.';
      const suggestedProds = responsePayload?.suggestedProducts || responsePayload?.SuggestedProducts || [];

      const aiMsg = {
        id: Date.now() + 1,
        sender: 'AI',
        text: aiReply,
        products: suggestedProds
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'AI',
          text: 'Rất tiếc đã có lỗi xảy ra khi kết nối trợ lý ảo. Bạn thử hỏi lại lần nữa nhé!',
          products: []
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    'Phí ship & giao hàng',
    'Thanh toán VietQR 24/7',
    'Chính sách đổi trả',
    'Truyện tranh dưới 50k',
    'Manga hành động kịch tính'
  ];

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {/* Floating launcher button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="group flex items-center justify-center w-14 h-14 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 text-white rounded-full shadow-2xl hover:shadow-orange-500/30 hover:scale-110 active:scale-95 transition-all duration-300 border border-white/20"
          title="Trợ Lý Bookora AI"
          aria-label="Trợ Lý Bookora AI"
        >
          <div className="relative flex items-center justify-center">
            <Bot className="w-7 h-7 animate-pulse" />
            <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 rounded-full border-2 border-white"></span>
          </div>
        </button>
      )}

      {/* Chat window popup */}
      {isOpen && (
        <div
          className={`w-[92vw] sm:w-[420px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col transition-all duration-300 ${
            isMinimized ? 'h-14' : 'h-[580px]'
          }`}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 px-4 py-3 text-white flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 bg-white/20 rounded-lg">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  Bookora AI Tư Vấn Truyện
                  <Sparkles className="w-3.5 h-3.5 text-amber-200 fill-amber-200" />
                </h3>
                <p className="text-[11px] text-orange-100 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                  Sẵn sàng gợi ý & tìm kiếm
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetChat}
                className="p-1 hover:bg-white/20 rounded-md transition-all text-white/90"
                title="Làm mới cuộc trò chuyện"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1 hover:bg-white/20 rounded-md transition-all text-white/90"
                title={isMinimized ? 'Mở rộng' : 'Thu nhỏ'}
              >
                {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 hover:bg-white/20 rounded-md transition-all text-white/90"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Message List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/60">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === 'NguoiDung' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl p-3.5 text-sm leading-relaxed ${
                        m.sender === 'NguoiDung'
                          ? 'bg-orange-500 text-white rounded-br-none shadow-sm'
                          : 'bg-white text-slate-800 rounded-bl-none border border-slate-200 shadow-sm'
                      }`}
                    >
                      {m.sender === 'NguoiDung' ? (
                        <div className="whitespace-pre-line">{m.text}</div>
                      ) : (
                        renderFormattedMessage(m.text)
                      )}
                    </div>

                    {/* Product cards embedded in AI response */}
                    {m.products && m.products.length > 0 && (
                      <div className="w-full mt-2 space-y-2">
                        <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          Truyện được đề xuất cho bạn:
                        </p>
                        <div className="grid grid-cols-1 gap-2">
                          {m.products.map((p) => (
                            <div
                              key={p.SanPhamId}
                              className="bg-white border border-orange-200/90 rounded-xl p-2.5 flex items-center justify-between gap-3 shadow-xs hover:shadow-md transition-all"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={p.HinhAnhChinh}
                                  alt={p.TenSanPham}
                                  className="w-12 h-16 object-cover rounded-md flex-shrink-0"
                                />
                                <div className="min-w-0">
                                  <h4 className="text-xs font-bold text-slate-800 truncate">
                                    {p.TenSanPham}
                                  </h4>
                                  <p className="text-[11px] text-slate-500 truncate">{p.TacGia}</p>
                                  <p className="text-xs font-bold text-orange-600 mt-0.5">
                                    {(p.GiaKhuyenMai || p.Gia).toLocaleString()}đ
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => addToCart(p.SanPhamId, 1)}
                                className="flex items-center gap-1 px-2.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold whitespace-nowrap transition-all"
                              >
                                <ShoppingCart className="w-3.5 h-3.5" />
                                Mua ngay
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {loading && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 p-2 bg-white/70 rounded-xl border border-slate-200/50 w-fit">
                    <span className="w-2 h-2 rounded-full bg-orange-500 animate-ping"></span>
                    Bookora AI đang suy nghĩ câu trả lời...
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick suggestions pills */}
              <div className="px-3 py-2 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto no-scrollbar">
                {quickPrompts.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={loading}
                    onClick={() => handleSend(q)}
                    className="text-[11px] px-2.5 py-1 bg-slate-100 hover:bg-orange-100 hover:text-orange-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 rounded-full whitespace-nowrap transition-all border border-slate-200/60"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* Input Form */}
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={1000}
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  placeholder="Hỏi về bộ truyện bạn muốn tìm..."
                  className="flex-1 px-3.5 py-2 text-xs bg-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 border border-transparent"
                />
                <button
                  type="submit"
                  disabled={!inputMessage.trim() || loading}
                  className="p-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl transition-all"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}
