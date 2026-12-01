import React, { useState, useRef, useEffect } from 'react';
import { adminApi } from '../../services/adminApi.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import {
  Bot,
  X,
  Send,
  Sparkles,
  RefreshCw,
  Database,
  RotateCcw,
  Maximize2,
  Minimize2,
  Lightbulb,
} from 'lucide-react';

// Định dạng văn bản phản hồi của AI để làm nổi bật các số liệu và tiêu đề quan trọng
const renderFormattedMessage = (text) => {
  if (!text) return null;
  const lines = String(text).split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <div key={lineIdx} className={line.trim() === '' ? 'h-2' : 'leading-relaxed'}>
        {parts.map((part, partIdx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={partIdx} className="font-bold text-[#133146]">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <span key={partIdx}>{part}</span>;
        })}
      </div>
    );
  });
};

// Trợ lý AI học sâu dành riêng cho Quản trị viên (Admin)
export const Chatbot = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [focusMode, setFocusMode] = useState('all');
  const { user } = useAuth();

  const adminUserId = user?.NguoiDungId || user?.userId || 'admin';
  const storageKey = `bookora_admin_ai_history_${adminUserId}`;

  const initialBotMessage = {
    sender: 'bot',
    text: 'Xin chào Quản trị viên Bookora! Tôi là **Trợ lý AI Phân tích Dữ liệu & Vận hành Cửa hàng (Cloudflare Workers AI)** được kết nối trực tiếp với dữ liệu SQL Server thời gian thực.\n\nTôi có thể giúp bạn:\n• **Tóm tắt doanh thu & Xu hướng:** Phân tích doanh thu, tỷ lệ hoàn thành/hủy đơn, nhận diện các đầu truyện bán chạy nhất.\n• **Cảnh báo vận hành:** Phát hiện các đầu truyện sắp hết hàng (tồn kho dưới 5 cuốn), đơn hàng bị hủy nhiều, khiếu nại chờ xử lý.\n• **Soạn thảo nội dung nhanh:** Viết mô tả truyện mới chuẩn SEO, thông báo khuyến mãi hấp dẫn, hoặc soạn tin nhắn phản hồi khiếu nại chu đáo cho khách.\n\nBạn muốn tôi phân tích hoặc soạn thảo nội dung gì hôm nay?',
    time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    source: 'Cloudflare Workers AI + SQL Server Live DB',
  };

  // Khôi phục lịch sử chat an toàn từ sessionStorage theo tài khoản Admin
  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.warn('Lỗi đọc lịch sử Admin Chat từ sessionStorage:', e);
    }
    return [initialBotMessage];
  });

  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([
    'Báo cáo truyện bán chạy nhất và cảnh báo tồn kho dưới 5 cuốn',
    'Phân tích tỷ lệ hủy đơn hàng và khiếu nại đang chờ xử lý',
    'Gợi ý chương trình khuyến mãi tăng doanh số tháng này',
    'Viết mô tả hấp dẫn cho một bộ truyện tranh mới nhập kho',
  ]);
  const chatEndRef = useRef(null);

  // Các chế độ tập trung phân tích chuyên sâu của AI
  const focusModes = [
    { id: 'all', label: 'Tổng hợp CSDL' },
    { id: 'revenue', label: 'Đánh giá Doanh thu' },
    { id: 'inventory', label: 'Phân tích Shop & Kho' },
    { id: 'strategy', label: 'Gợi ý Chiến lược' },
    { id: 'support', label: 'Tư vấn Khiếu nại' },
  ];

  // Đồng bộ lịch sử khi tài khoản Admin thay đổi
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
      console.warn('Lỗi đồng bộ lịch sử Admin theo user:', e);
    }
    setMessages([initialBotMessage]);
  }, [storageKey]);

  // Lưu lịch sử vào sessionStorage mỗi khi có tin nhắn mới
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages));
    } catch (e) {
      console.warn('Lỗi lưu lịch sử Admin Chat vào sessionStorage:', e);
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, loading]);

  // Làm mới cuộc trò chuyện về trạng thái ban đầu
  const handleResetChat = () => {
    try {
      sessionStorage.removeItem(storageKey);
    } catch (e) {
      console.warn('Lỗi xóa lịch sử Admin Chat:', e);
    }
    setMessages([
      {
        ...initialBotMessage,
        time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  // Gửi câu hỏi cùng lịch sử hội thoại và chế độ phân tích lên máy chủ AI kèm dữ liệu CSDL_Bookora
  const sendQuestion = async (questionText) => {
    const text = (questionText || inputText).trim();
    if (!text || loading) return;

    if (text.length > 4000) {
      alert('Nội dung tin nhắn không được vượt quá 4.000 ký tự.');
      return;
    }

    const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const updatedHistory = [...messages, { sender: 'user', text, time: now }];
    setMessages(updatedHistory);
    setInputText('');
    setLoading(true);

    try {
      const res = await adminApi.sendChatMessage(text, updatedHistory.slice(-12), focusMode);
      const replyTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      if (Array.isArray(res.data?.suggestions) && res.data.suggestions.length > 0) {
        setSuggestions(res.data.suggestions);
      }
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: res.data?.reply || 'Tôi đã ghi nhận và phân tích yêu cầu của bạn.',
          time: replyTime,
          source: res.data?.source || 'Cloudflare Workers AI + Bookora Live DB',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: 'Hiện tại kết nối với máy chủ AI đang bận, vui lòng thử lại sau giây lát.',
          time: now,
          source: 'Hệ thống',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Xử lý sự kiện khi người dùng nhấn nút gửi tin nhắn
  const handleFormSubmit = (e) => {
    e.preventDefault();
    sendQuestion(inputText);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {/* Nút tròn mở hộp thoại trợ lý AI ở góc dưới bên phải màn hình */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="w-14 h-14 rounded-full bg-[#ef7a34] hover:bg-[#d86621] text-white shadow-xl flex items-center justify-center transition transform hover:scale-105 cursor-pointer relative border-2 border-white"
          title="Mở Trợ lý AI Quản Trị Bookora (Cloudflare Workers AI)"
        >
          <Bot size={26} />
          <span className="absolute -top-1 -right-1 px-1.5 py-0.5 bg-[#133146] text-white text-[9px] font-black rounded-full border border-white shadow-xs">
            AI
          </span>
        </button>
      )}

      {/* Cửa sổ trò chuyện và phân tích chuyên sâu trực tuyến với trợ lý AI Cloudflare Workers */}
      {isOpen && (
        <div
          className={`${
            isExpanded
              ? 'w-[92vw] sm:w-[640px] h-[82vh] max-h-[760px]'
              : 'w-[380px] sm:w-[450px] h-[600px] max-h-[85vh]'
          } bg-white rounded-2xl shadow-2xl border border-orange-200 flex flex-col overflow-hidden transition-all duration-200`}
        >
          <div className="bg-[#ef7a34] text-white px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
                <Sparkles size={18} className="text-white" />
              </div>
              <div>
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <span>Bookora Deep AI</span>
                  <span className="px-1.5 py-0.5 text-[9px] font-extrabold bg-[#133146] text-white rounded-md">
                    Cloudflare Workers AI
                  </span>
                </div>
                <div className="text-[10px] text-orange-50 flex items-center gap-1 mt-0.5">
                  <Database size={10} />
                  <span>Đồng bộ thời gian thực SQL Server BookoraDB</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetChat}
                title="Làm mới cuộc trò chuyện"
                className="text-white/85 hover:text-white cursor-pointer p-1.5 rounded-lg hover:bg-white/15 transition"
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                title={isExpanded ? 'Thu nhỏ cửa sổ' : 'Mở rộng cửa sổ phân tích'}
                className="text-white/85 hover:text-white cursor-pointer p-1.5 rounded-lg hover:bg-white/15 transition"
              >
                {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Đóng cửa sổ"
                className="text-white/85 hover:text-white cursor-pointer p-1.5 rounded-lg hover:bg-white/15 transition"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Thanh chọn chế độ tập trung phân tích dữ liệu chuyên sâu */}
          <div className="px-3 py-1.5 bg-[#133146] text-white flex items-center gap-1.5 overflow-x-auto">
            {focusModes.map((mode) => (
              <button
                key={mode.id}
                type="button"
                disabled={loading}
                onClick={() => setFocusMode(mode.id)}
                className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  focusMode === mode.id
                    ? 'bg-[#ef7a34] text-white shadow-xs'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Danh sách tin nhắn hỏi đáp và đánh giá dữ liệu giữa Admin và AI */}
          <div className="flex-1 p-3.5 overflow-y-auto space-y-3 bg-[#fffaf5] text-xs">
            {messages.map((m, index) => (
              <div
                key={index}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] px-3.5 py-2.5 rounded-2xl leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#ef7a34] text-white rounded-br-xs whitespace-pre-line'
                      : 'bg-white text-slate-800 border border-orange-200/80 rounded-bl-xs shadow-2xs'
                  }`}
                >
                  {m.sender === 'user' ? m.text : renderFormattedMessage(m.text)}
                </div>
                <div className="flex items-center gap-1.5 mt-1 px-1">
                  <span className="text-[10px] text-slate-400">{m.time}</span>
                  {m.sender === 'bot' && m.source && (
                    <span className="text-[9px] font-semibold text-[#d96118] bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200">
                      {m.source}
                    </span>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#d96118] bg-white border border-orange-200 px-3 py-2.5 rounded-xl w-fit shadow-2xs">
                <RefreshCw size={13} className="animate-spin text-[#ef7a34]" />
                <span>Trợ lý AI đang truy vấn CSDL_Bookora, phân tích sâu và tổng hợp gợi ý...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Thanh phím tắt gợi ý câu hỏi phân tích thông minh theo ngữ cảnh */}
          <div className="px-3 py-2 bg-white border-t border-orange-100 flex items-center gap-1.5 overflow-x-auto">
            <Lightbulb size={13} className="text-[#ef7a34] shrink-0" />
            {suggestions.map((item, idx) => (
              <button
                key={idx}
                type="button"
                disabled={loading}
                onClick={() => sendQuestion(item)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-orange-50 hover:bg-orange-100 disabled:opacity-40 disabled:cursor-not-allowed text-[#d96118] border border-orange-200 text-[11px] font-medium transition cursor-pointer"
              >
                {item}
              </button>
            ))}
          </div>

          {/* Khung nhập văn bản câu hỏi hoặc giao tiếp tự nhiên gửi cho AI */}
          <form
            noValidate
            onSubmit={handleFormSubmit}
            className="p-2.5 bg-white border-t border-orange-200 flex flex-col gap-1.5"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={4000}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Trò chuyện, yêu cầu đánh giá, phân tích hoặc gợi ý từ CSDL_Bookora..."
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:border-[#ef7a34]"
              />
              <button
                type="submit"
                disabled={loading || !inputText.trim()}
                className="p-2 rounded-xl bg-[#ef7a34] hover:bg-[#d86621] disabled:opacity-50 disabled:cursor-not-allowed text-white cursor-pointer transition"
              >
                <Send size={15} />
              </button>
            </div>

            {/* Bộ đếm ký tự & cảnh báo giới hạn 4.000 ký tự */}
            {inputText.length > 0 && (
              <div className="flex justify-end px-1">
                <span
                  className={`text-[10px] ${
                    inputText.length > 3800
                      ? 'text-rose-600 font-bold'
                      : inputText.length > 3200
                      ? 'text-amber-600 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  {inputText.length.toLocaleString()} / 4.000 ký tự
                </span>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
};

export default Chatbot;
