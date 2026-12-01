import React, { useState, useEffect, useRef } from 'react';
import { Bell as BellIcon, CheckCircle2, Package, Tag, AlertCircle, BookOpen } from 'lucide-react';
import { customerApi } from '../../services/customerApi.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import styles from './Bell.module.css';

export default function Bell({ vertical = false, onSelectProduct, setCurrentTab }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef(null);

  const fetchNotifs = async () => {
    if (!user) return;
    try {
      const uId = user.NguoiDungId || user.userId || 1;
      const data = await customerApi.getNotifications(uId);
      const list = data || [];
      setNotifications(list);
      setUnreadCount(list.filter(n => !n.DaDoc || n.DaDoc === 0 || n.DaDoc === false).length);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  useEffect(() => {
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 15000);
    return () => clearInterval(interval);
  }, [user]);

  // Đóng dropdown khi click bên ngoài
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleMarkRead = async (id) => {
    try {
      await customerApi.markNotificationRead(id);
      setNotifications(prev =>
        prev.map(n => (n.ThongBaoId === id ? { ...n, DaDoc: true } : n))
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.error(err);
    }
  };

  const handleNotificationClick = async (n) => {
    const isUnread = !n.DaDoc || n.DaDoc === 0 || n.DaDoc === false;
    if (isUnread) {
      await handleMarkRead(n.ThongBaoId);
    }
    setIsOpen(false);

    if (n.LoaiThongBao === 'BoTruyen' && n.MaThamChieu && onSelectProduct) {
      onSelectProduct(n.MaThamChieu);
    } else if (n.LoaiThongBao === 'DonHang' && setCurrentTab) {
      setCurrentTab('orderHistory');
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {vertical ? (
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`flex flex-col items-center justify-center py-1 px-2 sm:px-3 rounded-xl transition-all group cursor-pointer ${
            isOpen ? 'bg-orange-50 text-orange-600' : 'text-slate-600 hover:text-orange-600 hover:bg-orange-50/80'
          }`}
          title="Thông báo"
          aria-label="Thông báo"
        >
          <div className="relative">
            <BellIcon className="w-5 h-5 group-hover:scale-105 transition-transform" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-xs ring-2 ring-white animate-pulse">
                {unreadCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-medium mt-1 text-slate-600 group-hover:text-orange-600 transition-colors whitespace-nowrap">
            Thông báo
          </span>
        </button>
      ) : (
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="relative p-2.5 text-slate-600 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all"
          title="Thông báo"
          aria-label="Thông báo"
        >
          <BellIcon className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-sm ring-2 ring-white">
              {unreadCount}
            </span>
          )}
        </button>
      )}

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-slate-200/80 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800">Thông báo</span>
              {unreadCount > 0 && (
                <span className="bg-orange-100 text-orange-700 text-xs px-2 py-0.5 rounded-full font-medium">
                  {unreadCount} mới
                </span>
              )}
            </div>
            <button
              onClick={() => {
                notifications.forEach(n => {
                  if (!n.DaDoc || n.DaDoc === 0 || n.DaDoc === false) handleMarkRead(n.ThongBaoId);
                });
              }}
              className="text-xs text-orange-600 hover:underline font-medium"
            >
              Đánh dấu đã đọc tất cả
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-sm">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                Không có thông báo mới nào
              </div>
            ) : (
              notifications.map((n) => {
                const isUnread = !n.DaDoc || n.DaDoc === 0 || n.DaDoc === false;
                return (
                  <div
                    key={n.ThongBaoId}
                    onClick={() => handleNotificationClick(n)}
                    className={`p-3 rounded-xl cursor-pointer transition-all border ${
                      isUnread
                        ? 'bg-orange-50/60 border-orange-200/80 shadow-2xs'
                        : 'bg-white border-slate-100 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">
                        {n.LoaiThongBao === 'BoTruyen' ? (
                          <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
                            <BookOpen className="w-4 h-4" />
                          </div>
                        ) : n.LoaiThongBao === 'DonHang' ? (
                          <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                            <Package className="w-4 h-4" />
                          </div>
                        ) : n.LoaiThongBao === 'KhuyenMai' ? (
                          <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                            <Tag className="w-4 h-4" />
                          </div>
                        ) : (
                          <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
                            <AlertCircle className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs leading-snug ${isUnread ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}>
                          {n.TieuDe}
                        </p>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                          {n.NoiDung}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-1.5">
                          {new Date(n.NgayTao).toLocaleString('vi-VN')}
                        </p>
                      </div>
                      {isUnread && (
                        <span className="w-2 h-2 rounded-full bg-orange-500 mt-1.5 shrink-0"></span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
