import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useShopChat } from '../../contexts/ShopChatContext.jsx';
import { adminApi } from '../../services/adminApi.js';
import sellerApi from '../../services/sellerApi.js';
import api from '../../services/api.js';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  ShoppingBag,
  FolderTree,
  TicketPercent,
  AlertCircle,
  Star,
  BellRing,
  Database,
  BookOpen,
  PlusCircle,
  Settings,
  Store,
  ExternalLink,
  Bell,
  ChevronRight,
  LogOut,
  User,
  CheckCircle2,
  PanelLeftClose,
  PanelLeft,
  Menu,
  Search,
  Layers,
  Sparkles,
  Tag,
  MessageSquare,
  Image as ImageIcon,
  Sliders,
  Wallet,
  Percent,
  ShieldAlert,
  Banknote
} from 'lucide-react';

export const TAB_TO_ADMIN_ROUTE = {
  adminDashboard: '/admin/dashboard',
  adminProducts: '/admin/products',
  adminApprove: '/admin/products',
  adminShops: '/admin/products',
  adminUsers: '/admin/users',
  adminOrders: '/admin/orders',
  adminPayouts: '/admin/payouts',
  adminCategories: '/admin/categories',
  adminContacts: '/admin/contacts',
  adminComplaints: '/admin/contacts',
  adminVouchers: '/admin/vouchers',
  adminBanners: '/admin/banners',
  adminReviews: '/admin/reviews',
  adminCommission: '/admin/commission',
  adminAuditLogs: '/admin/audit-logs',
  adminSettings: '/admin/settings',
  adminBroadcast: '/admin/settings'
};

export const TAB_TO_SELLER_ROUTE = {
  sellerDashboard: '/seller/dashboard',
  sellerProducts: '/seller/products',
  sellerAddProduct: '/seller/products/add',
  sellerOrders: '/seller/orders',
  sellerWallet: '/seller/wallet',
  sellerDiscounts: '/seller/discounts',
  sellerVouchers: '/seller/vouchers',
  sellerSettings: '/seller/settings'
};

/**
 * PortalLayout: Component Layout chuẩn dùng chung cho cả Admin Portal và Seller Center (Kênh Người Bán)
 * @param {'admin' | 'seller'} role - Vai trò của trang portal ('admin' hoặc 'seller')
 * @param {string} currentTab - Tab hiện tại đang được chọn
 * @param {function} setCurrentTab - Hàm thay đổi tab
 * @param {React.ReactNode} children - Nội dung màn hình portal
 */
