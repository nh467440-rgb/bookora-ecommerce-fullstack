import React, { useState, useEffect, useRef } from 'react';
import { useShopChat } from '../../contexts/ShopChatContext.jsx';
import { 
  MessageCircle, 
  X, 
  Minus, 
  Send, 
  Store, 
  Search, 
  Sparkles, 
  ShieldCheck, 
  CheckCheck,
  Package,
  Clock,
  User,
  Users,
  Phone,
  Mail
} from 'lucide-react';

export default function ShopChatWidget() {
  const {
    isOpen,
    isMinimized,
    setIsMinimized,
    isSeller,
    activeTab,
    setActiveTab,

    // Customer
    activeShop,
    activeProduct,
    conversations,
    messages,
    isLoading,
    isSending,
    totalCustomerUnread,
    selectShop,
    sendMessage,
    clearActiveProduct,

    // Seller
    buyerConversations,
    activeBuyer,
    buyerMessages,
    sellerUnreadCount,
    isLoadingBuyers,
    isLoadingBuyerMessages,
    isSendingSeller,
    selectBuyer,
    sendSellerMessage,

    // General
    totalUnread,
    toggleChat,
    closeChat
  } = useShopChat();

  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const messagesEndRef = useRef(null);

  // Cuộn xuống tin nhắn mới nhất
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, buyerMessages, isOpen, isMinimized, activeTab]);

  // Xử lý gửi tin nhắn
  const handleSend = (e) => {
    e?.preventDefault();
    const text = inputText.trim();
    if (!text && !activeProduct) return;

    if (activeTab === 'buyers') {
      sendSellerMessage(text);
    } else {
      sendMessage(text);
    }
    setInputText('');
  };

  const handleQuickQuestion = (question) => {
    if (activeTab === 'buyers') {
      sendSellerMessage(question);
    } else {
      sendMessage(question);
    }
  };

  // Lọc danh sách hội thoại theo từ khóa tìm kiếm
  const filteredConversations = conversations.filter(c => 
    c.TenCuaHang?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredBuyerConversations = buyerConversations.filter(c => 
    c.HoTen?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.Email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.SoDienThoai?.includes(searchQuery)
  );

  const formatPrice = (price) => {
    if (!price && price !== 0) return '0đ';
    return Number(price).toLocaleString('vi-VN') + 'đ';
  };

  const formatTime = (isoString) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  // Nút mở Chat nổi ở góc phải bên dưới
  if (!isOpen) {
    const displayUnread = isSeller ? sellerUnreadCount : totalUnread;

    return (
      <div className="fixed bottom-[88px] right-6 z-40">
        <button
          type="button"
          onClick={toggleChat}
          className="group relative flex items-center justify-center w-14 h-14 bg-gradient-to-r from-orange-500 via-rose-500 to-pink-500 text-white rounded-full shadow-xl hover:shadow-orange-500/30 hover:scale-110 active:scale-95 transition-all duration-300 cursor-pointer border border-white/20"
          title={isSeller ? "Tư vấn 1-1 với Người Mua" : "Chat trực tiếp 1-1 với Shop"}
          aria-label={isSeller ? "Tư vấn 1-1 với Người Mua" : "Chat trực tiếp 1-1 với Shop"}
        >
          <div className="relative flex items-center justify-center">
            <MessageCircle className="w-7 h-7 transition-transform group-hover:rotate-12" />
            {displayUnread > 0 && (
              <span className="absolute -top-2 -right-2 bg-yellow-400 text-rose-900 font-extrabold text-[10px] min-w-5 h-5 px-1 rounded-full flex items-center justify-center animate-pulse shadow-md border-2 border-white">
                {displayUnread > 9 ? '9+' : displayUnread}
              </span>
            )}
          </div>
        </button>
      </div>
    );
  }

  // Khung Chat khi bị thu nhỏ (Minimized bar)
  if (isMinimized) {
    const minTitle = activeTab === 'buyers'
      ? (activeBuyer ? `Khách: ${activeBuyer.HoTen}` : 'Tin Nhắn Khách Hàng')
      : (activeShop ? `Shop: ${activeShop.TenCuaHang}` : 'Bookora Chat');

    return (
      <div className="fixed bottom-6 right-6 z-50">
        <div className="flex items-center gap-2 bg-slate-900 text-white px-4 py-2.5 rounded-full shadow-2xl border border-slate-700">
          <MessageCircle className="w-4 h-4 text-orange-400" />
          <span className="text-xs font-semibold">{minTitle}</span>
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className="p-1 hover:bg-slate-800 rounded-full text-slate-300 hover:text-white transition-colors cursor-pointer text-xs"
            title="Mở rộng"
          >
            Mở
          </button>
          <button
            type="button"
            onClick={closeChat}
            className="p-1 hover:bg-slate-800 rounded-full text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
            title="Đóng"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {/* Cửa sổ Chat chuẩn Shopee (2 cột: Danh sách & Khung chat 1-1) */}
      <div className="w-[740px] max-w-[95vw] h-[540px] max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-row animate-in fade-in zoom-in-95 duration-200">
        
        {/* ========================================================= */}
        {/* CỘT TRÁI: DANH SÁCH CUỘC TRÒ CHUYỆN                       */}
        {/* ========================================================= */}
        <div className="w-64 sm:w-72 bg-slate-50/80 border-r border-slate-200 flex flex-col shrink-0">
          
          {/* Header cột trái */}
          <div className="p-3 border-b border-slate-200 bg-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-orange-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                  💬
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">
                    {activeTab === 'buyers' ? 'Tin Nhắn Khách Hàng' : 'Tin Nhắn Shop'}
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Tư vấn trực tiếp 1-1
                  </p>
                </div>
              </div>

              {/* Badge số tin mới */}
              {activeTab === 'buyers' ? (
                sellerUnreadCount > 0 && (
                  <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">
                    {sellerUnreadCount} mới
                  </span>
                )
              ) : (
                totalCustomerUnread > 0 && (
                  <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">
                    {totalCustomerUnread} mới
                  </span>
                )
              )}
            </div>
          </div>

          {/* Ô tìm kiếm */}
          <div className="p-2 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'buyers' ? 'Tìm người mua...' : 'Tìm gian hàng...'}
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-orange-500"
              />
            </div>
          </div>

          {/* Danh sách hội thoại */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 no-scrollbar">
            {activeTab === 'buyers' ? (
              /* TAB 1: NGƯỜI MUA CHAT VỚI SHOP (DÀNH CHO SELLER) */
              isLoadingBuyers ? (
                <div className="p-6 text-center text-slate-400 text-xs">Đang tải danh sách người mua...</div>
              ) : filteredBuyerConversations.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs space-y-1">
                  <User className="w-6 h-6 mx-auto text-slate-300 mb-1" />
                  <p className="font-semibold text-slate-600">Chưa có người mua nhắn tin</p>
                  <p className="text-[10px]">Khi khách bấm Chat trên sản phẩm, tin nhắn sẽ hiển thị tại đây.</p>
                </div>
              ) : (
                filteredBuyerConversations.map((buyer) => {
                  const isSelected = activeBuyer?.NguoiDungId === buyer.NguoiDungId;
                  const hasUnread = (buyer.UnreadCount || 0) > 0;

                  return (
                    <button
                      key={buyer.NguoiDungId}
                      type="button"
                      onClick={() => selectBuyer(buyer)}
                      className={`w-full text-left p-3 flex items-start gap-2.5 transition-colors cursor-pointer ${
                        isSelected 
                          ? 'bg-orange-50/80 border-l-4 border-orange-500' 
                          : 'hover:bg-slate-100/70 bg-white'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <img
                          src={buyer.Avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80'}
                          alt={buyer.HoTen}
                          className="w-9 h-9 rounded-full object-cover border border-slate-200"
                          onError={(e) => {
                            e.target.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80';
                          }}
                        />
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-xs truncate ${isSelected ? 'font-bold text-orange-950' : 'font-semibold text-slate-800'}`}>
                            {buyer.HoTen}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatTime(buyer.LastMessageTime)}
                          </span>
                        </div>
                        <p className={`text-[11px] truncate mt-0.5 ${hasUnread ? 'font-bold text-slate-900' : 'text-slate-500'}`}>
                          {buyer.LastSender === 'Shop' ? <span className="text-orange-600 font-semibold">Bạn: </span> : null}
                          {buyer.LastMessage || 'Đã gửi câu hỏi tư vấn'}
                        </p>
                      </div>
                      {hasUnread && (
                        <span className="w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 animate-pulse">
                          {buyer.UnreadCount}
                        </span>
                      )}
                    </button>
                  );
                })
              )
            ) : (
              /* TAB 2: GIAN HÀNG SHOP (DÀNH CHO NGƯỜI MUA) */
              filteredConversations.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs">
                  Chưa có cuộc trò chuyện nào. Hãy chọn &quot;Chat Ngay&quot; ở sản phẩm!
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isSelected = activeShop?.CuaHangId === conv.CuaHangId;
                  return (
                    <button
                      key={conv.CuaHangId}
                      type="button"
                      onClick={() => selectShop(conv)}
                      className={`w-full text-left p-3 flex items-start gap-2.5 transition-colors cursor-pointer ${
                        isSelected 
                          ? 'bg-orange-50/70 border-l-4 border-orange-500' 
                          : 'hover:bg-slate-100/70 bg-white'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <img
                          src={conv.Logo || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=80'}
                          alt={conv.TenCuaHang}
                          className="w-9 h-9 rounded-full object-cover border border-slate-200"
                        />
                        {conv.IsOnline && (
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className={`text-xs truncate ${isSelected ? 'font-bold text-orange-950' : 'font-semibold text-slate-800'}`}>
                            {conv.TenCuaHang}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {formatTime(conv.LastMessageTime)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {conv.LastSender === 'Shop' ? 'Shop: ' : 'Bạn: '}
                          {conv.LastMessage || 'Đang chờ phản hồi...'}
                        </p>
                      </div>
                      {conv.UnreadCount > 0 && (
                        <span className="w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-bold flex items-center justify-center shrink-0">
                          {conv.UnreadCount}
                        </span>
                      )}
                    </button>
                  );
                })
              )
            )}
          </div>
        </div>

        {/* ========================================================= */}
        {/* CỘT PHẢI: KHUNG CHAT 1-1 CHI TIẾT                         */}
        {/* ========================================================= */}
        <div className="flex-1 flex flex-col bg-white overflow-hidden">
          
          {/* TRƯỜNG HỢP 1: SELLER ĐANG CHAT VỚI NGƯỜI MUA */}
          {activeTab === 'buyers' ? (
            activeBuyer ? (
              <>
                {/* Header chat với Người Mua */}
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-white shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <img
                        src={activeBuyer.Avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80'}
                        alt={activeBuyer.HoTen}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200"
                        onError={(e) => {
                          e.target.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80';
                        }}
                      />
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900">{activeBuyer.HoTen}</h4>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        {activeBuyer.SoDienThoai && <span>SĐT: {activeBuyer.SoDienThoai}</span>}
                        {activeBuyer.Email && <span className="truncate max-w-[200px]">{activeBuyer.SoDienThoai ? '• ' : ''}{activeBuyer.Email}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIsMinimized(true)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                      title="Thu nhỏ"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={closeChat}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Đóng chat"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* THÂN TIN NHẮN (SHOP VỚI NGƯỜI MUA) */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F9FA] no-scrollbar">
                  {/* Danh sách tin nhắn */}
                  {isLoadingBuyerMessages ? (
                    <div className="text-center py-6 text-xs text-slate-400">Đang tải cuộc trò chuyện...</div>
                  ) : buyerMessages.length === 0 ? (
                    <div className="text-center py-12 space-y-1">
                      <p className="text-xs text-slate-500 font-medium">Chưa có tin nhắn trong cuộc trò chuyện này.</p>
                      <p className="text-[11px] text-slate-400">Gửi tin nhắn bên dưới để tư vấn trực tiếp cho khách hàng.</p>
                    </div>
                  ) : (
                    buyerMessages.map((msg, index) => {
                      const isMe = msg.NguoiGui === 'Shop';
                      return (
                        <div
                          key={msg.TinNhanId || index}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} space-y-1`}
                        >
                          <div
                            className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-2xs ${
                              isMe
                                ? 'bg-gradient-to-r from-orange-500 to-rose-500 text-white rounded-br-xs'
                                : 'bg-white text-slate-800 border border-slate-200/90 rounded-bl-xs'
                            }`}
                          >
                            {/* Card sản phẩm đính kèm nếu khách hỏi */}
                            {msg.SanPham && (
                              <div className={`mb-2 p-2 rounded-xl border flex items-center gap-2 ${
                                isMe ? 'bg-white/15 border-white/25 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                              }`}>
                                <img
                                  src={msg.SanPham.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=80'}
                                  alt={msg.SanPham.TenSanPham}
                                  className="w-9 h-9 object-cover rounded-md shrink-0 bg-white"
                                />
                                <div className="min-w-0">
                                  <p className="text-[11px] font-bold truncate">{msg.SanPham.TenSanPham}</p>
                                  <span className={`text-[10px] font-bold ${isMe ? 'text-amber-200' : 'text-rose-600'}`}>
                                    {formatPrice(msg.SanPham.GiaKhuyenMai || msg.SanPham.Gia)}
                                  </span>
                                </div>
                              </div>
                            )}

                            <p className="whitespace-pre-wrap">{msg.NoiDung}</p>
                          </div>

                          <span className="text-[10px] text-slate-400 px-1 flex items-center gap-1">
                            {formatTime(msg.NgayTao)}
                            {isMe && <CheckCheck className="w-3 h-3 text-orange-400 inline" />}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* THANH NHẬP PHẢN HỒI CỦA SHOP CHO NGƯỜI MUA */}
                <form noValidate onSubmit={handleSend} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Nhập nội dung tư vấn phản hồi cho Người Mua..."
                    disabled={isSendingSeller}
                    className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-orange-500 focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={isSendingSeller || !inputText.trim()}
                    className="px-4 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" /> Gửi
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col">
                <div className="p-3 border-b border-slate-200 flex items-center justify-end gap-1 bg-white">
                  <button
                    type="button"
                    onClick={() => setIsMinimized(true)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    title="Thu nhỏ"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={closeChat}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Đóng chat"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-2">
                  <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                    <Users className="w-6 h-6 text-orange-500" />
                  </div>
                  <p className="text-xs font-bold text-slate-700">Chưa có người mua nào được chọn</p>
                  <p className="text-[11px] text-slate-400 max-w-xs leading-relaxed">
                    Hãy chọn một người mua trong danh sách bên trái để xem câu hỏi và gửi phản hồi tư vấn trực tiếp 1-1.
                  </p>
                </div>
              </div>
            )
          ) : (
            /* TRƯỜNG HỢP 2: KHÁCH HÀNG ĐANG CHAT VỚI SHOP */
            activeShop ? (
              <>
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-white shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <img
                        src={activeShop.Logo || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100'}
                        alt={activeShop.TenCuaHang}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200"
                      />
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">{activeShop.TenCuaHang}</h4>
                        <span className="text-[10px] bg-emerald-50 text-emerald-700 font-semibold px-1.5 py-0.2 rounded border border-emerald-200">
                          Chính hãng
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-emerald-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>Đang hoạt động (Phản hồi trong vài phút)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIsMinimized(true)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                      title="Thu nhỏ"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={closeChat}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Đóng chat"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* CARD SẢN PHẨM ĐANG HỎI */}
                {activeProduct && (
                  <div className="p-2.5 bg-orange-50/70 border-b border-orange-100 flex items-center justify-between gap-3 animate-in slide-in-from-top-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={activeProduct.HinhAnhChinh || activeProduct.HinhAnh?.[0] || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100'}
                        alt={activeProduct.TenSanPham}
                        className="w-11 h-11 object-cover rounded-lg border border-orange-200 shrink-0 bg-white"
                      />
                      <div className="min-w-0">
                        <p className="text-[10px] text-orange-600 font-bold uppercase tracking-wider">
                          Sản phẩm bạn đang xem
                        </p>
                        <h5 className="text-xs font-bold text-slate-900 truncate">
                          {activeProduct.TenSanPham}
                        </h5>
                        <span className="text-xs font-extrabold text-rose-600">
                          {formatPrice(activeProduct.GiaKhuyenMai || activeProduct.Gia)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => sendMessage(`Tôi muốn được tư vấn về ấn phẩm "${activeProduct.TenSanPham}"`)}
                        className="px-2.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-bold shadow-2xs flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <Send className="w-3 h-3" /> Gửi hỏi Shop
                      </button>
                      <button
                        type="button"
                        onClick={clearActiveProduct}
                        className="p-1 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
                        title="Bỏ đính kèm"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* KHUNG TIN NHẮN CHÍNH */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F9FA] no-scrollbar">
                  <div className="bg-white rounded-xl p-3 border border-slate-200/80 shadow-2xs text-center space-y-1">
                    <div className="flex items-center justify-center gap-1.5 text-orange-600 text-xs font-bold">
                      <ShieldCheck className="w-4 h-4" /> Gian hàng chính hãng Bookora
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Tất cả sách cam kết nguyên seal, đóng gói chống sốc 3 lớp an toàn.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[
                      'Sách còn nguyên seal không Shop?',
                      'Có kèm quà tặng / bookmark không?',
                      'Shop giao hàng trong bao lâu?',
                      'Sản phẩm này còn hàng không?'
                    ].map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleQuickQuestion(q)}
                        className="text-[11px] bg-white hover:bg-orange-50 text-slate-700 hover:text-orange-600 border border-slate-200 hover:border-orange-300 px-2.5 py-1 rounded-full transition-all cursor-pointer shadow-2xs"
                      >
                        {q}
                      </button>
                    ))}
                  </div>

                  {isLoading ? (
                    <div className="text-center py-6 text-xs text-slate-400">Đang tải cuộc trò chuyện...</div>
                  ) : messages.length === 0 ? (
                    <div className="text-center py-6 space-y-2">
                      <div className="w-10 h-10 mx-auto rounded-full bg-orange-100 text-orange-600 flex items-center justify-center">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <p className="text-xs text-slate-600 font-medium">
                        Chào bạn! Bạn có thể nhắn tin hỏi về tình trạng sách, quà tặng kèm hoặc ưu đãi ship nhé!
                      </p>
                    </div>
                  ) : (
                    messages.map((msg, index) => {
                      const isMe = msg.NguoiGui === 'Customer';
                      return (
                        <div
                          key={msg.TinNhanId || index}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} space-y-1`}
                        >
                          <div
                            className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-2xs ${
                              isMe
                                ? 'bg-gradient-to-r from-orange-500 to-rose-500 text-white rounded-br-xs'
                                : 'bg-white text-slate-800 border border-slate-200/90 rounded-bl-xs'
                            }`}
                          >
                            {msg.SanPham && (
                              <div className={`mb-2 p-2 rounded-xl border flex items-center gap-2 ${
                                isMe ? 'bg-white/15 border-white/25 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                              }`}>
                                <img
                                  src={msg.SanPham.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=80'}
                                  alt={msg.SanPham.TenSanPham}
                                  className="w-9 h-9 object-cover rounded-md shrink-0 bg-white"
                                />
                                <div className="min-w-0">
                                  <p className="text-[11px] font-bold truncate">{msg.SanPham.TenSanPham}</p>
                                  <span className={`text-[10px] font-bold ${isMe ? 'text-amber-200' : 'text-rose-600'}`}>
                                    {formatPrice(msg.SanPham.GiaKhuyenMai || msg.SanPham.Gia)}
                                  </span>
                                </div>
                              </div>
                            )}

                            <p className="whitespace-pre-wrap">{msg.NoiDung}</p>
                          </div>

                          <span className="text-[10px] text-slate-400 px-1 flex items-center gap-1">
                            {formatTime(msg.NgayTao)}
                            {isMe && <CheckCheck className="w-3 h-3 text-orange-400 inline" />}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form noValidate onSubmit={handleSend} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Nhập nội dung tư vấn với Shop..."
                    disabled={isSending}
                    className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-orange-500 focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={isSending || (!inputText.trim() && !activeProduct)}
                    className="px-4 py-2 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" /> Gửi
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col">
                <div className="p-3 border-b border-slate-200 flex items-center justify-end gap-1 bg-white">
                  <button
                    type="button"
                    onClick={() => setIsMinimized(true)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    title="Thu nhỏ"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={closeChat}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="Đóng chat"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-2">
                  <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                    <Store className="w-6 h-6" />
                  </div>
                  <p className="text-xs font-bold text-slate-700">Chưa có gian hàng nào được chọn</p>
                  <p className="text-[11px] text-slate-400 max-w-xs leading-relaxed">
                    Nhấn vào nút <strong className="text-orange-600 font-semibold">&quot;Chat Ngay&quot;</strong> hoặc <strong className="text-orange-600 font-semibold">&quot;Chat Shop&quot;</strong> trên bất kỳ sản phẩm nào để bắt đầu trao đổi 1-1 với Shop đó.
                  </p>
                </div>
              </div>
            )
          )}

        </div>
      </div>
    </div>
  );
}