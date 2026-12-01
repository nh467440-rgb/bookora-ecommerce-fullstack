import React, { useState, useEffect, useRef } from 'react';
import CategoryManagement from '../ManageCategories/CategoryManagement.jsx';
import VoucherManagement from '../ManageVouchers/VoucherManagement.jsx';
import BannerManagement from '../ManageBanners/BannerManagement.jsx';
import SystemSettings from '../SystemSettings/SystemSettings.jsx';
import { adminApi } from '../../../services/adminApi.js';
import sellerApi from '../../../services/sellerApi.js';
import { getCategoryImageUrl, DEFAULT_CATEGORY_IMG } from '../../../utils/imageUtils.js';
import {
  Plus,
  Trash2,
  Edit3,
  CheckCircle,
  CheckCircle2,
  Save,
  X,
  Eye,
  EyeOff,
  CreditCard,
  Sliders,
  BellRing,
  Send,
  Landmark,
  Wallet,
  Banknote,
  Upload,
  Loader2,
  Camera,
  Image as ImageIcon,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Truck,
} from 'lucide-react';

// Bảng ánh xạ tên tiếng Việt thân thiện cho các cài đặt hệ thống Bookora
const CONFIG_VIETNAMESE_LABELS = {
  TEN_SAN: 'Tên sàn thương mại',
  KHAU_HIEU_TRANG_CHU: 'Khẩu hiệu trang chủ (Slogan)',
  HOTLINE: 'Số điện thoại tổng đài (Hotline)',
  EMAIL_LIEN_HE: 'Email liên hệ & hỗ trợ',
  HOA_HONG_SAN: 'Tỷ lệ chiết khấu hoa hồng sàn (%)',
  TU_DONG_DUYET_TRUYEN: 'Chế độ tự động duyệt truyện đăng tải (1: Bật, 0: Tắt)',
  FREESHIP_MIN_TOTAL: 'Giá trị đơn tối thiểu miễn phí vận chuyển (VNĐ)',
};

// Danh sách các ngân hàng phổ biến tại Việt Nam tích hợp chuẩn VietQR
export const VIETNAM_BANKS = [
  { bin: '970422', shortName: 'MB', name: 'MB Bank (Quân Đội)' },
  { bin: '970436', shortName: 'VCB', name: 'Vietcombank' },
  { bin: '970407', shortName: 'TCB', name: 'Techcombank' },
  { bin: '970415', shortName: 'CTG', name: 'VietinBank' },
  { bin: '970418', shortName: 'BIDV', name: 'BIDV' },
  { bin: '970416', shortName: 'ACB', name: 'ACB' },
  { bin: '970432', shortName: 'VPB', name: 'VPBank' },
  { bin: '970423', shortName: 'TPB', name: 'TPBank' },
  { bin: '970405', shortName: 'VBA', name: 'Agribank' },
  { bin: '970426', shortName: 'MSB', name: 'MSB' },
  { bin: '970441', shortName: 'VIB', name: 'VIB' },
  { bin: '970403', shortName: 'STB', name: 'Sacombank' },
  { bin: '970437', shortName: 'HDB', name: 'HDBank' },
  { bin: '970448', shortName: 'OCB', name: 'OCB' },
  { bin: '970443', shortName: 'SHB', name: 'SHB' },
  { bin: '970440', shortName: 'SEAB', name: 'SeABank' },
  { bin: '970449', shortName: 'LPB', name: 'LPBank' },
];

// Nhãn tiếng Việt và màu sắc cho từng loại hình thức thanh toán trên sàn
const PAYMENT_TYPE_BADGES = {
  ChuyenKhoan: {
    label: 'Chuyển khoản Ngân hàng',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: Landmark,
  },
  MoMo: {
    label: 'Ví điện tử MoMo',
    cls: 'bg-pink-50 text-pink-700 border-pink-200',
    icon: Wallet,
  },
  COD: {
    label: 'Thanh toán khi nhận hàng (COD)',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Banknote,
  },
  VNPay: {
    label: 'Cổng thanh toán VNPay / ATM',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: CreditCard,
  },
};