export const PortalLayout = ({
  role = 'admin',
  currentTab,
  setCurrentTab,
  children
}) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { toggleChat, sellerUnreadCount, setActiveTab, isOpen } = useShopChat();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const [notifications, setNotifications] = useState([]);

  const profileRef = useRef(null);
  const notifRef = useRef(null);

  const isAdmin = role === 'admin';

  const handleMenuClick = (itemId) => {
    if (setCurrentTab) setCurrentTab(itemId);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const targetRoute = isAdmin ? TAB_TO_ADMIN_ROUTE[itemId] : TAB_TO_SELLER_ROUTE[itemId];
    if (targetRoute) {
      navigate(targetRoute);
    }
  };

  // Cấu hình theme động dựa theo role
  const theme = isAdmin
    ? {
        sidebarBg: '#0f172a', // bg-slate-900
        sidebarHeaderBg: '#0f172a',
        sidebarBorder: 'border-slate-800',
        accentColor: '#f97316', // Màu nhấn Cam
        accentBg: 'bg-orange-500',
        accentText: 'text-orange-500',
        activeNavItem: 'bg-orange-500 text-white',
        navHover: 'text-slate-400 hover:text-slate-100 hover:bg-slate-800',
        badgeText: 'HUB',
        badgeBg: 'bg-orange-500 text-white',
        logoTitle: 'Bookora',
        logoAccent: 'Admin',
        roleBadgeTitle: 'Admin HUB',
        roleBadgeClass: 'bg-orange-50 text-orange-600 border border-orange-200',
        portalTitle: 'Admin Portal',
        bottomBoxTitle: null,
        bottomBoxSub: null,
        bottomBoxDb: null,
        breadcrumbRoot: 'Admin'
      }
    : {
        sidebarBg: '#0f172a', // bg-slate-900
        sidebarHeaderBg: '#0f172a',
        sidebarBorder: 'border-slate-800',
        accentColor: '#2563eb', // Màu nhấn Xanh dương Blue 600
        accentBg: 'bg-blue-600',
        accentText: 'text-blue-600',
        activeNavItem: 'bg-blue-600 text-white',
        navHover: 'text-slate-400 hover:text-slate-100 hover:bg-slate-800',
        badgeText: 'SELLER',
        badgeBg: 'bg-blue-600 text-white',
        logoTitle: 'Bookora',
        logoAccent: 'Seller',
        roleBadgeTitle: 'Kênh Người Bán',
        roleBadgeClass: 'bg-blue-50 text-blue-600 border border-blue-200',
        portalTitle: 'Seller Center',
        bottomBoxTitle: null,
        bottomBoxSub: null,
        bottomBoxDb: null,
        breadcrumbRoot: 'Kênh Người Bán'
      };

  // Lấy số lượng shop & truyện chờ duyệt từ SQL Server nếu là Admin
  useEffect(() => {
    if (!isAdmin) return;
    let isMounted = true;
    const fetchPending = async () => {
      try {
        const res = await adminApi.getDashboardStats();
        if (res && res.success && res.data && isMounted) {
          const shopPending = Number(res.data?.shops?.pendingShops || 0);
          const prodPending = Number(res.data?.products?.pendingProducts || 0);
          setPendingCount(shopPending + prodPending);
        }
      } catch (err) {
        console.warn('Lỗi tải số lượng chờ duyệt:', err);
      }
    };
    fetchPending();
    const interval = setInterval(fetchPending, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isAdmin]);

  // Nạp thông báo thực tế từ CSDL SQL Server (Người bán / Quản trị viên)
  const fetchNotifications = async () => {
    try {
      if (isAdmin) {
        const notifs = [];
        if (pendingCount > 0) {
          notifs.push({
            id: 'admin_pending',
            title: 'Hồ sơ & Tác phẩm chờ duyệt',
            desc: `Hiện có ${pendingCount} gian hàng / tựa sách mới đang chờ Quản trị viên xét duyệt.`,
            time: 'Hôm nay',
            type: 'approval',
            targetTab: 'adminApprove',
            isRead: false
          });
        }
        try {
          const res = await api.get('/notifications?userId=1');
          const list = res?.Data || res?.data || res || [];
          if (Array.isArray(list)) {
            list.slice(0, 5).forEach((t) => {
              notifs.push({
                id: `db_${t.ThongBaoId || t.id}`,
                title: t.TieuDe || t.title,
                desc: t.NoiDung || t.desc,
                time: t.NgayTao ? new Date(t.NgayTao).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Gần đây',
                type: 'system',
                targetTab: 'adminDashboard',
                isRead: t.DaDoc || false
              });
            });
          }
        } catch (e) {
          console.warn('Lỗi tải thông báo admin:', e);
        }
        setNotifications(notifs);
      } else {
        const res = await sellerApi.getNotifications(user?.CuaHangId, user?.NguoiDungId);
        const list = res?.Data || res?.data || res || [];
        if (Array.isArray(list)) {
          setNotifications(list);
        }
      }
    } catch (err) {
      console.warn('Lỗi nạp thông báo portal:', err);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 25000);
    return () => clearInterval(interval);
  }, [isAdmin, user?.NguoiDungId, user?.CuaHangId, pendingCount]);



  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setShowProfileMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Danh mục menu điều hướng riêng biệt cho Admin và Seller
  const adminMenuGroups = [
    {
      groupTitle: 'TỔNG QUAN',
      items: [
        {
          id: 'adminDashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
          breadcrumb: ['Admin', 'Tổng quan', 'Dashboard']
        }
      ]
    },
    {
      groupTitle: 'QUẢN LÝ SÀN',
      items: [
        {
          id: 'adminProducts',
          label: 'Quản lý & Hậu kiểm',
          icon: BookOpen,
          badge: pendingCount || null,
          breadcrumb: ['Admin', 'Quản lý Sàn', 'Quản lý & Hậu kiểm sản phẩm']
        },
        {
          id: 'adminUsers',
          label: 'Quản lý người dùng',
          icon: Users,
          breadcrumb: ['Admin', 'Quản lý Sàn', 'Quản lý Người dùng & Tài khoản']
        },
        {
          id: 'adminOrders',
          label: 'Đơn hàng sàn',
          icon: ShoppingBag,
          breadcrumb: ['Admin', 'Quản lý Sàn', 'Đơn hàng sàn']
        },
        {
          id: 'adminPayouts',
          label: 'Duyệt rút tiền Seller',
          icon: Banknote,
          breadcrumb: ['Admin', 'Quản lý Sàn', 'Duyệt Rút Tiền Seller & Quyết Toán']
        },
        {
          id: 'adminCategories',
          label: 'Danh mục truyện',
          icon: FolderTree,
          breadcrumb: ['Admin', 'Quản lý Sàn', 'Danh mục truyện']
        }
      ]
    },
    {
      groupTitle: 'MARKETING & CSKH',
      items: [
        {
          id: 'adminContacts',
          label: 'Hộp thư CSKH & Khiếu nại',
          icon: MessageSquare,
          breadcrumb: ['Admin', 'Marketing & CSKH', 'Hộp thư CSKH & Khiếu nại']
        },
        {
          id: 'adminVouchers',
          label: 'Voucher toàn sàn',
          icon: TicketPercent,
          breadcrumb: ['Admin', 'Marketing & CSKH', 'Voucher toàn sàn']
        },
        {
          id: 'adminBanners',
          label: 'Quản lý Banner & Trang chủ',
          icon: ImageIcon,
          breadcrumb: ['Admin', 'Marketing & CSKH', 'Quản lý Banner & Trang chủ']
        },
        {
          id: 'adminReviews',
          label: 'Kiểm duyệt đánh giá',
          icon: Star,
          breadcrumb: ['Admin', 'Marketing & CSKH', 'Kiểm duyệt Đánh giá Sản phẩm']
        }
      ]
    },
    {
      groupTitle: 'HỆ THỐNG',
      items: [
        {
          id: 'adminCommission',
          label: 'Phí hoa hồng sàn',
          icon: Percent,
          breadcrumb: ['Admin', 'Hệ thống', 'Cấu Hình Phí Hoa Hồng Sàn (Commission Rate)']
        },
        {
          id: 'adminAuditLogs',
          label: 'Nhật ký hoạt động',
          icon: ShieldAlert,
          breadcrumb: ['Admin', 'Hệ thống', 'Nhật Ký Hoạt Động Hệ Thống (System Audit Logs)']
        },
        {
          id: 'adminSettings',
          label: 'Cài đặt chung của sàn',
          icon: Sliders,
          breadcrumb: ['Admin', 'Hệ thống', 'Cài đặt chung của sàn']
        }
      ]
    }
  ];

  const sellerMenuGroups = [
    {
      groupTitle: 'TỔNG QUAN',
      items: [
        {
          id: 'sellerDashboard',
          label: 'Tổng Quan',
          icon: LayoutDashboard,
          breadcrumb: ['Kênh Người Bán', 'Tổng quan', 'Doanh thu & Số liệu']
        }
      ]
    },
    {
      groupTitle: 'QUẢN LÝ SÁCH',
      items: [
        {
          id: 'sellerProducts',
          label: 'Quản Lý Truyện',
          icon: BookOpen,
          badge: notifications.filter(n => n.type === 'stock' || n.type === 'approval').length || null,
          badgeColor: 'bg-amber-400 text-amber-950 font-bold',
          breadcrumb: ['Kênh Người Bán', 'Quản lý Sách', 'Danh sách truyện tranh']
        },
        {
          id: 'sellerAddProduct',
          label: 'Đăng Truyện Mới',
          icon: PlusCircle,
          breadcrumb: ['Kênh Người Bán', 'Quản lý Sách', 'Đăng tải truyện tranh mới']
        }
      ]
    },
    {
      groupTitle: 'BÁN HÀNG & ĐƠN',
      items: [
        {
          id: 'sellerOrders',
          label: 'Xử Lý Đơn Hàng',
          icon: ShoppingBag,
          badge: notifications.filter(n => n.type === 'order').length || null,
          badgeColor: 'bg-rose-500 text-white font-black',
          breadcrumb: ['Kênh Người Bán', 'Bán hàng', 'Xử lý đơn hàng']
        }
      ]
    },
    {
      groupTitle: 'TÀI CHÍNH & VÍ',
      items: [
        {
          id: 'sellerWallet',
          label: 'Ví Tiền & Doanh Thu',
          icon: Wallet,
          breadcrumb: ['Kênh Người Bán', 'Tài chính & Ví', 'Ví Tiền & Doanh Thu']
        }
      ]
    },
    {
      groupTitle: 'KHUYẾN MÃI & SHOP',
      items: [
        {
          id: 'sellerDiscounts',
          label: 'Sản Phẩm Giảm Giá',
          icon: Tag,
          breadcrumb: ['Kênh Người Bán', 'Khuyến mãi', 'Quản lý giá giảm sản phẩm']
        },
        {
          id: 'sellerVouchers',
          label: 'Mã Giảm Giá Shop',
          icon: TicketPercent,
          breadcrumb: ['Kênh Người Bán', 'Khuyến mãi', 'Mã giảm giá cửa hàng']
        },
        {
          id: 'sellerSettings',
          label: 'Cài Đặt Gian Hàng',
          icon: Settings,
          breadcrumb: ['Kênh Người Bán', 'Thiết lập', 'Cài đặt gian hàng']
        }
      ]
    }
  ];

  const menuGroups = isAdmin ? adminMenuGroups : sellerMenuGroups;

  // Lấy Breadcrumb hiện tại
  const getCurrentBreadcrumb = () => {
    for (const group of menuGroups) {
      const found = group.items.find((item) => item.id === currentTab);
      if (found) return found.breadcrumb;
    }
    return [theme.breadcrumbRoot, 'Tổng quan'];
  };

  const breadcrumbs = getCurrentBreadcrumb();

  // Đếm số lượng thông báo chưa đọc thực tế
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="min-h-screen flex bg-slate-100 text-slate-800 font-sans">
      {/* Backdrop trên màn hình mobile */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-40 lg:hidden backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* =========================================================================
          SIDEBAR CHUẨN: Rộng 250px (hoặc 72px khi thu gọn)
          Nền: #18182b (Admin) hoặc #0f2942 (Seller)
      ========================================================================= */}
      <aside
        style={{ backgroundColor: theme.sidebarBg }}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col text-slate-200 transition-all duration-300 ease-in-out border-r ${theme.sidebarBorder} shadow-lg ${
          collapsed ? 'w-[72px]' : 'w-[250px]'
        } ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Logo Portal Header */}
        <div
          style={{ backgroundColor: theme.sidebarHeaderBg }}
          className="h-16 flex items-center justify-between px-4 border-b border-slate-800 shrink-0"
        >
          <div
            onClick={() => handleMenuClick(isAdmin ? 'adminDashboard' : 'sellerDashboard')}
            className="flex items-center gap-2.5 overflow-hidden cursor-pointer"
          >
            <div
              style={{ backgroundColor: theme.accentColor }}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-black shrink-0 text-sm"
            >
              B
            </div>
            {!collapsed && (
              <div className="flex items-center gap-1.5 overflow-hidden">
                <span className="font-extrabold text-white text-base tracking-tight truncate">
                  {theme.logoTitle}{' '}
                  <span style={{ color: theme.accentColor }}>
                    {theme.logoAccent}
                  </span>
                </span>
                <span
                  style={{ backgroundColor: theme.accentColor }}
                  className="text-white text-[10px] font-black px-1.5 py-0.5 rounded tracking-wider uppercase shrink-0"
                >
                  {theme.badgeText}
                </span>
              </div>
            )}
          </div>

          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              title="Thu gọn Sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Danh sách Menu cuộn mượt */}
        <div className="flex-1 overflow-y-auto py-4 px-2 space-y-5 custom-scrollbar">
          {menuGroups.map((group, gIdx) => (
            <div key={gIdx} className="space-y-1">
              {!collapsed ? (
                <div className="px-3 text-[11px] font-bold text-slate-400/80 tracking-wider uppercase select-none mb-1.5">
                  {group.groupTitle}
                </div>
              ) : (
                <div className="h-px bg-white/10 my-2 mx-2" />
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id || (item.id === 'adminProducts' && currentTab === 'adminApprove');

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMenuClick(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group relative cursor-pointer ${
                      isActive
                        ? theme.activeNavItem
                        : theme.navHover
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                        isActive ? 'scale-110' : 'group-hover:scale-105'
                      }`}
                    />

                    {!collapsed && (
                      <span className="truncate flex-1 text-left">
                        {item.label}
                      </span>
                    )}

                    {/* Badge số lượng thông báo / chờ duyệt */}
                    {!collapsed && item.badge !== undefined && item.badge !== null && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full shrink-0 shadow-xs ${
                          item.badgeColor || 'bg-amber-400 text-amber-950 font-bold'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}

                    {/* Dot nhỏ khi Sidebar thu nhỏ */}
                    {collapsed && item.badge > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-slate-900" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Thông tin CSDL / Trạng thái ở chân Sidebar (chỉ hiển thị nếu có cấu hình bottomBoxTitle) */}
        {theme.bottomBoxTitle && (
          !collapsed ? (
            <div className="p-3 m-2 rounded-xl bg-slate-800/40 border border-slate-800 text-[11px] space-y-1">
              <div className="flex items-center gap-2 text-emerald-400 font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{theme.bottomBoxTitle}</span>
              </div>
              <div className="text-slate-300 truncate font-mono text-[10px]">
                {theme.bottomBoxSub}
              </div>
              <div className="text-slate-400 truncate text-[10px]">
                {theme.bottomBoxDb}
              </div>
            </div>
          ) : (
            <div className="p-2 flex justify-center text-emerald-400" title={theme.bottomBoxTitle}>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            </div>
          )
        )}
      </aside>

      {/* =========================================================================
          KHU VỰC NỘI DUNG CHÍNH (Đẩy theo Sidebar)
      ========================================================================= */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ease-in-out ${
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[250px]'
        }`}
      >
        {/* =========================================================================
            TOPBAR BÊN TRÊN: Cao 56px-64px, Nền trắng, Viền dưới thanh lịch
        ========================================================================= */}
        <header className="h-14 sm:h-16 bg-white border-b border-slate-200/80 shadow-2xs sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6">
          {/* Bên trái Topbar: Nút thu gọn + Breadcrumb + Tìm kiếm nhanh */}
          <div className="flex items-center gap-3 sm:gap-4 flex-1 max-w-xl">
            {/* Toggle mobile */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Toggle desktop khi thu nhỏ */}
            {collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="hidden lg:flex p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                title="Mở rộng Sidebar"
              >
                <PanelLeft className="w-5 h-5 text-slate-700" />
              </button>
            )}

            {/* Breadcrumb điều hướng */}
            <nav className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 font-medium whitespace-nowrap">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                  <span
                    className={
                      idx === breadcrumbs.length - 1
                        ? 'text-slate-900 font-bold'
                        : 'hover:text-slate-700'
                    }
                  >
                    {crumb}
                  </span>
                </React.Fragment>
              ))}
            </nav>

            {/* Ô tìm kiếm nhanh mã đơn / sách / user */}
            <div className="relative flex-1 max-w-xs hidden md:block">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAdmin ? 'Tìm mã đơn, user...' : 'Tìm mã đơn, truyện...'}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 rounded-lg outline-hidden focus:border-slate-400 focus:ring-1 focus:ring-slate-300 transition"
              />
            </div>
          </div>

          {/* Bên phải Topbar: Nút Xem sàn mua sắm + Chuông thông báo + Avatar Quản trị / Người bán */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Nút Xem sàn mua sắm (Khách Hàng) */}
            <button
              type="button"
              onClick={() => {
                setCurrentTab('home');
                navigate('/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg shadow-2xs transition cursor-pointer"
              title="Về giao diện mua sắm của Khách Hàng"
            >
              <Store className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden sm:inline">Xem sàn mua sắm</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </button>

            {/* Icon Tin Nhắn Chat với Khách Hàng (Dành riêng cho Seller) */}
            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('buyers');
                  toggleChat();
                }}
                className={`relative p-2 rounded-lg transition cursor-pointer ${
                  isOpen
                    ? 'bg-orange-50 text-orange-600'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
                title="Tin nhắn & tư vấn trực tiếp 1-1 với khách hàng"
              >
                <MessageSquare className="w-4 h-4" />
                {sellerUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[9px] font-black flex items-center justify-center ring-2 ring-white animate-pulse leading-none shadow-xs">
                    {sellerUnreadCount > 9 ? '9+' : sellerUnreadCount}
                  </span>
                )}
              </button>
            )}

            {/* Chuông thông báo */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setShowNotifMenu(!showNotifMenu)}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                title="Thông báo mới"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center ring-2 ring-white leading-none shadow-xs">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Popup thông báo */}
              {showNotifMenu && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-xl border border-slate-200/80 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      Thông Báo Mới ({unreadCount})
                    </span>
                    <span
                      style={{ color: theme.accentColor }}
                      className="text-[10px] font-bold bg-slate-100 px-2 py-0.5 rounded-full"
                    >
                      {theme.portalTitle}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">
                        Không có thông báo mới nào
                      </div>
                    ) : (
                      notifications.map((notif) => (
                        <div
                          key={notif.id}
                          className={`px-4 py-2.5 hover:bg-slate-50 transition cursor-pointer ${
                            !notif.isRead ? 'bg-orange-50/40' : ''
                          }`}
                          onClick={async () => {
                            setShowNotifMenu(false);
                            if (notif.targetTab) {
                              handleMenuClick(notif.targetTab);
                            }
                            if (notif.id && String(notif.id).startsWith('db_')) {
                              const rawId = parseInt(String(notif.id).replace('db_', ''), 10);
                              if (!isNaN(rawId)) {
                                try {
                                  await api.put(`/notifications/${rawId}/read`);
                                  fetchNotifications();
                                } catch (e) {
                                  console.warn(e);
                                }
                              }
                            }
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-800">
                              {notif.title}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {notif.time}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                            {notif.desc}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Avatar & Profile Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className="flex items-center gap-2.5 p-1.5 pl-2 rounded-xl hover:bg-slate-100 transition cursor-pointer"
              >
                {user?.AnhDaiDien ? (
                  <img
                    src={user.AnhDaiDien}
                    alt={user.HoTen || 'Avatar'}
                    className="w-8 h-8 rounded-full object-cover shadow-xs ring-2 ring-slate-200"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div
                    style={{ backgroundColor: theme.sidebarBg }}
                    className="w-8 h-8 rounded-full text-white flex items-center justify-center font-black text-xs shadow-xs ring-2 ring-slate-200"
                  >
                    {user?.HoTen ? user.HoTen.charAt(0).toUpperCase() : isAdmin ? 'A' : 'S'}
                  </div>
                )}

                <div className="text-left hidden md:block">
                  <div className="text-xs font-bold text-slate-800 leading-tight truncate max-w-[130px] sm:max-w-[160px] lg:max-w-[200px]" title={user?.HoTen || ''}>
                    {user?.HoTen || (isAdmin ? 'Quản Trị Viên' : 'Chủ Gian Hàng')}
                  </div>
                  <div
                    style={{ color: theme.accentColor }}
                    className="text-[10px] font-bold flex items-center gap-1"
                  >
                    <span
                      style={{ backgroundColor: theme.accentColor }}
                      className="w-1.5 h-1.5 rounded-full"
                    />
                    {theme.roleBadgeTitle}
                  </div>
                </div>
              </button>

              {/* Popup Tài Khoản */}
              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200/80 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {user?.HoTen || (isAdmin ? 'Quản Trị Viên' : 'Chủ Gian Hàng')}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {user?.Email || 'user@bookora.vn'}
                    </p>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${theme.roleBadgeClass}`}
                    >
                      {theme.roleBadgeTitle}
                    </span>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentTab('profile');
                        navigate('/profile');
                        setShowProfileMenu(false);
                      }}
                      className="w-full px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-slate-500" />
                      Thông tin tài khoản
                    </button>

                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => {
                          handleMenuClick('adminSettings');
                          setShowProfileMenu(false);
                        }}
                        className="w-full px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-500" />
                        Cài đặt chung của sàn
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          handleMenuClick('sellerSettings');
                          setShowProfileMenu(false);
                        }}
                        className="w-full px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-500" />
                        Cài đặt gian hàng
                      </button>
                    )}
                  </div>

                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={async () => {
                        setShowProfileMenu(false);
                        await logout();
                        navigate('/login');
                      }}
                      className="w-full px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-rose-500" />
                      Đăng xuất {isAdmin ? 'Admin' : 'Seller'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* =========================================================================
            NỘI DUNG CHÍNH (Fluid, cuộn tự nhiên, không dính footer của khách)
        ========================================================================= */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
};

export default PortalLayout;
