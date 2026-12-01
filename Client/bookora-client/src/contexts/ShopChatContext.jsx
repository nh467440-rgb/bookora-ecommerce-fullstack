import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api.js';
import { useAuth } from './AuthContext.jsx';

const ShopChatContext = createContext();

export const ShopChatProvider = ({ children }) => {
  const { user, userRole } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);

  // Xác định người dùng có phải là Người Bán (Shop) không
  const isSeller = userRole === 'Seller' || user?.VaiTro === 'NguoiBan' || !!user?.CuaHangId;

  // Tab hiện tại trong widget: 'buyers' (Shop chat với Người Mua) hoặc 'shops' (Khách chat với Gian Hàng)
  const [activeTab, setActiveTab] = useState(isSeller ? 'buyers' : 'shops');

  // Khi role thay đổi, đồng bộ tab mặc định
  useEffect(() => {
    if (isSeller) {
      setActiveTab('buyers');
    } else {
      setActiveTab('shops');
    }
  }, [isSeller]);

  // ==============================================================
  // 1. PHÍA NGƯỜI MUA (CUSTOMER CHAT VỚI SHOP)
  // ==============================================================
  const [activeShop, setActiveShop] = useState(null);
  const [activeProduct, setActiveProduct] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Lấy danh sách các Shop mà người dùng từng nhắn tin
  const fetchConversations = useCallback(async () => {
    try {
      const res = await api.get('/shop-chat/conversations', {
        userId: user?.NguoiDungId || undefined
      });
      const list = res?.data || res || [];
      if (Array.isArray(list)) {
        setConversations(list);
      }
    } catch (err) {
      console.warn('Lỗi tải danh sách chat shop:', err);
    }
  }, [user]);

  // Tải tin nhắn của Shop đang chọn
  const loadMessages = useCallback(async (shopId) => {
    if (!shopId) return;
    setIsLoading(true);
    try {
      const res = await api.get(`/shop-chat/messages/${shopId}`, {
        userId: user?.NguoiDungId || undefined
      });
      const data = res?.data || res || {};
      setMessages(data?.Messages || []);
      
      setConversations(prev => prev.map(c => 
        c.CuaHangId === shopId ? { ...c, UnreadCount: 0 } : c
      ));
    } catch (err) {
      console.warn('Lỗi tải tin nhắn với shop:', err);
      setMessages([]);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  // Mở chat với một Shop cụ thể
  const openChatWithShop = useCallback(async (shop, product = null, promptText = null) => {
    if (!shop || !shop.CuaHangId) return;
    
    setActiveTab('shops');
    setActiveShop(shop);
    if (product) {
      setActiveProduct(product);
    }
    setIsOpen(true);
    setIsMinimized(false);

    setConversations(prev => {
      const exists = prev.some(c => c.CuaHangId === shop.CuaHangId);
      if (!exists) {
        const newConv = {
          CuaHangId: shop.CuaHangId,
          TenCuaHang: shop.TenCuaHang,
          Logo: shop.Logo || '/images/default-shop.png',
          DiaChi: shop.DiaChi,
          SoDienThoai: shop.SoDienThoai,
          LastMessage: 'Bắt đầu cuộc trò chuyện...',
          LastMessageTime: new Date().toISOString(),
          LastSender: 'Customer',
          UnreadCount: 0,
          IsOnline: true
        };
        return [newConv, ...prev];
      }
      return prev;
    });

    await loadMessages(shop.CuaHangId);

    if (promptText) {
      try {
        const res = await api.post('/shop-chat/send', {
          CuaHangId: shop.CuaHangId,
          NoiDung: promptText,
          SanPhamId: product?.SanPhamId,
          UserId: user?.NguoiDungId || undefined
        });
        const data = res?.data || res || {};
        if (data?.CustomerMessage) {
          setMessages(prev => [...prev, data.CustomerMessage, ...(data.ShopReply ? [data.ShopReply] : [])]);
        }
      } catch (err) {
        console.warn('Lỗi gửi tin nhắn khởi tạo:', err);
      }
    }
  }, [loadMessages, user]);

  const selectShop = useCallback((shop) => {
    setActiveShop(shop);
    loadMessages(shop.CuaHangId);
  }, [loadMessages]);

  const sendMessage = useCallback(async (text, productOverride = null) => {
    if (!activeShop?.CuaHangId) return;
    if (!text?.trim() && !productOverride && !activeProduct) return;

    setIsSending(true);
    const prodToSend = productOverride || activeProduct;
    const sendText = text?.trim() || `Tôi muốn được tư vấn thêm về ấn phẩm "${prodToSend?.TenSanPham || 'này'}"`;

    try {
      const res = await api.post('/shop-chat/send', {
        CuaHangId: activeShop.CuaHangId,
        NoiDung: sendText,
        SanPhamId: prodToSend?.SanPhamId,
        UserId: user?.NguoiDungId || undefined
      });

      const data = res?.data || res || {};
      const newCustomerMsg = data?.CustomerMessage;
      const newShopReply = data?.ShopReply;

      if (newCustomerMsg) {
        setMessages(prev => {
          const updated = [...prev, newCustomerMsg];
          if (newShopReply) {
            updated.push(newShopReply);
          }
          return updated;
        });

        setConversations(prev => {
          const existingIdx = prev.findIndex(c => c.CuaHangId === activeShop.CuaHangId);
          const updatedConv = {
            CuaHangId: activeShop.CuaHangId,
            TenCuaHang: activeShop.TenCuaHang,
            Logo: activeShop.Logo,
            LastMessage: newShopReply?.NoiDung || newCustomerMsg.NoiDung,
            LastMessageTime: new Date().toISOString(),
            LastSender: newShopReply ? 'Shop' : 'Customer',
            UnreadCount: 0,
            IsOnline: true
          };

          if (existingIdx >= 0) {
            const nextList = [...prev];
            nextList.splice(existingIdx, 1);
            return [updatedConv, ...nextList];
          } else {
            return [updatedConv, ...prev];
          }
        });

        if (prodToSend) {
          setActiveProduct(null);
        }
      }
    } catch (err) {
      console.error('Lỗi khi gửi tin nhắn cho shop:', err);
    } finally {
      setIsSending(false);
    }
  }, [activeShop, activeProduct, user]);

  // ==============================================================
  // 2. PHÍA NGƯỜI BÁN (SHOP CHAT VỚI NGƯỜI MUA)
  // ==============================================================
  const [buyerConversations, setBuyerConversations] = useState([]);
  const [activeBuyer, setActiveBuyer] = useState(null);
  const [buyerMessages, setBuyerMessages] = useState([]);
  const [sellerUnreadCount, setSellerUnreadCount] = useState(0);
  const [isLoadingBuyers, setIsLoadingBuyers] = useState(false);
  const [isLoadingBuyerMessages, setIsLoadingBuyerMessages] = useState(false);
  const [isSendingSeller, setIsSendingSeller] = useState(false);

  // Lấy danh sách Người Mua đã nhắn tin cho Shop
  const fetchBuyerConversations = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingBuyers(true);
    try {
      const res = await api.get('/shop-chat/seller/conversations');
      const list = res?.data?.Conversations || res?.Data?.Conversations || res?.Conversations || [];
      if (Array.isArray(list)) {
        setBuyerConversations(list);
      }
    } catch (err) {
      console.warn('Lỗi tải danh sách người mua chat với shop:', err);
    } finally {
      if (!silent) setIsLoadingBuyers(false);
    }
  }, []);

  // Lấy số lượng tin nhắn chưa đọc từ Người Mua
  const fetchSellerUnread = useCallback(async () => {
    try {
      const res = await api.get('/shop-chat/seller/unread-count');
      const count = Number(res?.data?.UnreadCount || res?.Data?.UnreadCount || res?.UnreadCount || 0);
      setSellerUnreadCount(count);
    } catch (err) {
      console.warn('Lỗi nạp số tin chưa đọc từ người mua:', err);
    }
  }, []);

  // Tải tin nhắn với một Người Mua cụ thể
  const loadBuyerMessages = useCallback(async (buyerId, silent = false) => {
    if (!buyerId) return;
    if (!silent) setIsLoadingBuyerMessages(true);
    try {
      const res = await api.get(`/shop-chat/seller/messages/${buyerId}`);
      const list = res?.data?.Messages || res?.Data?.Messages || res?.Messages || [];
      setBuyerMessages(list);

      // Cập nhật lại số chưa đọc trong danh sách cục bộ
      setBuyerConversations(prev => prev.map(c => 
        c.NguoiDungId === buyerId ? { ...c, UnreadCount: 0 } : c
      ));
      fetchSellerUnread();
    } catch (err) {
      console.warn('Lỗi tải tin nhắn với người mua:', err);
    } finally {
      if (!silent) setIsLoadingBuyerMessages(false);
    }
  }, [fetchSellerUnread]);

  // Chọn Người Mua để chat
  const selectBuyer = useCallback((buyer) => {
    setActiveBuyer(buyer);
    loadBuyerMessages(buyer.NguoiDungId);
  }, [loadBuyerMessages]);

  // Shop gửi phản hồi trực tiếp cho Người Mua
  const sendSellerMessage = useCallback(async (text) => {
    if (!activeBuyer?.NguoiDungId || !text?.trim()) return;

    setIsSendingSeller(true);
    const content = text.trim();

    try {
      const res = await api.post('/shop-chat/seller/send', {
        NguoiDungId: activeBuyer.NguoiDungId,
        NoiDung: content
      });

      const newMsg = res?.data || res?.Data || res;
      if (newMsg) {
        setBuyerMessages(prev => [...prev, newMsg]);

        setBuyerConversations(prev => prev.map(c => {
          if (c.NguoiDungId === activeBuyer.NguoiDungId) {
            return {
              ...c,
              LastMessage: content,
              LastMessageTime: new Date().toISOString(),
              LastSender: 'Shop'
            };
          }
          return c;
        }));
      }
    } catch (err) {
      console.error('Lỗi khi Shop gửi phản hồi:', err);
    } finally {
      setIsSendingSeller(false);
    }
  }, [activeBuyer]);

  // ==============================================================
  // 3. THIẾT LẬP POLLING REALTIME & ĐỒNG BỘ
  // ==============================================================
  useEffect(() => {
    fetchConversations();
    if (isSeller) {
      fetchBuyerConversations();
      fetchSellerUnread();
    }
  }, [fetchConversations, fetchBuyerConversations, fetchSellerUnread, isSeller]);

  // Polling định kỳ mỗi 4s
  useEffect(() => {
    const interval = setInterval(() => {
      if (activeTab === 'buyers' && isSeller) {
        fetchBuyerConversations(true);
        fetchSellerUnread();
        if (activeBuyer?.NguoiDungId) {
          loadBuyerMessages(activeBuyer.NguoiDungId, true);
        }
      } else {
        fetchConversations();
        if (activeShop?.CuaHangId) {
          loadMessages(activeShop.CuaHangId);
        }
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [activeTab, isSeller, activeBuyer, activeShop, fetchBuyerConversations, fetchSellerUnread, loadBuyerMessages, fetchConversations, loadMessages]);

  // Bật/tắt chat widget
  const toggleChat = useCallback(() => {
    setIsOpen(prev => {
      const next = !prev;
      if (next) {
        if (isSeller) {
          setActiveTab('buyers');
          if (!activeBuyer && buyerConversations.length > 0) {
            selectBuyer(buyerConversations[0]);
          }
        } else {
          setActiveTab('shops');
          if (!activeShop && conversations.length > 0) {
            selectShop(conversations[0]);
          }
        }
      }
      return next;
    });
    setIsMinimized(false);
  }, [isSeller, activeBuyer, buyerConversations, activeShop, conversations, selectBuyer, selectShop]);

  const closeChat = useCallback(() => {
    setIsOpen(false);
  }, []);

  const totalCustomerUnread = conversations.reduce((acc, c) => acc + (c.UnreadCount || 0), 0);
  const totalUnread = isSeller ? sellerUnreadCount : totalCustomerUnread;

  return (
    <ShopChatContext.Provider
      value={{
        isOpen,
        isMinimized,
        setIsMinimized,
        isSeller,
        activeTab,
        setActiveTab,

        // Customer state & actions
        activeShop,
        activeProduct,
        conversations,
        messages,
        isLoading,
        isSending,
        totalCustomerUnread,
        openChatWithShop,
        selectShop,
        sendMessage,
        clearActiveProduct: () => setActiveProduct(null),
        fetchConversations,

        // Seller state & actions
        buyerConversations,
        activeBuyer,
        buyerMessages,
        sellerUnreadCount,
        isLoadingBuyers,
        isLoadingBuyerMessages,
        isSendingSeller,
        selectBuyer,
        sendSellerMessage,
        fetchBuyerConversations,
        fetchSellerUnread,

        // General
        totalUnread,
        toggleChat,
        closeChat
      }}
    >
      {children}
    </ShopChatContext.Provider>
  );
};

export const useShopChat = () => {
  const context = useContext(ShopChatContext);
  if (!context) {
    throw new Error('useShopChat must be used within a ShopChatProvider');
  }
  return context;
};