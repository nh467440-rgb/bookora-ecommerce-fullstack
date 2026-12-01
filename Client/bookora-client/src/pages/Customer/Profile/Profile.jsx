import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  MapPin,
  Heart,
  Lock,
  Shield,
  Trash2,
  Plus,
  AlertCircle,
  Clock,
  CheckCircle,
  ExternalLink,
  ShoppingBag,
  ShoppingCart,
  BookOpen,
  X,
  Edit3,
  Check,
  Camera,
  Upload,
  Loader2,
  TicketPercent,
  Tag,
  Truck,
  Store,
  ShieldCheck,
  Copy,
  BookmarkCheck,
  ArrowRight,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import { customerApi } from '../../../services/customerApi.js';
import sellerApi from '../../../services/sellerApi.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useCart } from '../../../contexts/CartContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import { VIETNAM_PROVINCES } from '../Checkout/vietnamAddressData.js';
import api from '../../../services/api.js';
import styles from './Profile.module.css';

export default function Profile({ onSelectProduct, setCurrentTab }) {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const { showToast, addToCart, removeFromWishlist, fetchWishlist } = useCart();
  const { confirm } = useConfirm();
  const [activeTab, setActiveTab] = useState('info'); // info | addresses | wishlist | vouchers | complaints | password

  // Voucher state (Ví voucher)
  const [allVouchers, setAllVouchers] = useState([]);
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [copiedCode, setCopiedCode] = useState(null);
  const [voucherFilter, setVoucherFilter] = useState('ALL'); // 'ALL' | 'PLATFORM' | 'SHOP'

  const storageKey = `saved_vouchers_${user?.NguoiDungId || 'guest'}`;
  const [savedCodes, setSavedCodes] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const loadUserVouchers = async () => {
    setLoadingVouchers(true);
    try {
      const res = await customerApi.getVouchers(user?.NguoiDungId);
      const list = Array.isArray(res) ? res : (res?.data || res?.Data || []);
      setAllVouchers(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Lỗi tải voucher:', err);
    } finally {
      setLoadingVouchers(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'vouchers') {
      try {
        const raw = localStorage.getItem(storageKey);
        setSavedCodes(raw ? JSON.parse(raw) : []);
      } catch (e) {
        console.warn(e);
      }
      loadUserVouchers();
    }
  }, [activeTab, user]);

  const handleCopyVoucherCode = (code) => {
    if (!code) return;
    try {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2500);
      showToast(`Đã sao chép mã [${code}] vào clipboard!`, 'success');
    } catch {
      showToast(`Mã: ${code}`);
    }
  };

  const handleRemoveSavedVoucher = (code) => {
    const updated = savedCodes.filter((c) => c !== code);
    setSavedCodes(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (e) {
      console.warn(e);
    }
    showToast(`Đã gỡ mã [${code}] khỏi ví voucher.`, 'info');
  };

  const handleUseVoucher = (voucher) => {
    const code = voucher.MaCode || voucher.code;
    if (code) {
      try {
        navigator.clipboard.writeText(code);
      } catch {}
    }
    showToast(`Đã sao chép mã [${code}]. Đang chuyển đến giỏ hàng để bạn áp dụng ngay!`, 'success');
    if (setCurrentTab) setCurrentTab('cart');
    else navigate('/cart');
  };

  // Lọc danh sách voucher đã lưu trong ví
  const userSavedVouchers = useMemo(() => {
    if (!savedCodes || savedCodes.length === 0) return [];

    const found = [];
    const matchedCodes = new Set();

    allVouchers.forEach((v) => {
      const c = v.MaCode || v.code;
      if (c && savedCodes.includes(c)) {
        found.push(v);
        matchedCodes.add(c);
      }
    });

    savedCodes.forEach((c) => {
      if (!matchedCodes.has(c)) {
        found.push({
          MaCode: c,
          TenCuaHang: 'Bookora Toàn Sàn',
          MoTa: 'Mã ưu đãi đã lưu trong ví',
          LoaiGiamGia: 'voucher',
          GiaTriGiam: 0,
          DonHangToiThieu: 0,
        });
      }
    });

    return found.filter((v) => {
      const isShop = Boolean(
        (v.CuaHangId && Number(v.CuaHangId) > 0) ||
        v.IsShopVoucher === true ||
        v.IsShopVoucher === 1
      );
      if (voucherFilter === 'PLATFORM') return !isShop;
      if (voucherFilter === 'SHOP') return isShop;
      return true;
    });
  }, [allVouchers, savedCodes, voucherFilter]);

  // Info state (U007, U008)
  const [hoTen, setHoTen] = useState(user?.HoTen || '');
  const [soDienThoai, setSoDienThoai] = useState(user?.SoDienThoai || '');
  const [anhDaiDien, setAnhDaiDien] = useState(user?.AnhDaiDien || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef(null);

  // Password state (U005)
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Address state (U009) & Cascading Dropdown
  const [addresses, setAddresses] = useState([]);
  const [newAddrModal, setNewAddrModal] = useState(false);
  const [newAddrName, setNewAddrName] = useState(user?.HoTen || '');
  const [newAddrPhone, setNewAddrPhone] = useState(user?.SoDienThoai || '');
  const [newAddrProvince, setNewAddrProvince] = useState('Hà Nội');
  const [newAddrDistrict, setNewAddrDistrict] = useState('Quận Cầu Giấy');
  const [newAddrWard, setNewAddrWard] = useState('Phường Dịch Vọng Hậu');
  const [newAddrDetail, setNewAddrDetail] = useState('');

  // Sửa địa chỉ state
  const [editAddrModal, setEditAddrModal] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState(null);
  const [editAddrName, setEditAddrName] = useState('');
  const [editAddrPhone, setEditAddrPhone] = useState('');
  const [editAddrProvince, setEditAddrProvince] = useState('Hà Nội');
  const [editAddrDistrict, setEditAddrDistrict] = useState('Quận Cầu Giấy');
  const [editAddrWard, setEditAddrWard] = useState('Phường Dịch Vọng Hậu');
  const [editAddrDetail, setEditAddrDetail] = useState('');
  const [editAddrIsDefault, setEditAddrIsDefault] = useState(false);

  // Wishlist state (U029, U030)
  const [wishlist, setWishlist] = useState([]);

  // Support & Complaints history
  const [myComplaints, setMyComplaints] = useState([]);
  const [loadingComplaints, setLoadingComplaints] = useState(false);

  // Lấy danh sách Quận / Huyện dựa trên Tỉnh đã chọn (Thêm mới)
  const availableDistricts = useMemo(() => {
    const prov = VIETNAM_PROVINCES.find((p) => p.name === newAddrProvince);
    return prov ? prov.districts : [];
  }, [newAddrProvince]);

  // Lấy danh sách Phường / Xã dựa trên Huyện đã chọn (Thêm mới)
  const availableWards = useMemo(() => {
    const dist = availableDistricts.find((d) => d.name === newAddrDistrict);
    return dist ? dist.wards : [];
  }, [availableDistricts, newAddrDistrict]);

  // Lấy danh sách Quận / Huyện dựa trên Tỉnh đã chọn (Chỉnh sửa)
  const editAvailableDistricts = useMemo(() => {
    const prov = VIETNAM_PROVINCES.find((p) => p.name === editAddrProvince);
    return prov ? prov.districts : [];
  }, [editAddrProvince]);

  // Lấy danh sách Phường / Xã dựa trên Huyện đã chọn (Chỉnh sửa)
  const editAvailableWards = useMemo(() => {
    const dist = editAvailableDistricts.find((d) => d.name === editAddrDistrict);
    return dist ? dist.wards : [];
  }, [editAvailableDistricts, editAddrDistrict]);

  const handleProvinceChange = (e) => {
    const provName = e.target.value;
    setNewAddrProvince(provName);
    const prov = VIETNAM_PROVINCES.find((p) => p.name === provName);
    if (prov && prov.districts.length > 0) {
      setNewAddrDistrict(prov.districts[0].name);
      setNewAddrWard(prov.districts[0].wards[0] || '');
    }
  };

  const handleDistrictChange = (e) => {
    const distName = e.target.value;
    setNewAddrDistrict(distName);
    const dist = availableDistricts.find((d) => d.name === distName);
    if (dist && dist.wards.length > 0) {
      setNewAddrWard(dist.wards[0]);
    }
  };

  const handleEditProvinceChange = (e) => {
    const provName = e.target.value;
    setEditAddrProvince(provName);
    const prov = VIETNAM_PROVINCES.find((p) => p.name === provName);
    if (prov && prov.districts.length > 0) {
      setEditAddrDistrict(prov.districts[0].name);
      setEditAddrWard(prov.districts[0].wards[0] || '');
    } else {
      setEditAddrDistrict('');
      setEditAddrWard('');
    }
  };

  const handleEditDistrictChange = (e) => {
    const distName = e.target.value;
    setEditAddrDistrict(distName);
    const dist = editAvailableDistricts.find((d) => d.name === distName);
    if (dist && dist.wards.length > 0) {
      setEditAddrWard(dist.wards[0] || '');
    } else {
      setEditAddrWard('');
    }
  };

  useEffect(() => {
    if (user) {
      setHoTen(user.HoTen || '');
      setSoDienThoai(user.SoDienThoai || '');
      setAnhDaiDien(user.AnhDaiDien || '');
    }
    loadProfileData();
  }, [user]);

  // Tải ảnh đại diện từ máy tính lên máy chủ và cập nhật hồ sơ ngay lập tức
  const handleAvatarFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn file hình ảnh hợp lệ (JPG, PNG, WEBP, GIF)', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast('Dung lượng ảnh đại diện không được vượt quá 5MB', 'error');
      return;
    }

    setUploadingAvatar(true);
    try {
      // 1. Tải file ảnh lên máy chủ Bookora qua sellerApi.uploadImage
      const uploadedUrl = await sellerApi.uploadImage(file);
      if (uploadedUrl) {
        setAnhDaiDien(uploadedUrl);

        // 2. Lưu ngay URL ảnh mới vào CSDL người dùng trên SQL Server
        const targetUserId = user?.NguoiDungId;
        const res = await api.put(`/user/${targetUserId}`, {
          HoTen: (hoTen || user?.HoTen || '').trim(),
          SoDienThoai: (soDienThoai || user?.SoDienThoai || '').trim(),
          AnhDaiDien: uploadedUrl,
        });

        // 3. Cập nhật state người dùng trong AuthContext ngay lập tức
        const resData = res?.Data || res?.data || res;
        if (updateUser) {
          updateUser({
            ...(typeof resData === 'object' ? resData : {}),
            AnhDaiDien: uploadedUrl,
            HoTen: (hoTen || user?.HoTen || '').trim(),
            SoDienThoai: (soDienThoai || user?.SoDienThoai || '').trim(),
          });
        }

        showToast('Tải lên và cập nhật ảnh đại diện thành công!', 'success');
      }
    } catch (err) {
      console.error('Lỗi upload avatar:', err);
      showToast(err.message || 'Không thể tải ảnh đại diện lên máy chủ', 'error');
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const loadMyComplaints = async () => {
    if (!user) return;
    setLoadingComplaints(true);
    try {
      const res = await customerApi.getMyComplaints(user.NguoiDungId);
      const list = Array.isArray(res) ? res : (res?.Data || res?.data || []);
      setMyComplaints(list);
    } catch (err) {
      console.error('Lỗi tải danh sách khiếu nại:', err);
    } finally {
      setLoadingComplaints(false);
    }
  };

  const loadProfileData = async () => {
    if (!user) return;
    try {
      const [addrs, favs, comps] = await Promise.all([
        customerApi.getAddresses(user.NguoiDungId),
        customerApi.getWishlist(user.NguoiDungId),
        customerApi.getMyComplaints(user.NguoiDungId).catch(() => []),
      ]);
      setAddresses(addrs || []);
      setWishlist(favs || []);
      const compList = Array.isArray(comps) ? comps : (comps?.Data || comps?.data || []);
      setMyComplaints(compList);
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateInfo = async (e) => {
    e.preventDefault();
    try {
      const targetUserId = user?.NguoiDungId;
      const res = await api.put(`/user/${targetUserId}`, {
        HoTen: hoTen.trim(),
        SoDienThoai: soDienThoai.trim(),
        AnhDaiDien: anhDaiDien,
      });

      const resData = res?.Data || res?.data || res;
      if (updateUser) {
        updateUser({
          ...(typeof resData === 'object' ? resData : {}),
          HoTen: hoTen.trim(),
          SoDienThoai: soDienThoai.trim(),
          AnhDaiDien: anhDaiDien,
        });
      }

      showToast('Cập nhật thông tin tài khoản thành công!');
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật thông tin', 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!oldPassword || !newPassword) {
      showToast('Vui lòng nhập mật khẩu cũ và mới', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Mật khẩu xác nhận không khớp', 'error');
      return;
    }
    if (newPassword.length < 6) {
      showToast('Mật khẩu mới phải có ít nhất 6 ký tự', 'error');
      return;
    }
    try {
      const res = await api.post('/auth/change-password', {
        userId: user?.NguoiDungId || 1,
        oldPassword,
        newPassword,
      });
      const msg = res?.Message || res?.message || 'Đổi mật khẩu tài khoản thành công!';
      showToast(msg, 'success');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showToast(err.message || 'Lỗi đổi mật khẩu', 'error');
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (!newAddrName.trim() || !newAddrPhone.trim() || !newAddrDetail.trim()) {
      showToast('Vui lòng điền đủ thông tin người nhận và địa chỉ', 'error');
      return;
    }
    try {
      const added = await customerApi.addAddress({
        userId: user?.NguoiDungId,
        TenNguoiNhan: newAddrName.trim(),
        SoDienThoai: newAddrPhone.trim(),
        TinhThanh: newAddrProvince,
        QuanHuyen: newAddrDistrict,
        PhuongXa: newAddrWard,
        DiaChiChiTiet: newAddrDetail.trim(),
        LaMacDinh: addresses.length === 0 ? 1 : 0,
      });
      setAddresses([...addresses, added]);
      setNewAddrModal(false);
      setNewAddrDetail('');
      showToast('Đã thêm địa chỉ mới vào sổ địa chỉ');
    } catch (err) {
      showToast(err.message || 'Lỗi thêm địa chỉ', 'error');
    }
  };

  const handleOpenEditAddr = (addr) => {
    setEditingAddrId(addr.DiaChiId);
    setEditAddrName(addr.TenNguoiNhan || '');
    setEditAddrPhone(addr.SoDienThoai || '');
    setEditAddrProvince(addr.TinhThanh || 'Hà Nội');
    setEditAddrDistrict(addr.QuanHuyen || '');
    setEditAddrWard(addr.PhuongXa || '');
    setEditAddrDetail(addr.DiaChiChiTiet || '');
    setEditAddrIsDefault(addr.LaMacDinh === 1 || addr.LaMacDinh === true);
    setEditAddrModal(true);
  };

  const handleUpdateAddress = async (e) => {
    e.preventDefault();
    if (!editAddrName.trim() || !editAddrPhone.trim() || !editAddrDetail.trim()) {
      showToast('Vui lòng điền đủ thông tin người nhận và địa chỉ', 'error');
      return;
    }
    try {
      await customerApi.updateAddress(editingAddrId, {
        userId: user?.NguoiDungId,
        tenNguoiNhan: editAddrName.trim(),
        soDienThoai: editAddrPhone.trim(),
        tinhThanh: editAddrProvince,
        quanHuyen: editAddrDistrict,
        phuongXa: editAddrWard,
        diaChiChiTiet: editAddrDetail.trim(),
        laMacDinh: editAddrIsDefault ? 1 : 0,
      });
      const updated = await customerApi.getAddresses(user?.NguoiDungId);
      setAddresses(updated || []);
      setEditAddrModal(false);
      showToast('Cập nhật địa chỉ thành công');
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật địa chỉ', 'error');
    }
  };

  const handleDeleteAddress = async (id) => {
    const isOk = await confirm({
      title: 'Xóa địa chỉ giao hàng',
      message: 'Bạn có chắc chắn muốn xóa địa chỉ này khỏi sổ địa chỉ?',
      type: 'danger',
      confirmText: 'Xóa địa chỉ',
    });
    if (!isOk) return;

    try {
      await customerApi.deleteAddress(id);
      setAddresses((prev) => prev.filter((a) => a.DiaChiId !== id));
      showToast('Đã xóa địa chỉ thành công');
    } catch (err) {
      showToast(err.message || 'Lỗi khi xóa địa chỉ', 'error');
    }
  };

  const handleSetDefaultAddress = async (id) => {
    try {
      await customerApi.setDefaultAddress(id, user?.NguoiDungId);
      const updated = await customerApi.getAddresses(user?.NguoiDungId);
      setAddresses(updated || []);
      showToast('Đã đặt làm địa chỉ mặc định');
    } catch (err) {
      showToast(err.message || 'Lỗi đặt địa chỉ mặc định', 'error');
    }
  };

  const handleRemoveWishlist = async (sanPhamId) => {
    try {
      if (removeFromWishlist) {
        await removeFromWishlist(sanPhamId);
      } else {
        await customerApi.toggleWishlist({
          userId: user?.NguoiDungId,
          sanPhamId,
        });
      }
      setWishlist((prev) =>
        prev.filter((w) => w.SanPhamId !== sanPhamId && w.SanPham?.SanPhamId !== sanPhamId)
      );
      if (fetchWishlist) fetchWishlist();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const menuItems = [
    { id: 'info', label: 'Thông tin tài khoản', icon: User },
    { id: 'addresses', label: 'Sổ địa chỉ nhận hàng', icon: MapPin },
    { id: 'wishlist', label: 'Truyện tranh yêu thích', icon: Heart },
    { id: 'vouchers', label: 'Ví voucher', icon: TicketPercent },
    { id: 'complaints', label: 'Lịch sử hỗ trợ & Khiếu nại', icon: AlertCircle },
    { id: 'password', label: 'Đổi mật khẩu', icon: Lock },
  ];

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-extrabold text-slate-900 font-display">
          Tài Khoản & Thông Tin Khách Hàng
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Quản lý thông tin hồ sơ, sổ địa chỉ nhận sách và danh sách truyện tranh yêu thích của bạn
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Navigation Sidebar */}
        <div className="md:col-span-4 bg-white rounded-3xl border border-slate-200/80 p-4 shadow-xs space-y-3">
          {/* Hộp tóm tắt thông tin người dùng với Ảnh đại diện */}
          <div className="flex items-center gap-3.5 p-3.5 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 rounded-2xl border border-orange-200/80">
            <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-orange-400 bg-white shrink-0 shadow-xs">
              {anhDaiDien || user?.AnhDaiDien ? (
                <img
                  src={anhDaiDien || user?.AnhDaiDien}
                  alt={user?.HoTen || 'Avatar'}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-orange-100 text-orange-600 font-bold text-base">
                  {(user?.HoTen || 'U').charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-900 truncate">
                {user?.HoTen || 'Khách hàng Bookora'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{user?.Email || ''}</div>
              <div className="mt-1">
                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-100 text-[#ea580c]">
                  {user?.VaiTro === 'Admin' ? 'Quản Trị Viên' : user?.VaiTro === 'NguoiBan' ? 'Người Bán' : 'Khách Hàng'}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 pt-1 border-t border-slate-100">
            {menuItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full text-left px-4 py-3 rounded-2xl text-xs font-bold flex items-center gap-3 transition-all cursor-pointer ${
                    activeTab === item.id
                      ? 'bg-orange-500 text-white shadow-md shadow-orange-500/25'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Content Area */}
        <div className="md:col-span-8 bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs">
          {/* Tab 1: Info (U007, U008) */}
          {activeTab === 'info' && (
            <form onSubmit={handleUpdateInfo} noValidate className="space-y-5">
              <h2 className="text-base font-bold text-slate-900 pb-3 border-b border-slate-100">
                Cập Nhật Thông Tin Tài Khoản
              </h2>

              {/* Khối tải và thay đổi Ảnh Đại Diện */}
              <div className="flex flex-col sm:flex-row items-center gap-5 p-4 bg-orange-50/50 rounded-2xl border border-orange-200/70">
                <div className="relative group w-24 h-24 rounded-full overflow-hidden border-3 border-orange-400 bg-white shadow-md shrink-0">
                  {anhDaiDien || user?.AnhDaiDien ? (
                    <img
                      src={anhDaiDien || user?.AnhDaiDien}
                      alt={user?.HoTen || 'Avatar'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-orange-100 text-orange-600 font-black text-2xl">
                      {(hoTen || user?.HoTen || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}

                  {/* Lớp phủ đổi ảnh khi hover */}
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="absolute inset-0 bg-black/50 hover:bg-black/65 flex flex-col items-center justify-center text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    title="Bấm để chọn ảnh từ máy tính"
                  >
                    <Camera className="w-5 h-5 mb-0.5" />
                    <span>Đổi ảnh</span>
                  </button>

                  {uploadingAvatar && (
                    <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center text-white text-[10px] font-bold gap-1">
                      <Loader2 className="w-5 h-5 animate-spin text-orange-300" />
                      <span>Đang tải...</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2 flex-1 text-center sm:text-left">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800">Ảnh đại diện người dùng</h3>
                    <p className="text-[11px] text-slate-500">
                      Chọn file ảnh từ máy tính hoặc dán URL. Hỗ trợ định dạng JPG, PNG, WEBP tối đa 5MB.
                    </p>
                  </div>

                  {/* Hidden file input */}
                  <input
                    type="file"
                    ref={avatarInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarFileSelect}
                  />

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="px-3.5 py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                    >
                      {uploadingAvatar ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang tải ảnh lên...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Chọn ảnh từ máy tính</span>
                        </>
                      )}
                    </button>

                    <div className="flex-1 min-w-[200px] max-w-sm">
                      <input
                        type="text"
                        placeholder="Hoặc dán URL ảnh trực tiếp..."
                        value={anhDaiDien}
                        onChange={(e) => setAnhDaiDien(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Họ và tên</label>
                  <input
                    type="text"
                    value={hoTen}
                    onChange={(e) => setHoTen(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Số điện thoại</label>
                  <input
                    type="tel"
                    value={soDienThoai}
                    onChange={(e) => setSoDienThoai(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Email đăng nhập</label>
                <input
                  type="email"
                  value={user?.Email || 'khachhang@bookora.vn'}
                  disabled
                  className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-500 cursor-not-allowed"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition-all cursor-pointer"
              >
                Lưu Thay Đổi
              </button>
            </form>
          )}

          {/* Tab 2: Addresses (U009: Cascading Dropdowns) */}
          {activeTab === 'addresses' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">Sổ Địa Chỉ Giao Hàng</h2>
                <button
                  type="button"
                  onClick={() => setNewAddrModal(true)}
                  className="px-3.5 py-1.5 bg-orange-50 text-orange-600 border border-orange-200 rounded-xl text-xs font-bold hover:bg-orange-100 flex items-center gap-1 transition-all"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm Địa Chỉ
                </button>
              </div>

              <div className="space-y-3">
                {addresses.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">Chưa có địa chỉ nào được lưu.</p>
                ) : (
                  addresses.map((a) => (
                    <div
                      key={a.DiaChiId}
                      className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-3"
                    >
                      <div className="text-xs space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-800">{a.TenNguoiNhan}</span>
                          <span className="text-slate-500">({a.SoDienThoai})</span>
                          {(a.LaMacDinh === 1 || a.LaMacDinh === true) && (
                            <span className="px-2 py-0.5 bg-orange-100 text-orange-700 text-[10px] font-bold rounded-full">
                              Mặc định
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600">
                          {a.DiaChiChiTiet}, {a.PhuongXa}, {a.QuanHuyen}, {a.TinhThanh}
                        </p>
                      </div>

                      {/* Action buttons: Sửa, Xóa, Đặt mặc định */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!(a.LaMacDinh === 1 || a.LaMacDinh === true) && (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultAddress(a.DiaChiId)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-orange-600 hover:bg-orange-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                            title="Đặt làm địa chỉ mặc định"
                          >
                            Đặt mặc định
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenEditAddr(a)}
                          className="p-1.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                          title="Chỉnh sửa địa chỉ"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAddress(a.DiaChiId)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Xóa địa chỉ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Add Address Modal with Dropdowns */}
              {newAddrModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
                  <form onSubmit={handleAddAddress} noValidate className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 shadow-2xl relative">
                    <button
                      type="button"
                      onClick={() => setNewAddrModal(false)}
                      className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    <h3 className="text-base font-extrabold text-slate-900">Thêm Địa Chỉ Giao Hàng</h3>

                    <input
                      type="text"
                      placeholder="Họ tên người nhận *"
                      value={newAddrName}
                      onChange={(e) => setNewAddrName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      required
                    />

                    <input
                      type="tel"
                      placeholder="Số điện thoại nhận hàng *"
                      value={newAddrPhone}
                      onChange={(e) => setNewAddrPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      required
                    />

                    {/* Cascading dropdowns */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <select
                        value={newAddrProvince}
                        onChange={handleProvinceChange}
                        className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                      >
                        {VIETNAM_PROVINCES.map((p) => (
                          <option key={p.name} value={p.name}>{p.name}</option>
                        ))}
                      </select>

                      <select
                        value={newAddrDistrict}
                        onChange={handleDistrictChange}
                        className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                      >
                        {availableDistricts.map((d) => (
                          <option key={d.name} value={d.name}>{d.name}</option>
                        ))}
                      </select>

                      <select
                        value={newAddrWard}
                        onChange={(e) => setNewAddrWard(e.target.value)}
                        className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                      >
                        {availableWards.map((w) => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </select>
                    </div>

                    <input
                      type="text"
                      placeholder="Số nhà, tên ngõ, tòa nhà *"
                      value={newAddrDetail}
                      onChange={(e) => setNewAddrDetail(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      required
                    />

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setNewAddrModal(false)}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20"
                      >
                        Lưu Địa Chỉ
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Edit Address Modal */}
              {editAddrModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-4">
                  <form onSubmit={handleUpdateAddress} noValidate className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 shadow-2xl relative">
                    <button
                      type="button"
                      onClick={() => setEditAddrModal(false)}
                      className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    <h3 className="text-base font-extrabold text-slate-900">Chỉnh Sửa Địa Chỉ Nhận Hàng</h3>

                    <input
                      type="text"
                      placeholder="Họ tên người nhận *"
                      value={editAddrName}
                      onChange={(e) => setEditAddrName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      required
                    />

                    <input
                      type="tel"
                      placeholder="Số điện thoại nhận hàng *"
                      value={editAddrPhone}
                      onChange={(e) => setEditAddrPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      required
                    />

                    {/* Cascading dropdowns for edit */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <select
                        value={editAddrProvince}
                        onChange={handleEditProvinceChange}
                        className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                      >
                        {VIETNAM_PROVINCES.map((p) => (
                          <option key={p.name} value={p.name}>{p.name}</option>
                        ))}
                      </select>

                      <select
                        value={editAddrDistrict}
                        onChange={handleEditDistrictChange}
                        className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                      >
                        {editAvailableDistricts.map((d) => (
                          <option key={d.name} value={d.name}>{d.name}</option>
                        ))}
                      </select>

                      <select
                        value={editAddrWard}
                        onChange={(e) => setEditAddrWard(e.target.value)}
                        className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                      >
                        {editAvailableWards.map((w) => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </select>
                    </div>

                    <input
                      type="text"
                      placeholder="Số nhà, tên ngõ, tòa nhà *"
                      value={editAddrDetail}
                      onChange={(e) => setEditAddrDetail(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      required
                    />

                    <label className="flex items-center gap-2 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={editAddrIsDefault}
                        onChange={(e) => setEditAddrIsDefault(e.target.checked)}
                        className="rounded text-orange-500 focus:ring-orange-400"
                      />
                      <span className="text-xs font-semibold text-slate-700">Đặt làm địa chỉ giao hàng mặc định</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditAddrModal(false)}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 cursor-pointer"
                      >
                        Lưu Cập Nhật
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Wishlist (U028, U029, U030: Hoàn chỉnh với bảng YeuThich) */}
          {activeTab === 'wishlist' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
                  Danh Sách Truyện Yêu Thích ({wishlist.length})
                </h2>
              </div>

              {wishlist.length === 0 ? (
                /* Empty state cho Wishlist */
                <div className="py-16 text-center space-y-3">
                  <div className="w-16 h-16 bg-rose-50 text-rose-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
                    <Heart className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-700">Chưa có truyện nào trong danh sách</h3>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                      Hãy bấm vào icon trái tim trên các tập truyện để lưu lại và theo dõi tập mới thuận tiện hơn!
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {wishlist.map((w) => {
                    const p = w.SanPham;
                    if (!p) return null;
                    const price = p.GiaKhuyenMai || p.Gia || 0;
                    return (
                      <div
                        key={w.YeuThichId || p.SanPhamId}
                        className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-200/80 hover:border-orange-300 hover:shadow-md transition-all flex items-center justify-between gap-3 group"
                      >
                        <div
                          onClick={() => onSelectProduct && onSelectProduct(p.SanPhamId)}
                          className="flex items-center gap-3 cursor-pointer min-w-0"
                        >
                          <img
                            src={p.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80'}
                            alt=""
                            className="w-14 h-18 object-cover rounded-xl border border-slate-200 flex-shrink-0 shadow-2xs group-hover:scale-105 transition-transform"
                          />
                          <div className="min-w-0">
                            <span className="text-[10px] text-sky-600 font-bold block">{p.TenDanhMuc || 'Manga'}</span>
                            <h4 className="text-xs font-extrabold text-slate-800 line-clamp-1 group-hover:text-orange-600 transition-colors">
                              {p.TenSanPham}
                            </h4>
                            <span className="text-xs font-black text-orange-600 block mt-1">
                              {price.toLocaleString()}đ
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => addToCart(p.SanPhamId, 1, p)}
                            className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center gap-1"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" /> Mua
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveWishlist(p.SanPhamId)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors text-center"
                            title="Xóa khỏi yêu thích"
                          >
                            <Trash2 className="w-3.5 h-3.5 mx-auto" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab: Ví Voucher Của Khách Hàng (Mã đã lưu & Nút dùng ngay) */}
          {activeTab === 'vouchers' && (
            <div className="space-y-6">
              {/* Header của Tab Ví Voucher */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <TicketPercent className="w-5 h-5 text-orange-500" />
                    Ví Voucher &amp; Mã Giảm Giá Của Tôi
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Danh sách các mã ưu đãi bạn đã thu thập. Bấm "Dùng ngay" để sao chép mã và tới giỏ hàng áp dụng.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={loadUserVouchers}
                    disabled={loadingVouchers}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                    title="Làm mới ví voucher"
                  >
                    <RefreshCw size={13} className={loadingVouchers ? 'animate-spin text-orange-500' : ''} />
                    <span>Làm mới</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (setCurrentTab) setCurrentTab('vouchers');
                      else navigate('/vouchers');
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition cursor-pointer"
                  >
                    <Sparkles size={13} />
                    <span>Săn Thêm Mã</span>
                  </button>
                </div>
              </div>

              {/* Bộ lọc loại mã: Tất cả | Toàn Sàn | Mã Shop */}
              <div className="flex items-center gap-2">
                {[
                  { id: 'ALL', label: `Tất cả (${savedCodes.length})` },
                  { id: 'PLATFORM', label: 'Mã Toàn Sàn' },
                  { id: 'SHOP', label: 'Mã Gian Hàng' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setVoucherFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      voucherFilter === f.id
                        ? 'bg-orange-500 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Danh sách thẻ Voucher trong Ví */}
              {loadingVouchers ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="bg-slate-50 border border-slate-200 p-4 rounded-2xl animate-pulse space-y-3">
                      <div className="flex justify-between items-center">
                        <div className="h-4 w-20 bg-slate-200 rounded" />
                        <div className="h-5 w-16 bg-slate-200 rounded-lg" />
                      </div>
                      <div className="h-3 w-32 bg-slate-200 rounded" />
                      <div className="h-8 bg-slate-200 rounded-xl" />
                      <div className="h-6 w-full bg-slate-200 rounded-lg" />
                    </div>
                  ))}
                </div>
              ) : userSavedVouchers.length === 0 ? (
                <div className="bg-slate-50/70 border border-dashed border-orange-200 rounded-3xl p-8 sm:p-12 text-center max-w-md mx-auto space-y-4 my-4">
                  <div className="w-16 h-16 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mx-auto shadow-inner">
                    <TicketPercent className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">
                      Ví voucher của bạn đang trống!
                    </h3>
                    <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                      Bạn chưa lưu mã giảm giá nào. Hãy ghé trang Săn Mã Giảm Giá để thu thập các mã ưu đãi toàn sàn, miễn phí vận chuyển và voucher độc quyền từ các gian hàng nhé!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (setCurrentTab) setCurrentTab('vouchers');
                      else navigate('/vouchers');
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition cursor-pointer"
                  >
                    <Sparkles size={14} />
                    <span>Khám Phá &amp; Săn Mã Ngay</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {userSavedVouchers.map((v) => {
                    const code = v.MaCode || v.code;
                    const isShop = Boolean(
                      (v.CuaHangId && Number(v.CuaHangId) > 0) ||
                      v.IsShopVoucher === true ||
                      v.IsShopVoucher === 1
                    );
                    const shopId = (v.CuaHangId && Number(v.CuaHangId) > 0) ? Number(v.CuaHangId) : null;
                    const shopName = isShop
                      ? (v.TenCuaHang && v.TenCuaHang !== 'Bookora Toàn Sàn' ? v.TenCuaHang : (shopId ? `Gian Hàng #${shopId}` : 'Gian Hàng Đối Tác'))
                      : 'Toàn Sàn Bookora';
                    const minOrder = Number(v.DonHangToiThieu ?? v.min ?? 0);
                    const discountValue = Number(v.GiaTriGiam ?? v.GiamGia ?? 0);
                    const loai = (v.LoaiGiamGia || '').toLowerCase();
                    const isFreeship =
                      loai === 'freeship' ||
                      loai === 'vanchuyen' ||
                      (v.MoTa || '').toLowerCase().includes('vận chuyển') ||
                      (v.MoTa || '').toLowerCase().includes('freeship');

                    const discountDisplay = isFreeship
                      ? 'Freeship'
                      : loai === 'phantram'
                      ? `Giảm ${discountValue}%`
                      : discountValue > 0
                      ? `Giảm ${discountValue.toLocaleString()}đ`
                      : 'Mã Ưu Đãi';

                    let expiryStr = 'HSD: Vô thời hạn';
                    let isExpiringSoon = false;
                    if (v.NgayKetThuc) {
                      const expDate = new Date(v.NgayKetThuc);
                      if (!isNaN(expDate.getTime())) {
                        expiryStr = `HSD: ${expDate.toLocaleDateString('vi-VN')}`;
                        const diffDays = Math.ceil((expDate - new Date()) / (1000 * 60 * 60 * 24));
                        if (diffDays >= 0 && diffDays <= 3) {
                          isExpiringSoon = true;
                          expiryStr = `Còn ${diffDays} ngày`;
                        }
                      }
                    }

                    return (
                      <div
                        key={v.MaGiamGiaId || code}
                        className="bg-white rounded-2xl border border-orange-200/90 p-4 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-3 group hover:border-orange-400"
                      >
                        <div className="space-y-2">
                          {/* Dòng 1: Phân loại & Mức giảm */}
                          <div className="flex items-center justify-between gap-2">
                            {isShop ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800">
                                <Store size={11} className="shrink-0" />
                                <span>Mã Gian Hàng</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-100 text-[#d96521]">
                                <ShieldCheck size={11} className="shrink-0" />
                                <span>Toàn Sàn Bookora</span>
                              </span>
                            )}

                            {v.DaSuDung || v.daSuDung ? (
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-300 shrink-0">
                                Đã sử dụng
                              </span>
                            ) : (
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[11px] font-black shrink-0 ${
                                  isFreeship
                                    ? 'bg-emerald-500 text-white'
                                    : 'bg-orange-500 text-white'
                                }`}
                              >
                                {discountDisplay}
                              </span>
                            )}
                          </div>

                          {/* Dòng 2: TÁCH TÊN SHOP XUỐNG MỘT DÒNG RIÊNG (Khuyên dùng – dễ đọc nhất) */}
                          <div className="pt-0.5">
                            {isShop ? (
                              <div
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-800 truncate"
                                title={`Gian hàng: ${shopName}`}
                              >
                                <Store size={13} className="shrink-0 text-sky-600" />
                                <span className="truncate">{shopName}</span>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 truncate">
                                <ShieldCheck size={13} className="shrink-0 text-orange-500" />
                                <span className="truncate">Áp dụng cho mọi đơn hàng Bookora</span>
                              </div>
                            )}
                          </div>

                          {/* Dòng 3: Box Code & Nút Copy */}
                          <div className="p-2.5 bg-gradient-to-r from-orange-50/90 to-amber-50/50 border border-dashed border-orange-300 rounded-xl flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Mã Giảm Giá</div>
                              <div className="text-sm font-black font-mono tracking-wider text-slate-900 truncate">
                                {code}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCopyVoucherCode(code)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all shrink-0 cursor-pointer ${
                                copiedCode === code
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white border border-orange-200 text-orange-600 hover:bg-orange-50 shadow-2xs'
                              }`}
                              title="Sao chép mã vào clipboard"
                            >
                              {copiedCode === code ? (
                                <>
                                  <Check size={12} />
                                  <span>Đã chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy size={12} />
                                  <span>Sao chép</span>
                                </>
                              )}
                            </button>
                          </div>

                          {/* Dòng 4: Điều kiện & HSD */}
                          <div className="space-y-0.5 text-[11px] text-slate-500 font-medium">
                            <div className="truncate">
                              Đơn tối thiểu: <strong className="text-slate-800">{minOrder > 0 ? `${minOrder.toLocaleString()}đ` : '0đ'}</strong>
                              {v.GiamToiDa && Number(v.GiamToiDa) > 0 && (
                                <span> • Tối đa: <strong className="text-slate-800">{Number(v.GiamToiDa).toLocaleString()}đ</strong></span>
                              )}
                            </div>
                            <div className={`truncate flex items-center gap-1 ${isExpiringSoon ? 'text-rose-600 font-bold' : 'text-slate-400'}`}>
                              <Clock size={11} className="shrink-0" />
                              <span className="truncate">{expiryStr}</span>
                            </div>
                          </div>
                        </div>

                        {/* Dòng 5: Thao tác Dùng ngay & Gỡ bỏ */}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleRemoveSavedVoucher(code)}
                            className="text-[11px] text-slate-400 hover:text-rose-600 font-semibold flex items-center gap-1 py-1 px-1.5 transition cursor-pointer"
                            title="Xóa mã này khỏi ví voucher"
                          >
                            <Trash2 size={12} />
                            <span>Gỡ khỏi ví</span>
                          </button>

                          <button
                            type="button"
                            disabled={v.DaSuDung || v.daSuDung}
                            onClick={() => handleUseVoucher(v)}
                            className={`py-1.5 px-4 text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer ${
                              v.DaSuDung || v.daSuDung
                                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                : 'bg-orange-500 hover:bg-orange-600 text-white active:scale-95'
                            }`}
                            title="Áp dụng mã này vào giỏ hàng ngay"
                          >
                            <span>Dùng ngay</span>
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Complaints & Support History (U051) */}
          {activeTab === 'complaints' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-orange-500" />
                    Lịch Sử Hỗ Trợ &amp; Khiếu Nại
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Theo dõi tiến độ xử lý và phản hồi từ Ban Quản Trị đối với các phiếu yêu cầu, khiếu nại của bạn.
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={loadMyComplaints}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    Làm mới
                  </button>

                  <a
                    href="/contact"
                    className="px-4 py-2 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-xl text-xs font-bold shadow-sm shadow-orange-500/20 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Gửi yêu cầu hỗ trợ mới</span>
                  </a>
                </div>
              </div>

              {/* Lịch sử phiếu hỗ trợ / khiếu nại */}
              <div className="space-y-3">
                {loadingComplaints ? (
                  <div className="py-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                    <Loader2 size={16} className="animate-spin text-orange-500" />
                    <span>Đang tải lịch sử hỗ trợ &amp; khiếu nại...</span>
                  </div>
                ) : myComplaints.length === 0 ? (
                  <div className="py-12 text-center bg-slate-50/60 rounded-3xl border border-dashed border-slate-200 p-6 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#ef7a34] flex items-center justify-center mx-auto">
                      <AlertCircle size={22} />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-700">
                        Bạn chưa gửi phiếu hỗ trợ hoặc khiếu nại nào.
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Khi gặp vấn đề về đơn hàng, chất lượng sách hoặc cần trợ giúp, bạn có thể tạo phiếu yêu cầu ngay.
                      </p>
                    </div>
                    <a
                      href="/contact"
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Gửi yêu cầu hỗ trợ ngay</span>
                    </a>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {myComplaints.map((c) => {
                      const isHandled = c.TrangThai === 'DaXuLy' || c.TrangThai === 1 || c.TrangThaiSo === 1;
                      const ticketCode = c.MaPhieu || ('#LH' + String(c.LienHeId || c.KhieuNaiId || 1).padStart(6, '0'));
                      const topicLabel = c.ChuDe || 'Hỗ trợ chung';

                      return (
                        <div
                          key={c.LienHeId || c.KhieuNaiId || Math.random()}
                          className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-3 transition hover:border-orange-200"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-[11px] font-black text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                                {ticketCode}
                              </span>
                              <h4 className="text-xs font-extrabold text-slate-900">
                                {c.TieuDe || topicLabel}
                              </h4>
                              {c.MaDonHang && (
                                <span className="text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md">
                                  Đơn: {c.MaDonHang}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                                <Clock size={11} />
                                {c.NgayTao ? new Date(c.NgayTao).toLocaleString('vi-VN') : ''}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                                  isHandled
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {isHandled ? (
                                  <>
                                    <CheckCircle size={10} />
                                    <span>Đã phản hồi</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock size={10} />
                                    <span>Chờ xử lý</span>
                                  </>
                                )}
                              </span>
                            </div>
                          </div>

                          <div className="text-xs text-slate-600 bg-slate-50/80 p-3.5 rounded-xl border border-slate-100 leading-relaxed whitespace-pre-wrap">
                            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">
                              Nội dung đã gửi:
                            </div>
                            {c.NoiDung}
                          </div>

                          {c.PhanHoiAdmin ? (
                            <div className="p-4 bg-blue-50/80 border border-blue-200 rounded-xl space-y-2">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <span className="text-[11px] font-extrabold text-blue-900 flex items-center gap-1.5">
                                  <Shield className="w-3.5 h-3.5 text-blue-600" />
                                  Phản hồi từ Ban Quản Trị Bookora:
                                </span>
                                {(c.NgayPhanHoi || c.NgayXuLy) && (
                                  <span className="text-[10px] text-blue-600 font-medium">
                                    {new Date(c.NgayPhanHoi || c.NgayXuLy).toLocaleString('vi-VN')}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-blue-950 leading-relaxed font-medium whitespace-pre-wrap">
                                {c.PhanHoiAdmin}
                              </p>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400 italic flex items-center gap-1.5 px-1">
                              <Clock size={12} className="text-slate-400" />
                              <span>Ban Quản Trị đang tiếp nhận và xem xét giải quyết phiếu của bạn...</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 5: Password (U005) */}
          {activeTab === 'password' && (
            <form onSubmit={handleChangePassword} noValidate className="space-y-4">
              <h2 className="text-base font-bold text-slate-900 pb-3 border-b border-slate-100">
                Đổi Mật Khẩu Đăng Nhập
              </h2>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Mật khẩu hiện tại *</label>
                <input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Mật khẩu mới *</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Xác nhận mật khẩu mới *</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-md transition-all"
              >
                Cập Nhật Mật Khẩu
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