// Trang quản trị danh mục, khuyến mãi, banner, vận chuyển, cài đặt thông tin và thanh toán
export const Config = ({ initialTab = 'vouchers' }) => {
  if (initialTab === 'categories') {
    return <CategoryManagement />;
  }
  if (initialTab === 'vouchers') {
    return <VoucherManagement />;
  }
  if (initialTab === 'banners') {
    return <BannerManagement />;
  }
  if (initialTab === 'notifications') {
    return <SystemSettings initialSubTab="notifications" />;
  }
  if (initialTab === 'system' || initialTab === 'general' || initialTab === 'payment') {
    return <SystemSettings initialSubTab={initialTab} />;
  }

  const [activeTab, setActiveTab] = useState(initialTab === 'categories' ? 'vouchers' : initialTab);
  // Tab con bên trong mục "Cài đặt thông tin": 'general' | 'payment' | 'notifications'
  const [systemSubTab, setSystemSubTab] = useState('general');

  const [categories, setCategories] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [banners, setBanners] = useState([]);
  const [shippingFees, setShippingFees] = useState([]);
  const [shippingDrafts, setShippingDrafts] = useState({});
  const [systemConfigs, setSystemConfigs] = useState([]);
  const [configDrafts, setConfigDrafts] = useState({});
  const [paymentConfigs, setPaymentConfigs] = useState([]);
  const [paymentDrafts, setPaymentDrafts] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');

  // Các biến quản lý hộp thoại thêm hoặc sửa danh mục truyện
  const [catModal, setCatModal] = useState(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catImage, setCatImage] = useState('');
  const [uploadingCatImage, setUploadingCatImage] = useState(false);
  const [showCatUrlInput, setShowCatUrlInput] = useState(false);
  const catFileInputRef = useRef(null);
  const [draggedCatIndex, setDraggedCatIndex] = useState(null);

  // Kéo thả & đổi thứ tự danh mục truyện
  const handleMoveCategory = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const newCats = [...categories];
    const [moved] = newCats.splice(index, 1);
    newCats.splice(targetIndex, 0, moved);
    setCategories(newCats);
    showToast(`Đã chuyển thứ tự danh mục "${moved.TenDanhMuc}"!`);
    try {
      localStorage.setItem('bookora_category_order', JSON.stringify(newCats.map((c) => c.DanhMucId)));
    } catch {}
  };

  const handleDragStart = (e, index) => {
    setDraggedCatIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e, targetIndex) => {
    e.preventDefault();
    if (draggedCatIndex === null || draggedCatIndex === targetIndex) return;
    const newCats = [...categories];
    const [moved] = newCats.splice(draggedCatIndex, 1);
    newCats.splice(targetIndex, 0, moved);
    setCategories(newCats);
    setDraggedCatIndex(null);
    showToast(`Đã sắp xếp danh mục "${moved.TenDanhMuc}" vào vị trí #${targetIndex + 1}!`);
    try {
      localStorage.setItem('bookora_category_order', JSON.stringify(newCats.map((c) => c.DanhMucId)));
    } catch {}
  };

  // Các biến quản lý hộp thoại phát hành hoặc cập nhật mã giảm giá
  const [voucherModal, setVoucherModal] = useState(false);
  const [voucherForm, setVoucherForm] = useState({
    MaGiamGiaId: null,
    MaCode: '',
    LoaiGiamGia: 'PhanTram',
    GiaTriGiam: 10,
    GiamToiDa: 30000,
    DonHangToiThieu: 100000,
    SoLuotSuDung: 50,
    NgayKetThuc: '2026-12-31',
    MoTa: 'Mã ưu đãi toàn sàn Bookora',
  });

  // Các biến quản lý hộp thoại thêm hoặc sửa banner sự kiện trang chủ
  const [bannerModal, setBannerModal] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const bannerFileInputRef = useRef(null);
  const [bannerForm, setBannerForm] = useState({
    BannerId: null,
    TieuDe: '',
    HinhAnh: '',
    DuongDanLienKet: '/flash-sale',
    ThuTuHienThi: 1,
    TrangThai: 1,
  });

  // Các biến quản lý hộp thoại thêm mới biểu phí vận chuyển khu vực
  const [shippingModal, setShippingModal] = useState(false);
  const [shippingForm, setShippingForm] = useState({
    KhuVuc: '',
    TinhThanh: '',
    PhiVanChuyen: 25000,
    DonHangToiThieuFreeship: 250000,
    ThoiGianGiaoDuKien: '2 - 3 ngày',
  });

  // Các biến quản lý hộp thoại thêm mới phương thức thanh toán
  const [paymentModal, setPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    LoaiPhuongThuc: 'ChuyenKhoan',
    TenPhuongThuc: 'Chuyển khoản Ngân hàng MB Bank',
    TenChuTaiKhoan: '',
    SoTaiKhoan: '',
    NganHangHoacVi: 'MB Bank (Quân Đội)',
    BankBin: '970422',
    HuongDan: 'BOOKORA [Mã đơn hàng]',
    TrangThai: 1,
  });

  // Các biến quản lý biểu mẫu gửi thông báo toàn hệ thống
  const [notifForm, setNotifForm] = useState({
    TieuDe: '',
    NoiDung: '',
    TargetRole: 'All',
    LoaiThongBao: 'HeThong',
  });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Hiển thị thông báo ngắn khi lưu cấu hình thành công
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Tải toàn bộ dữ liệu cấu hình hệ thống từ máy chủ (chỉ hiện khung tải ở lần đầu tiên)
  const loadConfigData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [catRes, vouRes, banRes, sysRes, payRes, notifRes, shipRes] = await Promise.all([
        adminApi.getCategories(),
        adminApi.getVouchers(),
        adminApi.getBanners(),
        adminApi.getSystemConfigs(),
        adminApi.getPaymentConfigs(),
        adminApi.getAdminNotifications(),
        adminApi.getShippingFees ? adminApi.getShippingFees() : Promise.resolve({ success: false }),
      ]);
      if (catRes.success && catRes.data) {
        let list = catRes.data;
        try {
          const savedOrder = JSON.parse(localStorage.getItem('bookora_category_order') || '[]');
          if (Array.isArray(savedOrder) && savedOrder.length > 0) {
            list = [...list].sort((a, b) => {
              const idxA = savedOrder.indexOf(a.DanhMucId);
              const idxB = savedOrder.indexOf(b.DanhMucId);
              if (idxA !== -1 && idxB !== -1) return idxA - idxB;
              if (idxA !== -1) return -1;
              if (idxB !== -1) return 1;
              return 0;
            });
          }
        } catch {}
        setCategories(list);
      }
      if (vouRes.success && vouRes.data) setVouchers(vouRes.data);
      if (banRes.success && banRes.data) setBanners(banRes.data);
      if (sysRes.success && sysRes.data) {
        setSystemConfigs(sysRes.data);
        const cfgMap = {};
        sysRes.data.forEach((c) => {
          const key = c.TenCauHinh || c.MaCauHinh;
          cfgMap[key] = c.GiaTri;
        });
        setConfigDrafts(cfgMap);
      }
      if (payRes.success && payRes.data) {
        setPaymentConfigs(payRes.data);
        const pMap = {};
        payRes.data.forEach((p) => {
          pMap[p.CauHinhThanhToanId] = { ...p };
        });
        setPaymentDrafts(pMap);
      }
      if (notifRes.success && notifRes.data) {
        setNotifications(notifRes.data);
      }
      if (shipRes?.success && shipRes.data) {
        setShippingFees(shipRes.data);
      }
    } catch (e) {
      console.error('Lỗi tải cấu hình:', e);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadConfigData(true);
  }, []);

  // Tải trực tiếp file ảnh danh mục từ máy tính lên máy chủ và xem trước tức thì
  const handleCatFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn file hình ảnh hợp lệ (JPG, PNG, WEBP, GIF)');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showToast('Dung lượng ảnh danh mục không được vượt quá 10MB');
      return;
    }

    setUploadingCatImage(true);
    try {
      const uploadedUrl = await sellerApi.uploadImage(file);
      if (uploadedUrl) {
        setCatImage(uploadedUrl);
        showToast('Tải ảnh danh mục lên thành công!');
      }
    } catch (err) {
      console.error('Lỗi upload ảnh danh mục:', err);
      showToast(err.message || 'Không thể tải ảnh danh mục lên máy chủ');
    } finally {
      setUploadingCatImage(false);
      if (catFileInputRef.current) catFileInputRef.current.value = '';
    }
  };

  // Lưu thông tin thêm mới hoặc cập nhật danh mục thể loại truyện
  const handleSaveCategory = async (e) => {
    e.preventDefault();
    try {
      if (catModal?.DanhMucId) {
        await adminApi.updateCategory(catModal.DanhMucId, {
          TenDanhMuc: catName,
          MoTa: catDesc,
          AnhDanhMuc: catImage || null,
          TrangThai: catModal.TrangThai ?? 1,
        });
        showToast('Đã cập nhật danh mục thể loại truyện!');
      } else {
        await adminApi.createCategory({
          TenDanhMuc: catName,
          MoTa: catDesc,
          AnhDanhMuc: catImage || null,
          TrangThai: 1,
        });
        showToast('Đã thêm danh mục thể loại mới!');
      }
      setCatModal(null);
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi lưu danh mục');
    }
  };

  // Ẩn hoặc hiển thị lại danh mục thể loại truyện trên sàn
  const handleToggleCategoryVisibility = async (cat) => {
    try {
      const res = await adminApi.toggleCategoryVisibility(cat.DanhMucId);
      if (res.success) {
        showToast(res.message);
        loadConfigData();
      }
    } catch (err) {
      showToast(err.message || 'Lỗi thay đổi trạng thái danh mục');
    }
  };

  // Xóa danh mục thể loại truyện khỏi hệ thống
  const handleDeleteCategory = async (id) => {
    try {
      await adminApi.deleteCategory(id);
      showToast('Đã xóa danh mục thể loại!');
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi xóa danh mục');
    }
  };

  // Mở hộp thoại chỉnh sửa thông tin mã giảm giá hệ thống
  const openEditVoucherModal = (v) => {
    setVoucherForm({
      MaGiamGiaId: v.MaGiamGiaId,
      CuaHangId: v.CuaHangId || ((v.MoTa?.includes('gian hàng') || v.MaCode === 'SHOP') ? 1 : null),
      MaCode: v.MaCode || '',
      LoaiGiamGia: v.LoaiGiamGia || 'PhanTram',
      GiaTriGiam: v.GiaTriGiam ?? v.PhanTramGiam ?? 10,
      GiamToiDa: v.GiamToiDa ?? 30000,
      DonHangToiThieu: v.DonHangToiThieu ?? v.DonToiThieu ?? 100000,
      SoLuotSuDung: v.SoLuotSuDung ?? v.SoLuong ?? 50,
      NgayKetThuc: String(v.NgayKetThuc || v.HanSuDung || '2026-12-31').substring(0, 10),
      MoTa: v.MoTa || 'Mã ưu đãi toàn sàn Bookora',
    });
    setVoucherModal(true);
  };

  // Tạo mới hoặc cập nhật mã giảm giá khuyến mãi cho toàn sàn
  const handleSaveVoucher = async (e) => {
    e.preventDefault();
    try {
      await adminApi.saveVoucher({
        ...voucherForm,
        CuaHangId: voucherForm.CuaHangId ? Number(voucherForm.CuaHangId) : null, // Giữ nguyên CuaHangId nếu là mã của Shop
        TrangThai: 1, // Kích hoạt ngay
        GiaTriGiam: Number(voucherForm.GiaTriGiam),
        GiamToiDa: Number(voucherForm.GiamToiDa),
        DonHangToiThieu: Number(voucherForm.DonHangToiThieu),
        SoLuotSuDung: Number(voucherForm.SoLuotSuDung),
      });
      showToast(
        voucherForm.MaGiamGiaId
          ? `Đã cập nhật mã giảm giá ${voucherForm.MaCode}!`
          : `Đã phát hành mã giảm giá ${voucherForm.MaCode}!`
      );
      setVoucherModal(false);
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi lưu mã giảm giá');
    }
  };

  // Xóa mã giảm giá khỏi danh sách khuyến mãi
  const handleDeleteVoucher = async (id) => {
    try {
      await adminApi.deleteVoucher(id);
      showToast('Đã xóa mã giảm giá!');
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi xóa mã giảm giá');
    }
  };

  // Duyệt mã giảm giá do Shop phát hành
  const handleApproveVoucher = async (id) => {
    try {
      await adminApi.approveVoucher(id);
      showToast('Đã phê duyệt và kích hoạt mã giảm giá cho Shop!');
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi phê duyệt mã giảm giá');
    }
  };

  // Tải trực tiếp file ảnh banner từ máy tính lên máy chủ và xem trước tức thì
  const handleBannerFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn file hình ảnh hợp lệ (JPG, PNG, WEBP, GIF)');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showToast('Dung lượng ảnh banner không được vượt quá 10MB');
      return;
    }

    setUploadingBanner(true);
    try {
      const uploadedUrl = await sellerApi.uploadImage(file);
      if (uploadedUrl) {
        setBannerForm((prev) => ({ ...prev, HinhAnh: uploadedUrl }));
        showToast('Tải ảnh banner lên thành công!');
      }
    } catch (err) {
      console.error('Lỗi upload ảnh banner:', err);
      showToast(err.message || 'Không thể tải ảnh banner lên máy chủ');
    } finally {
      setUploadingBanner(false);
      if (bannerFileInputRef.current) bannerFileInputRef.current.value = '';
    }
  };

  // Lưu cấu hình thêm mới hoặc chỉnh sửa banner quảng cáo trang chủ
  const handleSaveBanner = async (e) => {
    e.preventDefault();
    if (!bannerForm.TieuDe?.trim()) {
      showToast('Vui lòng nhập tiêu đề chiến dịch banner');
      return;
    }
    if (!bannerForm.HinhAnh || !bannerForm.HinhAnh.trim()) {
      showToast('Vui lòng chọn hoặc tải ảnh cho banner sự kiện');
      return;
    }
    try {
      await adminApi.saveBanner({
        ...bannerForm,
        TieuDe: bannerForm.TieuDe.trim(),
        HinhAnh: bannerForm.HinhAnh.trim(),
        ThuTuHienThi: Number(bannerForm.ThuTuHienThi || 1),
      });
      showToast('Đã lưu cấu hình Banner sự kiện trang chủ!');
      setBannerModal(false);
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi lưu banner');
    }
  };

  // Bật hoặc tắt hiển thị một Banner trên trang chủ
  const handleToggleBannerStatus = async (b) => {
    try {
      const nextStatus = b.TrangThai === 1 ? 0 : 1;
      await adminApi.saveBanner({
        ...b,
        TrangThai: nextStatus,
      });
      showToast(
        nextStatus === 1
          ? `Đã bật hiển thị Banner "${b.TieuDe}"!`
          : `Đã tạm ẩn Banner "${b.TieuDe}"!`
      );
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật trạng thái Banner');
    }
  };

  // Xóa banner quảng cáo khỏi trang chủ
  const handleDeleteBanner = async (id) => {
    try {
      await adminApi.deleteBanner(id);
      showToast('Đã xóa Banner!');
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi xóa banner');
    }
  };

  // Lưu cập nhật mức phí vận chuyển khi nhấn nút Lưu trên từng dòng
  const handleSaveShippingRow = async (fee) => {
    const draft = shippingDrafts[fee.PhiVanChuyenId] || {};
    const newCost = Number(draft.PhiVanChuyen ?? fee.PhiVanChuyen ?? fee.PhiCoBan ?? 25000);
    const newKhuVuc = draft.KhuVuc ?? fee.KhuVuc;
    const newTinhThanh = draft.TinhThanh ?? fee.TinhThanh;
    try {
      await adminApi.saveShippingFee({
        ...fee,
        KhuVuc: newKhuVuc,
        TinhThanh: newTinhThanh,
        PhiVanChuyen: newCost,
        PhiCoBan: newCost,
      });
      showToast(`Đã lưu biểu phí vận chuyển khu vực "${newKhuVuc}"!`);
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật phí vận chuyển');
    }
  };

  // Thêm mới một khu vực tính phí vận chuyển
  const handleCreateShippingFee = async (e) => {
    e.preventDefault();
    try {
      await adminApi.saveShippingFee({
        KhuVuc: shippingForm.KhuVuc,
        TinhThanh: shippingForm.TinhThanh,
        PhiVanChuyen: Number(shippingForm.PhiVanChuyen),
        PhiCoBan: Number(shippingForm.PhiVanChuyen),
        DonHangToiThieuFreeship: Number(shippingForm.DonHangToiThieuFreeship),
        ThoiGianGiaoDuKien: shippingForm.ThoiGianGiaoDuKien,
        TrangThai: 1,
      });
      showToast(`Đã thêm khu vực phí vận chuyển "${shippingForm.KhuVuc}"!`);
      setShippingModal(false);
      setShippingForm({
        KhuVuc: '',
        TinhThanh: '',
        PhiVanChuyen: 25000,
        DonHangToiThieuFreeship: 250000,
        ThoiGianGiaoDuKien: '2 - 3 ngày',
      });
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi thêm khu vực phí vận chuyển');
    }
  };

  // Xóa một khu vực biểu phí vận chuyển khỏi danh sách
  const handleDeleteShippingFee = async (fee) => {
    try {
      await adminApi.deleteShippingFee(fee.PhiVanChuyenId);
      showToast(`Đã xóa biểu phí khu vực "${fee.KhuVuc}"!`);
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi xóa biểu phí vận chuyển');
    }
  };

  // Cập nhật giá trị cài đặt hệ thống Bookora
  const handleUpdateSystemConfig = async (cfg) => {
    const keyCode = cfg.TenCauHinh || cfg.MaCauHinh;
    const newVal = configDrafts[keyCode] !== undefined ? configDrafts[keyCode] : (cfg.GiaTri ?? '');
    const label = CONFIG_VIETNAMESE_LABELS[keyCode] || keyCode;
    try {
      await adminApi.saveSystemConfig({
        TenCauHinh: keyCode,
        GiaTri: String(newVal),
        MoTa: cfg.MoTa || '',
      });
      showToast(`Đã lưu cài đặt "${label}"!`);
      window.dispatchEvent(new CustomEvent('bookora:system-config-updated', {
        detail: { keyCode, value: String(newVal) }
      }));
      setSystemConfigs((prev) => {
        const found = prev.some((c) => (c.TenCauHinh || c.MaCauHinh) === keyCode);
        if (found) {
          return prev.map((c) =>
            (c.TenCauHinh || c.MaCauHinh) === keyCode ? { ...c, GiaTri: String(newVal) } : c
          );
        }
        return [...prev, { TenCauHinh: keyCode, GiaTri: String(newVal), MoTa: cfg.MoTa || '' }];
      });
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi lưu cài đặt hệ thống');
    }
  };

  // Lưu thay đổi thông tin tài khoản thanh toán trên từng dòng
  const handleSavePaymentRow = async (payId) => {
    const draft = paymentDrafts[payId];
    if (!draft) return;
    try {
      await adminApi.savePaymentConfig(draft);
      showToast(`Đã lưu cài đặt thanh toán "${draft.TenPhuongThuc}"!`);
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi lưu cài đặt thanh toán');
    }
  };

  // Bật hoặc tắt trạng thái hoạt động của một phương thức thanh toán
  const handleTogglePaymentStatus = async (pay) => {
    try {
      const nextStatus = pay.TrangThai === 1 ? 0 : 1;
      await adminApi.savePaymentConfig({
        ...pay,
        TrangThai: nextStatus,
      });
      showToast(
        nextStatus === 1
          ? `Đã kích hoạt phương thức "${pay.TenPhuongThuc}"!`
          : `Đã tạm ngưng phương thức "${pay.TenPhuongThuc}"!`
      );
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi đổi trạng thái thanh toán');
    }
  };

  // Thêm mới phương thức thanh toán cho sàn Bookora
  const handleCreatePaymentConfig = async (e) => {
    e.preventDefault();
    try {
      await adminApi.savePaymentConfig(paymentForm);
      showToast(`Đã thêm phương thức thanh toán "${paymentForm.TenPhuongThuc}"!`);
      setPaymentModal(false);
      setPaymentForm({
        LoaiPhuongThuc: 'ChuyenKhoan',
        TenPhuongThuc: 'Chuyển khoản Ngân hàng MB Bank',
        TenChuTaiKhoan: '',
        SoTaiKhoan: '',
        NganHangHoacVi: 'MB Bank (Quân Đội)',
        BankBin: '970422',
        HuongDan: 'BOOKORA [Mã đơn hàng]',
        TrangThai: 1,
      });
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi thêm phương thức thanh toán');
    }
  };

  // Xóa phương thức thanh toán khỏi danh sách cấu hình
  const handleDeletePaymentConfig = async (pay) => {
    try {
      await adminApi.deletePaymentConfig(pay.CauHinhThanhToanId);
      showToast(`Đã xóa phương thức "${pay.TenPhuongThuc}"!`);
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi xóa phương thức thanh toán');
    }
  };

  // Phát thông báo hệ thống tới người dùng toàn sàn hoặc theo vai trò
  const handleSendSystemNotification = async (e) => {
    e.preventDefault();
    if (!notifForm.TieuDe.trim() || !notifForm.NoiDung.trim()) return;
    try {
      const res = await adminApi.sendBroadcastNotification(notifForm);
      if (res.success) {
        showToast(res.message || 'Đã phát thông báo thành công!');
        setNotifForm({
          TieuDe: '',
          NoiDung: '',
          TargetRole: 'All',
          LoaiThongBao: 'HeThong',
        });
        loadConfigData();
      } else {
        showToast(res.message || 'Lỗi gửi thông báo hệ thống');
      }
    } catch (err) {
      showToast(err.message || 'Lỗi gửi thông báo hệ thống');
    }
  };

  // Xóa thông báo hệ thống khỏi danh sách
  const handleDeleteNotification = async (id) => {
    try {
      await adminApi.deleteAdminNotification(id);
      showToast('Đã xóa thông báo hệ thống!');
      loadConfigData();
    } catch (err) {
      showToast(err.message || 'Lỗi xóa thông báo');
    }
  };

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto">
      {toast && (
        <div className="fixed bottom-6 right-6 bg-[#133146] text-white px-4 py-3 rounded-xl shadow-xl z-50 flex items-center gap-2 text-xs font-semibold border border-orange-400/40">
          <CheckCircle size={16} className="text-[#ef7a34]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Khung thông tin tiêu đề của trang cấu hình đang chọn */}
      <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Cấu Hình Hệ Thống Sàn Truyện Tranh Bookora
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Quản trị tập trung: Mã giảm giá (Voucher), Banner sự kiện, Phí vận chuyển, Cài đặt vận hành &amp; Thanh toán sàn
          </p>
        </div>

        <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          Đồng bộ trực tiếp CSDL Bookora
        </span>
      </div>

      {/* Thanh tab con điều hướng dạng Pill */}
      <div className="flex flex-wrap items-center gap-1.5 bg-slate-100/80 p-1.5 rounded-xl border border-slate-200 select-none">
        <button
          type="button"
          onClick={() => setActiveTab('vouchers')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'vouchers'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
          }`}
        >
          <span>1. Mã giảm giá Voucher ({vouchers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('banners')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'banners'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
          }`}
        >
          <span>2. Banner ({banners.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('shipping')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'shipping'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
          }`}
        >
          <Truck size={13} />
          <span>3. Phí vận chuyển ({shippingFees.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('system')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'system'
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/80 font-medium'
          }`}
        >
          <span>4. Cài đặt thông tin &amp; Thanh toán</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl p-10 text-center text-xs text-slate-400 border border-slate-200">
          Đang tải dữ liệu cấu hình hệ thống...
        </div>
      ) : activeTab === 'categories' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Card Header: Title & Action Button */}
          <div className="p-5 border-b border-slate-100 flex flex-wrap justify-between items-center gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Quản Lý Danh Mục Truyện
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                  {categories.length} thể loại
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Kéo thả hoặc dùng mũi tên ↑ / ↓ để sắp xếp thứ tự hiển thị danh mục trên menu &amp; trang chủ.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCatModal({});
                setCatName('');
                setCatDesc('');
                setCatImage('');
                setShowCatUrlInput(false);
              }}
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
            >
              <Plus size={14} />
              <span>Thêm danh mục truyện</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-700 font-bold">
                  <th className="py-3 px-4 w-28 text-center">Thứ Tự</th>
                  <th className="py-3 px-4 w-16">ID</th>
                  <th className="py-3 px-4 w-20">Ảnh</th>
                  <th className="py-3 px-4 min-w-[180px]">Tên Danh Mục Truyện</th>
                  <th className="py-3 px-4 min-w-[240px]">Mô Tả Chi Tiết</th>
                  <th className="py-3 px-4 w-32 text-center">Trạng Thái</th>
                  <th className="py-3 px-4 text-right w-[240px]">Thao Tác Quản Trị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((c, index) => (
                  <tr
                    key={c.DanhMucId}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDrop={(e) => handleDrop(e, index)}
                    className={`hover:bg-slate-50/70 transition ${
                      draggedCatIndex === index ? 'opacity-40 bg-orange-50/50' : ''
                    }`}
                  >
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <div
                          className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 p-1"
                          title="Kéo thả hàng để đổi thứ tự"
                        >
                          <GripVertical size={14} />
                        </div>
                        <span className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 font-bold text-[11px] flex items-center justify-center">
                          {index + 1}
                        </span>
                        <div className="flex flex-col gap-0.5">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMoveCategory(index, -1)}
                            className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-20 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
                            title="Di chuyển lên trên"
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            disabled={index === categories.length - 1}
                            onClick={() => handleMoveCategory(index, 1)}
                            className="p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-20 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
                            title="Di chuyển xuống dưới"
                          >
                            <ArrowDown size={11} />
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-500">
                      #{c.DanhMucId}
                    </td>
                    <td className="py-3 px-4">
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-50 border border-slate-200 shadow-2xs flex items-center justify-center shrink-0">
                        {c.AnhDanhMuc ? (
                          <img
                            src={getCategoryImageUrl(c.AnhDanhMuc, c.TenDanhMuc)}
                            alt={c.TenDanhMuc}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = DEFAULT_CATEGORY_IMG;
                            }}
                          />
                        ) : (
                          <div className="text-slate-400 font-medium text-[10px] flex flex-col items-center">
                            <ImageIcon size={16} />
                            <span>Chưa có</span>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {c.TenDanhMuc}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-[320px]">
                      <span className="line-clamp-2">
                        {c.MoTa ? c.MoTa.replace(/Truy\?n/g, 'Truyện') : '—'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {c.TrangThai === 1 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          Đang hiển thị
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-semibold text-[11px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                          Đang ẩn
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCatModal(c);
                            setCatName(c.TenDanhMuc);
                            setCatDesc(c.MoTa ? c.MoTa.replace(/Truy\?n/g, 'Truyện') : '');
                            setCatImage(c.AnhDanhMuc || '');
                            setShowCatUrlInput(false);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium inline-flex items-center justify-center gap-1 text-xs cursor-pointer transition shadow-2xs"
                          title="Chỉnh sửa thông tin danh mục"
                        >
                          <Edit3 size={12} />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCategoryVisibility(c)}
                          className={`px-2.5 py-1.5 rounded-lg font-medium inline-flex items-center justify-center gap-1 text-xs cursor-pointer transition shadow-2xs border ${
                            c.TrangThai === 1
                              ? 'border-slate-300 text-slate-700 hover:bg-slate-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                          title={c.TrangThai === 1 ? 'Ẩn danh mục khỏi menu sàn' : 'Hiển thị lại danh mục lên sàn'}
                        >
                          {c.TrangThai === 1 ? (
                            <>
                              <EyeOff size={12} />
                              <span>Ẩn</span>
                            </>
                          ) : (
                            <>
                              <Eye size={12} />
                              <span>Hiện</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(c.DanhMucId)}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 font-medium inline-flex items-center justify-center gap-1 text-xs cursor-pointer transition shadow-2xs"
                          title="Xóa danh mục khỏi hệ thống"
                        >
                          <Trash2 size={12} />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'vouchers' ? (
        <div className="bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-sm font-bold text-[#133146]">
                Mã Giảm Giá Toàn Sàn
              </h2>
              <p className="text-xs text-slate-500">
                Đầy đủ các chức năng: Tạo Voucher hệ thống, Cập nhật Voucher hệ thống và Xóa Voucher hệ thống
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setVoucherForm({
                  MaGiamGiaId: null,
                  MaCode: '',
                  LoaiGiamGia: 'PhanTram',
                  GiaTriGiam: 10,
                  GiamToiDa: 30000,
                  DonHangToiThieu: 100000,
                  SoLuotSuDung: 50,
                  NgayKetThuc: '2026-12-31',
                  MoTa: 'Mã ưu đãi toàn sàn Bookora',
                });
                setVoucherModal(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#ef7a34] hover:bg-[#d96521] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus size={14} />
              <span>Phát hành Voucher</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#fff7f0] border-b border-orange-200/80 text-[#133146] font-bold">
                  <th className="py-3 px-4">Mã Code</th>
                  <th className="py-3 px-4">Phạm Vi / Nguồn</th>
                  <th className="py-3 px-4">Mức Giảm</th>
                  <th className="py-3 px-4">Đơn Tối Thiểu</th>
                  <th className="py-3 px-4">Hạn Sử Dụng</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-orange-100">
                {vouchers.map((v) => {
                  const isShop = Boolean(
                    (v.CuaHangId && Number(v.CuaHangId) > 0) ||
                    v.IsShopVoucher === true ||
                    v.IsShopVoucher === 1
                  );
                  const isApproved = v.TrangThai === true || v.TrangThai === 1 || v.TrangThai === 'true';
                  const shopDisplay = (v.TenCuaHang && v.TenCuaHang !== 'Bookora Toàn Sàn') ? v.TenCuaHang : (isShop ? (v.CuaHangId ? `Gian Hàng #${v.CuaHangId}` : 'Gian Hàng Đối Tác') : 'Toàn Sàn (Admin)');

                  return (
                    <tr key={v.MaGiamGiaId} className="hover:bg-orange-50/40">
                      <td className="py-3 px-4 font-mono font-black text-[#d96521]">
                        {v.MaCode}
                      </td>
                      <td className="py-3 px-4">
                        {isShop ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            🏪 Shop: {shopDisplay}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                            🎟️ Toàn Sàn (Admin)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold text-[#133146]">
                        {v.LoaiGiamGia === 'SoTien'
                          ? `${Number(v.GiaTriGiam || 0).toLocaleString()} đ`
                          : `${v.GiaTriGiam ?? v.PhanTramGiam ?? 10}%`}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {Number(v.DonHangToiThieu ?? v.DonToiThieu ?? 0).toLocaleString()} đ
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {v.NgayKetThuc ? new Date(v.NgayKetThuc).toLocaleDateString('vi-VN') : (v.HanSuDung || 'Vô thời hạn')}
                      </td>
                      <td className="py-3 px-4">
                        {isApproved ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ Hoạt động
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                            ⏳ Chờ duyệt
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 ml-auto">
                          {!isApproved && (
                            <button
                              type="button"
                              onClick={() => handleApproveVoucher(v.MaGiamGiaId)}
                              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer shadow-xs text-xs"
                              title="Phê duyệt mã giảm giá của Shop để có hiệu lực trên sàn"
                            >
                              <CheckCircle2 size={12} />
                              <span>Duyệt</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditVoucherModal(v)}
                            className="h-8 px-2.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#d96521] border border-orange-200 font-bold inline-flex items-center justify-center gap-1 cursor-pointer text-xs"
                          >
                            <Edit3 size={12} />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVoucher(v.MaGiamGiaId)}
                            className="h-8 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold inline-flex items-center justify-center gap-1 cursor-pointer text-xs"
                          >
                            <Trash2 size={12} />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'banners' ? (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-sm font-bold text-[#133146]">
                  Banner Quảng Bá Sự Kiện Trang Chủ
                </h2>
                <p className="text-xs text-slate-500">
                  Thêm mới, chỉnh sửa, bật/tắt hiển thị và xóa băng rôn sự kiện trên trang chủ
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBannerForm({
                    BannerId: null,
                    TieuDe: '',
                    HinhAnh: '',
                    DuongDanLienKet: '/flash-sale',
                    ThuTuHienThi: banners.length + 1,
                    TrangThai: 1,
                  });
                  setBannerModal(true);
                }}
                className="px-4 py-2 rounded-xl bg-[#ef7a34] hover:bg-[#d96521] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus size={14} />
                <span>Thêm Banner</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {banners.map((b) => (
                <div
                  key={b.BannerId}
                  className="rounded-2xl border border-orange-200 overflow-hidden bg-[#fff7f0] flex flex-col justify-between"
                >
                  <div className="relative">
                    <img
                      src={b.HinhAnh}
                      alt={b.TieuDe}
                      className="w-full h-40 object-cover"
                    />
                    <span
                      className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-bold shadow-xs ${
                        b.TrangThai === 1
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-700 text-white'
                      }`}
                    >
                      {b.TrangThai === 1 ? 'Đang hiển thị' : 'Đang ẩn'}
                    </span>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-2 bg-white">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#133146] truncate">
                        {b.TieuDe}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Đường dẫn: {b.DuongDanLienKet || b.LienKet || '/'} • Thứ tự #
                        {b.ThuTuHienThi || b.ThuTu || 1}
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setBannerForm({
                            BannerId: b.BannerId,
                            TieuDe: b.TieuDe,
                            HinhAnh: b.HinhAnh,
                            DuongDanLienKet: b.DuongDanLienKet || b.LienKet || '/',
                            ThuTuHienThi: b.ThuTuHienThi || 1,
                            TrangThai: b.TrangThai ?? 1,
                          });
                          setBannerModal(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#d96521] border border-orange-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Edit3 size={12} />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleBannerStatus(b)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        {b.TrangThai === 1 ? <EyeOff size={12} /> : <Eye size={12} />}
                        <span>{b.TrangThai === 1 ? 'Ẩn' : 'Hiện'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBanner(b.BannerId)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 size={12} />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quản lý nội dung hiển thị trên trang chủ Bookora */}
          <div className="bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#133146]">
                Quản Lý Nội Dung Hiển Thị Trang Chủ
              </h2>
              <p className="text-xs text-slate-500">
                Chỉnh sửa khẩu hiệu chào mừng, thông báo khuyến mãi đầu trang và nội dung giới thiệu trang chủ
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {systemConfigs
                .filter((c) => {
                  const k = c.TenCauHinh || c.MaCauHinh || '';
                  return (
                    k.includes('trang chủ') ||
                    k.includes('Tên sàn') ||
                    k === 'TEN_SAN'
                  );
                })
                .map((cfg) => {
                  const keyCode = cfg.TenCauHinh || cfg.MaCauHinh;
                  return (
                    <div
                      key={cfg.CauHinhId || keyCode}
                      className="p-4 rounded-xl border border-orange-200/80 bg-[#fff7f0]/60 space-y-2"
                    >
                      <div className="text-xs font-bold text-[#d96521]">
                        {CONFIG_VIETNAMESE_LABELS[keyCode] || keyCode}
                      </div>
                      <div className="text-xs text-slate-600">{cfg.MoTa}</div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={configDrafts[keyCode] ?? cfg.GiaTri ?? ''}
                          onChange={(e) =>
                            setConfigDrafts({
                              ...configDrafts,
                              [keyCode]: e.target.value,
                            })
                          }
                          className="flex-1 px-3 py-2 border border-orange-200 rounded-lg bg-white text-xs font-bold text-[#133146] outline-none focus:border-[#ef7a34]"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateSystemConfig(cfg)}
                          className="px-3.5 py-2 rounded-lg bg-[#ef7a34] hover:bg-[#d96521] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Save size={13} />
                          <span>Lưu</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      ) : activeTab === 'shipping' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-wrap justify-between items-center gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Biểu Phí Vận Chuyển Theo Khu Vực
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                  {shippingFees.length} khu vực
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Thiết lập phí giao hàng cơ bản, ngưỡng miễn phí Freeship và thời gian dự kiến cho từng khu vực/tỉnh thành.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShippingModal(true)}
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
            >
              <Plus size={14} />
              <span>Thêm khu vực vận chuyển</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-700 font-bold">
                  <th className="py-3 px-4">Khu Vực</th>
                  <th className="py-3 px-4">Tỉnh / Thành Phố Áp Dụng</th>
                  <th className="py-3 px-4">Cước Phí Vận Chuyển (VNĐ)</th>
                  <th className="py-3 px-4">Đơn Hàng Tối Thiểu Freeship</th>
                  <th className="py-3 px-4">Thời Gian Dự Kiến</th>
                  <th className="py-3 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shippingFees.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Chưa có biểu phí vận chuyển theo khu vực. Bấm "Thêm khu vực vận chuyển" để khởi tạo.
                    </td>
                  </tr>
                ) : (
                  shippingFees.map((fee) => {
                    const draft = shippingDrafts[fee.PhiVanChuyenId] || {};
                    return (
                      <tr key={fee.PhiVanChuyenId} className="hover:bg-slate-50/60 transition">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {fee.KhuVuc}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {fee.TinhThanh || 'Toàn quốc'}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          <input
                            type="number"
                            value={draft.PhiVanChuyen ?? fee.PhiVanChuyen ?? fee.PhiCoBan ?? 25000}
                            onChange={(e) =>
                              setShippingDrafts({
                                ...shippingDrafts,
                                [fee.PhiVanChuyenId]: {
                                  ...draft,
                                  PhiVanChuyen: e.target.value,
                                },
                              })
                            }
                            className="w-28 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-orange-500"
                          />
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {Number(fee.DonHangToiThieuFreeship || 0).toLocaleString()} đ
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {fee.ThoiGianGiaoDuKien || '2 - 4 ngày'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveShippingRow(fee)}
                              className="px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-medium inline-flex items-center gap-1 text-xs cursor-pointer shadow-xs transition"
                            >
                              <Save size={12} />
                              <span>Lưu</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteShippingFee(fee)}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 font-medium inline-flex items-center gap-1 text-xs cursor-pointer transition shadow-2xs"
                            >
                              <Trash2 size={12} />
                              <span>Xóa</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Mục Cài đặt thông tin: Có 3 tab con rõ ràng gồm Cài đặt thông tin chung, Thiết lập cài đặt thanh toán và Quản lý thông báo */
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-orange-200/80 shadow-2xs">
            <button
              type="button"
              onClick={() => setSystemSubTab('general')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                systemSubTab === 'general'
                  ? 'bg-[#ef7a34] text-white shadow-xs'
                  : 'text-[#133146] hover:bg-orange-50'
              }`}
            >
              <Sliders size={14} />
              <span>Thông tin vận hành &amp; Nội dung trang chủ</span>
            </button>

            <button
              type="button"
              onClick={() => setSystemSubTab('payment')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                systemSubTab === 'payment'
                  ? 'bg-[#ef7a34] text-white shadow-xs'
                  : 'text-[#133146] hover:bg-orange-50'
              }`}
            >
              <CreditCard size={14} />
              <span>Thiết lập cài đặt thanh toán (Ngân hàng, MoMo, COD)</span>
            </button>

            <button
              type="button"
              onClick={() => setSystemSubTab('notifications')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                systemSubTab === 'notifications'
                  ? 'bg-[#ef7a34] text-white shadow-xs'
                  : 'text-[#133146] hover:bg-orange-50'
              }`}
            >
              <BellRing size={14} />
              <span>Quản lý &amp; Gửi thông báo hệ thống</span>
            </button>
          </div>

          {systemSubTab === 'general' && (
            <div className="bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#133146]">
                  Cài Đặt Thông Tin Hệ Thống &amp; Nội Dung Trang Chủ Bookora
                </h2>
                <p className="text-xs text-slate-500">
                  Chỉnh sửa trực tiếp các thông số chiết khấu hoa hồng sàn, giới hạn miễn phí vận chuyển, khẩu hiệu trang chủ và nhấn Lưu
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(systemConfigs.length > 0 ? systemConfigs : [
                  { TenCauHinh: 'HOA_HONG_SAN', GiaTri: '5', MoTa: 'Tỷ lệ chiết khấu hoa hồng sàn (%) thu trên mỗi đơn hàng thành công' },
                  { TenCauHinh: 'FREESHIP_MIN_TOTAL', GiaTri: '250000', MoTa: 'Giá trị đơn tối thiểu để hưởng ưu đãi hỗ trợ phí vận chuyển (VNĐ)' },
                  { TenCauHinh: 'KHAU_HIEU_TRANG_CHU', GiaTri: 'Nền tảng mua bán & giao lưu truyện tranh bản quyền số 1 Việt Nam', MoTa: 'Khẩu hiệu hiển thị nổi bật trên banner và thanh tiêu đề' },
                  { TenCauHinh: 'TEN_SAN', GiaTri: 'Sàn Truyện Tranh Bookora', MoTa: 'Tên sàn thương mại điện tử chính thức' },
                  { TenCauHinh: 'HOTLINE', GiaTri: '1900 8888', MoTa: 'Đường dây nóng hỗ trợ khách hàng và người bán' },
                  { TenCauHinh: 'EMAIL_LIEN_HE', GiaTri: 'support@bookora.vn', MoTa: 'Email tiếp nhận phản hồi, hợp tác và khiếu nại' },
                  { TenCauHinh: 'TU_DONG_DUYET_TRUYEN', GiaTri: '1', MoTa: 'Chế độ tự động duyệt truyện đăng tải (1: Bật, 0: Thủ công)' },
                ]).map((cfg) => {
                  const keyCode = cfg.TenCauHinh || cfg.MaCauHinh;
                  const friendlyTitle = CONFIG_VIETNAMESE_LABELS[keyCode] || keyCode;
                  return (
                    <div
                      key={cfg.CauHinhId || keyCode}
                      className="p-4 rounded-xl border border-orange-200/80 bg-[#fff7f0]/60 space-y-2"
                    >
                      <div className="text-xs font-bold text-[#d96521]">
                        {friendlyTitle}
                      </div>
                      <div className="text-xs text-slate-600">{cfg.MoTa}</div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={configDrafts[keyCode] ?? cfg.GiaTri ?? ''}
                          onChange={(e) =>
                            setConfigDrafts({
                              ...configDrafts,
                              [keyCode]: e.target.value,
                            })
                          }
                          className="flex-1 px-3 py-2 border border-orange-200 rounded-lg bg-white text-xs font-bold text-[#133146] outline-none focus:border-[#ef7a34]"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateSystemConfig(cfg)}
                          className="px-3.5 py-2 rounded-lg bg-[#ef7a34] hover:bg-[#d96521] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Save size={13} />
                          <span>Lưu</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {systemSubTab === 'payment' && (
            <div className="bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#133146]">
                    Thiết Lập Cài Đặt Thanh Toán Toàn Sàn (Ngân Hàng, Ví MoMo, COD, VNPay)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Quản lý tên chủ tài khoản, số tài khoản (STK), ngân hàng thụ hưởng, ví điện tử MoMo và hình thức thu hộ COD hiển thị khi khách hàng thanh toán đơn hàng
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setPaymentModal(true)}
                  className="px-4 py-2 rounded-xl bg-[#ef7a34] hover:bg-[#d96521] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Plus size={14} />
                  <span>Thêm phương thức thanh toán</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#fff7f0] border-b border-orange-200/80 text-[#133146] font-bold">
                      <th className="py-3 px-4">Hình Thức</th>
                      <th className="py-3 px-4">Tên Phương Thức &amp; Ngân Hàng / Ví</th>
                      <th className="py-3 px-4">Tên Chủ Tài Khoản Nhận</th>
                      <th className="py-3 px-4">Số Tài Khoản (STK / SĐT)</th>
                      <th className="py-3 px-4">Hướng Dẫn / Cú Pháp</th>
                      <th className="py-3 px-4">Trạng Thái</th>
                      <th className="py-3 px-4 text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-orange-100">
                    {paymentConfigs.map((pay) => {
                      const draft = paymentDrafts[pay.CauHinhThanhToanId] || pay;
                      const badge =
                        PAYMENT_TYPE_BADGES[draft.LoaiPhuongThuc] ||
                        PAYMENT_TYPE_BADGES.ChuyenKhoan;
                      const BadgeIcon = badge.icon;

                      return (
                        <tr key={pay.CauHinhThanhToanId} className="hover:bg-orange-50/40">
                          <td className="py-3.5 px-4 align-top">
                            <select
                              value={draft.LoaiPhuongThuc}
                              onChange={(e) =>
                                setPaymentDrafts({
                                  ...paymentDrafts,
                                  [pay.CauHinhThanhToanId]: {
                                    ...draft,
                                    LoaiPhuongThuc: e.target.value,
                                  },
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold outline-none cursor-pointer ${badge.cls}`}
                            >
                              <option value="ChuyenKhoan">Chuyển khoản NH</option>
                              <option value="MoMo">Ví điện tử MoMo</option>
                              <option value="COD">Tiền mặt (COD)</option>
                              <option value="VNPay">Cổng VNPay / ATM</option>
                            </select>
                            <div className="mt-1.5 flex items-center gap-1 text-[10px] text-slate-400 font-semibold">
                              <BadgeIcon size={11} className="text-[#ef7a34]" />
                              <span>Mã: {draft.LoaiPhuongThuc}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top space-y-1.5 min-w-[230px]">
                            <input
                              type="text"
                              value={draft.TenPhuongThuc || ''}
                              onChange={(e) =>
                                setPaymentDrafts({
                                  ...paymentDrafts,
                                  [pay.CauHinhThanhToanId]: {
                                    ...draft,
                                    TenPhuongThuc: e.target.value,
                                  },
                                })
                              }
                              placeholder="Tên phương thức..."
                              className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg font-bold text-[#133146] bg-white outline-none focus:border-[#ef7a34]"
                            />
                            <input
                              type="text"
                              value={draft.NganHangHoacVi || ''}
                              onChange={(e) =>
                                setPaymentDrafts({
                                  ...paymentDrafts,
                                  [pay.CauHinhThanhToanId]: {
                                    ...draft,
                                    NganHangHoacVi: e.target.value,
                                  },
                                })
                              }
                              placeholder="Ngân hàng / Chi nhánh / Ví..."
                              className="w-full px-2.5 py-1 border border-orange-100 rounded-lg text-[11px] text-slate-600 bg-white outline-none focus:border-[#ef7a34]"
                            />
                          </td>

                          <td className="py-3.5 px-4 align-top min-w-[200px]">
                            <input
                              type="text"
                              value={draft.TenChuTaiKhoan || ''}
                              onChange={(e) =>
                                setPaymentDrafts({
                                  ...paymentDrafts,
                                  [pay.CauHinhThanhToanId]: {
                                    ...draft,
                                    TenChuTaiKhoan: e.target.value,
                                  },
                                })
                              }
                              placeholder="Tên chủ tài khoản..."
                              className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg font-bold text-[#133146] bg-white outline-none focus:border-[#ef7a34]"
                            />
                          </td>

                          <td className="py-3.5 px-4 align-top min-w-[160px]">
                            <input
                              type="text"
                              value={draft.SoTaiKhoan || ''}
                              onChange={(e) =>
                                setPaymentDrafts({
                                  ...paymentDrafts,
                                  [pay.CauHinhThanhToanId]: {
                                    ...draft,
                                    SoTaiKhoan: e.target.value,
                                  },
                                })
                              }
                              placeholder="Số tài khoản / SĐT MoMo..."
                              className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg font-mono font-bold text-[#d96521] bg-white outline-none focus:border-[#ef7a34]"
                            />
                          </td>

                          <td className="py-3.5 px-4 align-top min-w-[210px]">
                            <input
                              type="text"
                              value={draft.HuongDan || ''}
                              onChange={(e) =>
                                setPaymentDrafts({
                                  ...paymentDrafts,
                                  [pay.CauHinhThanhToanId]: {
                                    ...draft,
                                    HuongDan: e.target.value,
                                  },
                                })
                              }
                              placeholder="Nội dung chuyển khoản / Ghi chú..."
                              className="w-full px-2.5 py-1.5 border border-orange-200 rounded-lg text-slate-700 bg-white outline-none focus:border-[#ef7a34]"
                            />
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <button
                              type="button"
                              onClick={() => handleTogglePaymentStatus(pay)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                                pay.TrangThai === 1
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                              }`}
                            >
                              {pay.TrangThai === 1 ? 'Đang kích hoạt' : 'Tạm ngưng'}
                            </button>
                          </td>

                          <td className="py-3.5 px-4 align-top text-right">
                            <div className="inline-grid grid-cols-2 gap-1.5 w-[150px] ml-auto">
                              <button
                                type="button"
                                onClick={() => handleSavePaymentRow(pay.CauHinhThanhToanId)}
                                className="h-8 w-full rounded-lg bg-[#ef7a34] hover:bg-[#d96521] text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
                              >
                                <Save size={12} />
                                <span>Lưu</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePaymentConfig(pay)}
                                className="h-8 w-full rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Trash2 size={12} />
                                <span>Xóa</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {systemSubTab === 'notifications' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Khung phát thông báo hệ thống mới */}
              <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#133146]">
                    Gửi Thông Báo Hệ Thống Mới
                  </h2>
                  <p className="text-xs text-slate-500">
                    Phát thông báo bảo trì, chính sách mới hoặc sự kiện khuyến mãi tới Khách hàng và Seller
                  </p>
                </div>

                <form noValidate onSubmit={handleSendSystemNotification} className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-[#133146] mb-1">
                      Đối tượng nhận thông báo
                    </label>
                    <select
                      value={notifForm.TargetRole}
                      onChange={(e) =>
                        setNotifForm({ ...notifForm, TargetRole: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-orange-200 rounded-lg bg-white font-semibold text-[#133146] outline-none focus:border-[#ef7a34]"
                    >
                      <option value="All">Toàn bộ người dùng trên sàn</option>
                      <option value="KhachHang">Chỉ Khách mua sách (Customer)</option>
                      <option value="NguoiBan">Chỉ Chủ cửa hàng (Seller / Shop)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#133146] mb-1">
                      Tiêu đề thông báo *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Thông báo cập nhật chính sách vận chuyển..."
                      value={notifForm.TieuDe}
                      onChange={(e) =>
                        setNotifForm({ ...notifForm, TieuDe: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#133146] mb-1">
                      Nội dung chi tiết *
                    </label>
                    <textarea
                      rows={4}
                      required
                      placeholder="Nhập nội dung thông báo gửi tới người dùng..."
                      value={notifForm.NoiDung}
                      onChange={(e) =>
                        setNotifForm({ ...notifForm, NoiDung: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-xl bg-[#ef7a34] hover:bg-[#d96521] text-white font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Send size={14} />
                    <span>Phát thông báo hệ thống</span>
                  </button>
                </form>
              </div>

              {/* Danh sách quản lý lịch sử thông báo hệ thống */}
              <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-orange-200/80 shadow-2xs space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#133146]">
                    Danh Sách Quản Lý Thông Báo Hệ Thống
                  </h2>
                  <p className="text-xs text-slate-500">
                    Theo dõi và xóa các thông báo hệ thống hoặc thông báo kiểm duyệt đã phát
                  </p>
                </div>

                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {notifications.map((n) => (
                    <div
                      key={n.ThongBaoId}
                      className="p-3.5 rounded-xl border border-orange-200/80 bg-[#fff7f0]/50 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#d96521] font-bold text-[10px]">
                            {n.LoaiThongBao || 'HeThong'}
                          </span>
                          <span className="text-xs font-bold text-[#133146]">
                            {n.TieuDe}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{n.NoiDung}</p>
                        <div className="text-[10px] text-slate-400">
                          Thời gian: {n.NgayTao} • Người nhận:{' '}
                          {n.NguoiDungId === 0
                            ? 'Toàn hệ thống'
                            : `Tài khoản #${n.NguoiDungId}`}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteNotification(n.ThongBaoId)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Trash2 size={12} />
                        <span>Xóa</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Hộp thoại thêm hoặc sửa danh mục thể loại truyện */}
      {catModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {catModal.DanhMucId
                    ? 'Cập Nhật Danh Mục Thể Loại'
                    : 'Thêm Danh Mục Thể Loại Mới'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quản lý tên, ảnh đại diện và mô tả để hiển thị trên menu và bộ lọc sàn Bookora
                </p>
              </div>
              <button
                onClick={() => setCatModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer transition"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleSaveCategory} className="space-y-4 text-xs">
              {/* Tên danh mục */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Tên danh mục thể loại <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Manga Shonen, Light Novel, Trinh Thám..."
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white text-slate-900 font-medium transition"
                />
              </div>

              {/* TẢI ẢNH ĐẠI DIỆN DANH MỤC TRỰC TIẾP */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-slate-800">
                    Ảnh đại diện danh mục
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Khuyến nghị tỉ lệ 1:1 (ảnh vuông)
                  </span>
                </div>

                {/* Input file ẩn */}
                <input
                  ref={catFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCatFileSelect}
                  className="hidden"
                />

                {catImage ? (
                  /* Đã có ảnh -> Xem trước trực tiếp */
                  <div className="space-y-3">
                    <div className="relative group w-32 h-32 mx-auto rounded-xl overflow-hidden border border-slate-200 shadow-sm bg-slate-50 flex items-center justify-center">
                      <img
                        src={catImage}
                        alt="Xem trước ảnh danh mục"
                        className="w-full h-full object-cover transition group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => !uploadingCatImage && catFileInputRef.current?.click()}
                          className="p-2 rounded-lg bg-white/90 text-slate-800 hover:bg-white hover:text-orange-500 shadow-sm transition cursor-pointer"
                          title="Thay đổi ảnh khác"
                        >
                          <Camera size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCatImage('')}
                          className="p-2 rounded-lg bg-rose-500/90 text-white hover:bg-rose-600 shadow-sm transition cursor-pointer"
                          title="Xóa ảnh này"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => !uploadingCatImage && catFileInputRef.current?.click()}
                        disabled={uploadingCatImage}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium inline-flex items-center gap-1.5 cursor-pointer text-xs transition"
                      >
                        {uploadingCatImage ? (
                          <Loader2 size={13} className="animate-spin text-orange-500" />
                        ) : (
                          <Upload size={13} />
                        )}
                        <span>{uploadingCatImage ? 'Đang tải ảnh...' : 'Thay đổi ảnh khác'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatImage('')}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 font-medium inline-flex items-center gap-1 cursor-pointer text-xs transition"
                      >
                        <Trash2 size={13} />
                        <span>Xóa ảnh</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Chưa có ảnh -> Khung bấm chọn file trực tiếp */
                  <div
                    onClick={() => !uploadingCatImage && catFileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-200 hover:border-orange-400 bg-slate-50/60 hover:bg-orange-50/30 rounded-xl p-6 text-center cursor-pointer transition group"
                  >
                    {uploadingCatImage ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-3">
                        <Loader2 size={24} className="animate-spin text-orange-500" />
                        <span className="text-xs font-semibold text-slate-800">Đang tải ảnh lên máy chủ...</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 py-2">
                        <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-500 flex items-center justify-center group-hover:scale-105 transition">
                          <Upload size={20} />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">Bấm để chọn ảnh danh mục từ máy tính</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Hỗ trợ JPG, PNG, WEBP tối đa 10MB
                          </p>
                        </div>
                        <button
                          type="button"
                          className="mt-1 px-3 py-1.5 bg-orange-500 text-white rounded-lg text-xs font-bold shadow-xs hover:bg-orange-600 pointer-events-none"
                        >
                          Chọn ảnh từ thiết bị
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Tùy chọn mở rộng: Dán URL ảnh nếu người dùng muốn */}
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => setShowCatUrlInput(!showCatUrlInput)}
                    className="text-[11px] text-orange-600 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span>{showCatUrlInput ? '▲ Ẩn ô nhập link ảnh' : '▼ Hoặc dán link URL ảnh nếu có sẵn'}</span>
                  </button>
                  {showCatUrlInput && (
                    <input
                      type="text"
                      placeholder="https://... hoặc /uploads/products/..."
                      value={catImage}
                      onChange={(e) => setCatImage(e.target.value)}
                      className="w-full mt-1.5 px-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-xs"
                    />
                  )}
                </div>
              </div>

              {/* Mô tả chi tiết */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Mô tả chi tiết
                </label>
                <textarea
                  rows={3}
                  placeholder="Mô tả thể loại, đối tượng độc giả..."
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 bg-white text-slate-900 font-medium transition"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCatModal(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer transition"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={uploadingCatImage}
                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-bold shadow-xs cursor-pointer transition disabled:opacity-50"
                >
                  {catModal.DanhMucId ? 'Cập Nhật Danh Mục' : 'Lưu Danh Mục Mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại phát hành hoặc cập nhật mã giảm giá khuyến mãi */}
      {voucherModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-orange-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-bold text-[#133146]">
                {voucherForm.MaGiamGiaId
                  ? `Cập Nhật Mã Giảm Giá ${voucherForm.MaCode}`
                  : 'Phát Hành Mã Giảm Giá Mới'}
              </h3>
              <button
                onClick={() => setVoucherModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleSaveVoucher} className="space-y-3 text-xs">
              {voucherForm.CuaHangId && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                  🏪 Voucher do Shop phát hành (Gian hàng #{voucherForm.CuaHangId}). Voucher sẽ chỉ áp dụng cho sản phẩm thuộc Shop này khi thanh toán.
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Mã Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: BOOKORA50K"
                    value={voucherForm.MaCode}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        MaCode: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Loại giảm giá
                  </label>
                  <select
                    value={voucherForm.LoaiGiamGia}
                    onChange={(e) =>
                      setVoucherForm({ ...voucherForm, LoaiGiamGia: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg bg-white outline-none focus:border-[#ef7a34]"
                  >
                    <option value="PhanTram">Theo phần trăm (%)</option>
                    <option value="SoTien">Số tiền cố định (VNĐ)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Giá trị giảm ({voucherForm.LoaiGiamGia === 'SoTien' ? 'VNĐ' : '%'})
                  </label>
                  <input
                    type="number"
                    value={voucherForm.GiaTriGiam}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        GiaTriGiam: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Số lượt sử dụng
                  </label>
                  <input
                    type="number"
                    value={voucherForm.SoLuotSuDung}
                    onChange={(e) =>
                      setVoucherForm({ ...voucherForm, SoLuotSuDung: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Giảm tối đa (VNĐ)
                  </label>
                  <input
                    type="number"
                    value={voucherForm.GiamToiDa}
                    onChange={(e) =>
                      setVoucherForm({ ...voucherForm, GiamToiDa: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Đơn tối thiểu (VNĐ)
                  </label>
                  <input
                    type="number"
                    value={voucherForm.DonHangToiThieu}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        DonHangToiThieu: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Hạn sử dụng
                </label>
                <input
                  type="date"
                  value={voucherForm.NgayKetThuc}
                  onChange={(e) =>
                    setVoucherForm({ ...voucherForm, NgayKetThuc: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVoucherModal(false)}
                  className="px-4 py-2 border border-orange-200 rounded-lg font-semibold text-slate-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-lg font-bold cursor-pointer"
                >
                  {voucherForm.MaGiamGiaId ? 'Lưu cập nhật' : 'Phát hành'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại thêm mới hoặc chỉnh sửa banner sự kiện trang chủ */}
      {bannerModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-orange-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-orange-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-[#ef7a34] flex items-center justify-center">
                  <ImageIcon size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#133146]">
                    {bannerForm.BannerId
                      ? 'Cập Nhật Banner Sự Kiện Trang Chủ'
                      : 'Thêm Banner Sự Kiện Trang Chủ'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Tải ảnh trực tiếp từ máy tính và xem trước trực quan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBannerModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveBanner} className="space-y-4 text-xs">
              {/* Tiêu đề chiến dịch */}
              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Tiêu đề chiến dịch *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Hội Sách Mùa Hè 2026 - Giảm đến 50%"
                  value={bannerForm.TieuDe}
                  onChange={(e) =>
                    setBannerForm({ ...bannerForm, TieuDe: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-orange-200 rounded-xl outline-none focus:border-[#ef7a34] focus:ring-1 focus:ring-[#ef7a34]"
                />
              </div>

              {/* Phần Tải và Xem trước hình ảnh trực tiếp (KHÔNG bắt buộc nhập link) */}
              <div>
                <label className="block font-semibold text-[#133146] mb-1.5">
                  Hình ảnh banner * <span className="text-slate-400 font-normal">(Xem trước trực tiếp)</span>
                </label>

                {/* Input file ẩn */}
                <input
                  type="file"
                  ref={bannerFileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={handleBannerFileSelect}
                />

                {bannerForm.HinhAnh ? (
                  /* Đã có ảnh -> Xem trực tiếp ảnh với các nút thao tác */
                  <div className="relative rounded-2xl overflow-hidden border-2 border-orange-200 bg-slate-900 group shadow-sm">
                    <img
                      src={bannerForm.HinhAnh}
                      alt={bannerForm.TieuDe || 'Banner'}
                      className="w-full h-44 sm:h-48 object-cover"
                      onError={(e) => {
                        e.currentTarget.src = 'https://placehold.co/800x400?text=Loi+hien+thi+anh';
                      }}
                    />

                    {/* Badge hiển thị */}
                    <div className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-black/60 backdrop-blur-xs text-white text-[10px] font-bold rounded-lg flex items-center gap-1.5 border border-white/20">
                      <Eye size={12} className="text-emerald-400" />
                      <span>Xem trước trực tiếp</span>
                    </div>

                    {/* Lớp phủ khi rê chuột để đổi ảnh hoặc xóa */}
                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={uploadingBanner}
                        onClick={() => bannerFileInputRef.current?.click()}
                        className="px-3.5 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer transition"
                      >
                        <Upload size={14} />
                        <span>Đổi ảnh khác</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBannerForm({ ...bannerForm, HinhAnh: '' })}
                        className="px-3.5 py-2 bg-white/95 hover:bg-white text-rose-600 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer transition"
                      >
                        <Trash2 size={14} />
                        <span>Gỡ ảnh</span>
                      </button>
                    </div>

                    {uploadingBanner && (
                      <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center text-white text-xs font-bold gap-2">
                        <Loader2 size={24} className="animate-spin text-orange-400" />
                        <span>Đang tải ảnh banner mới...</span>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Chưa có ảnh -> Khung bấm chọn ảnh trực tiếp từ máy */
                  <div
                    onClick={() => !uploadingBanner && bannerFileInputRef.current?.click()}
                    className="border-2 border-dashed border-orange-300 hover:border-[#ef7a34] bg-orange-50/40 hover:bg-orange-50/80 rounded-2xl p-6 text-center cursor-pointer transition group"
                  >
                    {uploadingBanner ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-4">
                        <Loader2 size={28} className="animate-spin text-[#ef7a34]" />
                        <span className="text-xs font-bold text-[#133146]">Đang tải ảnh lên máy chủ...</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-2 py-2">
                        <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#ef7a34] flex items-center justify-center group-hover:scale-105 transition shadow-xs">
                          <Upload size={22} />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#133146]">Bấm để chọn file ảnh từ máy tính</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Hỗ trợ JPG, PNG, WEBP, GIF tối đa 10MB (Khuyến nghị banner ngang)
                          </p>
                        </div>
                        <button
                          type="button"
                          className="mt-1 px-4 py-1.5 bg-[#ef7a34] text-white rounded-xl text-xs font-bold shadow-xs hover:bg-[#d96521] pointer-events-none"
                        >
                          Chọn ảnh banner
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Tùy chọn mở rộng: Dán URL ảnh nếu người dùng muốn (không bắt buộc) */}
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => setShowUrlInput(!showUrlInput)}
                    className="text-[11px] text-[#ef7a34] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span>{showUrlInput ? '▲ Ẩn ô nhập link ảnh' : '▼ Hoặc dán link URL ảnh nếu có'}</span>
                  </button>
                  {showUrlInput && (
                    <input
                      type="text"
                      placeholder="https://images.unsplash.com/... hoặc /uploads/..."
                      value={bannerForm.HinhAnh}
                      onChange={(e) =>
                        setBannerForm({ ...bannerForm, HinhAnh: e.target.value })
                      }
                      className="w-full mt-1.5 px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34] text-xs"
                    />
                  )}
                </div>
              </div>

              {/* Đường dẫn liên kết & Thứ tự hiển thị */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Đường dẫn liên kết đích
                  </label>
                  <input
                    type="text"
                    placeholder="/flash-sale hoặc /products"
                    value={bannerForm.DuongDanLienKet}
                    onChange={(e) =>
                      setBannerForm({ ...bannerForm, DuongDanLienKet: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-orange-200 rounded-xl outline-none focus:border-[#ef7a34]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Thứ tự hiển thị
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={bannerForm.ThuTuHienThi}
                    onChange={(e) =>
                      setBannerForm({ ...bannerForm, ThuTuHienThi: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-orange-200 rounded-xl outline-none focus:border-[#ef7a34]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-orange-100">
                <button
                  type="button"
                  onClick={() => setBannerModal(false)}
                  className="px-4 py-2.5 border border-orange-200 rounded-xl font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={uploadingBanner}
                  className="px-5 py-2.5 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-xl font-bold shadow-md shadow-orange-500/25 transition cursor-pointer disabled:opacity-50"
                >
                  Lưu Banner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại thêm mới khu vực biểu phí vận chuyển */}
      {shippingModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-orange-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-bold text-[#133146]">
                Thêm Khu Vực Biểu Phí Vận Chuyển
              </h3>
              <button
                onClick={() => setShippingModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleCreateShippingFee} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Tên khu vực giao hàng *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Nội thành Đà Nẵng"
                  value={shippingForm.KhuVuc}
                  onChange={(e) =>
                    setShippingForm({ ...shippingForm, KhuVuc: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Tỉnh thành áp dụng *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Đà Nẵng, Quảng Nam, Huế"
                  value={shippingForm.TinhThanh}
                  onChange={(e) =>
                    setShippingForm({ ...shippingForm, TinhThanh: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Phí giao cơ bản (VNĐ) *
                  </label>
                  <input
                    type="number"
                    required
                    value={shippingForm.PhiVanChuyen}
                    onChange={(e) =>
                      setShippingForm({
                        ...shippingForm,
                        PhiVanChuyen: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Thời gian dự kiến
                  </label>
                  <input
                    type="text"
                    value={shippingForm.ThoiGianGiaoDuKien}
                    onChange={(e) =>
                      setShippingForm({
                        ...shippingForm,
                        ThoiGianGiaoDuKien: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShippingModal(false)}
                  className="px-4 py-2 border border-orange-200 rounded-lg font-semibold text-slate-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-lg font-bold cursor-pointer"
                >
                  Lưu khu vực phí
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại thêm mới phương thức thanh toán (Ngân hàng, MoMo, COD, VNPay) */}
      {paymentModal && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-orange-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-sm font-bold text-[#133146]">
                Thêm Phương Thức Thanh Toán Mới
              </h3>
              <button
                onClick={() => setPaymentModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleCreatePaymentConfig} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Hình thức thanh toán *
                </label>
                <select
                  value={paymentForm.LoaiPhuongThuc}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, LoaiPhuongThuc: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-orange-200 rounded-lg bg-white font-semibold text-[#133146] outline-none focus:border-[#ef7a34]"
                >
                  <option value="ChuyenKhoan">Chuyển khoản Ngân hàng (VietQR / 24/7)</option>
                  <option value="MoMo">Ví điện tử MoMo</option>
                  <option value="COD">Thanh toán tiền mặt khi nhận hàng (COD)</option>
                  <option value="VNPay">Cổng thanh toán VNPay / Thẻ ATM</option>
                </select>
              </div>
              {paymentForm.LoaiPhuongThuc === 'ChuyenKhoan' && (
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Chọn Ngân hàng Việt Nam (Chuẩn VietQR Napas) *
                  </label>
                  <select
                    value={paymentForm.BankBin || '970422'}
                    onChange={(e) => {
                      const b = VIETNAM_BANKS.find((x) => x.bin === e.target.value);
                      if (b) {
                        setPaymentForm((prev) => ({
                          ...prev,
                          BankBin: b.bin,
                          NganHangHoacVi: b.name,
                          TenPhuongThuc: `Chuyển khoản Ngân hàng ${b.name}`,
                        }));
                      }
                    }}
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg bg-white font-semibold text-[#133146] outline-none focus:border-[#ef7a34]"
                  >
                    {VIETNAM_BANKS.map((b) => (
                      <option key={b.bin} value={b.bin}>
                        {b.name} (BIN: {b.bin} - {b.shortName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Tên hiển thị phương thức *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: Chuyển khoản Ngân hàng MB Bank"
                  value={paymentForm.TenPhuongThuc}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, TenPhuongThuc: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Tên chủ tài khoản thụ hưởng (In hoa không dấu) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="VD: NGUYEN VAN A hoặc CONG TY TNHH BOOKORA"
                  value={paymentForm.TenChuTaiKhoan}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, TenChuTaiKhoan: e.target.value.toUpperCase() })
                  }
                  className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34] font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Số tài khoản ngân hàng / SĐT Ví *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: 0388123456"
                    value={paymentForm.SoTaiKhoan}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, SoTaiKhoan: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34] font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#133146] mb-1">
                    Tên Ngân hàng / Mã BIN VietQR
                  </label>
                  <input
                    type="text"
                    placeholder="VD: MB Bank (BIN: 970422)"
                    value={paymentForm.NganHangHoacVi}
                    onChange={(e) =>
                      setPaymentForm({ ...paymentForm, NganHangHoacVi: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#133146] mb-1">
                  Hướng dẫn / Cú pháp chuyển khoản
                </label>
                <input
                  type="text"
                  placeholder="VD: BOOKORA [Mã đơn hàng] [SĐT]"
                  value={paymentForm.HuongDan}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, HuongDan: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-orange-200 rounded-lg outline-none focus:border-[#ef7a34]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModal(false)}
                  className="px-4 py-2 border border-orange-200 rounded-lg font-semibold text-slate-600 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#ef7a34] hover:bg-[#d96521] text-white rounded-lg font-bold cursor-pointer"
                >
                  Lưu phương thức
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Config;
