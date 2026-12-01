import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import {
  Tag,
  Search,
  Check,
  X,
  AlertCircle,
  Loader2,
  Sparkles,
  TrendingDown,
  Filter,
  RefreshCw,
  Percent,
  Calendar,
  Clock,
  Sliders,
  BookOpen,
  Info,
  CheckCircle2,
  Trash2,
  CalendarRange,
  Flame,
  ArrowRight
} from 'lucide-react';

const STORAGE_KEY = 'bookora_seller_discount_dates';

const getLocalDatesMap = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const saveLocalDates = (productId, tuNgay, denNgay) => {
  try {
    const map = getLocalDatesMap();
    if (!tuNgay && !denNgay) {
      delete map[productId];
    } else {
      map[productId] = { tuNgay, denNgay };
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch (e) {
    console.warn(e);
  }
};

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const toInputDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function DiscountManager({ onBack }) {
  const { user } = useAuth();
  const userId = user?.NguoiDungId || 2;

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [shopId, setShopId] = useState(1);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all', 'active', 'upcoming', 'ended', 'none'
  const [toastMsg, setToastMsg] = useState('');

  // Modal Cài đặt Khuyến mãi
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [modalForm, setModalForm] = useState({
    percent: '',
    salePrice: '',
    isIndefinite: true,
    startDate: '',
    endDate: '',
    error: '',
  });
  const [submittingModal, setSubmittingModal] = useState(false);

  const showNotification = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const fetchShopAndProducts = async () => {
    try {
      setLoading(true);
      const shop = await sellerApi.getShop(userId).catch(() => null);
      const sId = shop?.CuaHangId || 1;
      setShopId(sId);

      const prods = await sellerApi.getProducts(sId);
      const list = Array.isArray(prods) ? prods : (prods?.data || prods?.items || []);

      const dateMap = getLocalDatesMap();
      const enrichedList = list.map((p) => {
        const local = dateMap[p.SanPhamId];
        return {
          ...p,
          KhuyenMaiTuNgay: p.KhuyenMaiTuNgay || local?.tuNgay || null,
          KhuyenMaiDenNgay: p.KhuyenMaiDenNgay || local?.denNgay || null,
        };
      });

      setProducts(enrichedList);
    } catch (err) {
      console.error('Lỗi tải sản phẩm gian hàng:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShopAndProducts();
  }, [userId]);

  // Logic xác định trạng thái khuyến mãi
  const getDiscountStatus = (p) => {
    const hasDiscount = p.GiaKhuyenMai && Number(p.GiaKhuyenMai) > 0 && Number(p.GiaKhuyenMai) < Number(p.Gia);
    if (!hasDiscount) {
      return {
        key: 'none',
        label: 'Chưa cài đặt',
        badgeClass: 'bg-slate-100 text-slate-600 border border-slate-200'
      };
    }

    const now = new Date();
    // Bỏ qua phần giờ phút để so sánh ngày tròn
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const tuNgay = p.KhuyenMaiTuNgay ? new Date(p.KhuyenMaiTuNgay) : null;
    const denNgay = p.KhuyenMaiDenNgay ? new Date(p.KhuyenMaiDenNgay) : null;

    if (tuNgay) {
      const start = new Date(tuNgay.getFullYear(), tuNgay.getMonth(), tuNgay.getDate());
      if (today < start) {
        return {
          key: 'upcoming',
          label: 'Sắp diễn ra',
          badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200'
        };
      }
    }

    if (denNgay) {
      const end = new Date(denNgay.getFullYear(), denNgay.getMonth(), denNgay.getDate());
      if (today > end) {
        return {
          key: 'ended',
          label: 'Đã kết thúc',
          badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200'
        };
      }
    }

    return {
      key: 'active',
      label: 'Đang diễn ra',
      badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
    };
  };

  const formatTimeRange = (p) => {
    const hasDiscount = p.GiaKhuyenMai && Number(p.GiaKhuyenMai) > 0 && Number(p.GiaKhuyenMai) < Number(p.Gia);
    if (!hasDiscount) return '—';
    if (!p.KhuyenMaiTuNgay && !p.KhuyenMaiDenNgay) return 'Vô thời hạn';

    if (p.KhuyenMaiTuNgay && p.KhuyenMaiDenNgay) {
      return `${formatDate(p.KhuyenMaiTuNgay)} - ${formatDate(p.KhuyenMaiDenNgay)}`;
    }
    if (p.KhuyenMaiTuNgay) {
      return `Từ ${formatDate(p.KhuyenMaiTuNgay)}`;
    }
    return `Đến ${formatDate(p.KhuyenMaiDenNgay)}`;
  };

  // Mở Popup Cài đặt Khuyến mãi
  const handleOpenModal = (p) => {
    setSelectedProduct(p);
    const hasDiscount = p.GiaKhuyenMai && Number(p.GiaKhuyenMai) > 0 && Number(p.GiaKhuyenMai) < Number(p.Gia);
    const currentPercent = hasDiscount
      ? Math.round(((p.Gia - p.GiaKhuyenMai) / p.Gia) * 100)
      : '';
    const currentSalePrice = hasDiscount ? p.GiaKhuyenMai : '';
    const isIndefinite = !p.KhuyenMaiTuNgay && !p.KhuyenMaiDenNgay;

    setModalForm({
      percent: currentPercent ? String(currentPercent) : '',
      salePrice: currentSalePrice ? String(currentSalePrice) : '',
      isIndefinite: isIndefinite,
      startDate: toInputDate(p.KhuyenMaiTuNgay),
      endDate: toInputDate(p.KhuyenMaiDenNgay),
      error: '',
    });
  };

  const handleCloseModal = () => {
    setSelectedProduct(null);
    setModalForm({
      percent: '',
      salePrice: '',
      isIndefinite: true,
      startDate: '',
      endDate: '',
      error: '',
    });
  };

  // Xử lý thay đổi % giảm -> Tự động tính giá sau giảm
  const handlePercentChange = (valStr) => {
    const val = Number(valStr);
    if (!valStr || isNaN(val) || val <= 0) {
      setModalForm((prev) => ({
        ...prev,
        percent: valStr,
        salePrice: '',
        error: '',
      }));
      return;
    }
    if (val > 90) {
      setModalForm((prev) => ({
        ...prev,
        percent: '90',
        salePrice: String(Math.round((selectedProduct.Gia * 0.1) / 1000) * 1000),
        error: 'Quy định thương mại điện tử: % giảm giá tối đa không được vượt quá 90%!',
      }));
      return;
    }
    const calculatedPrice = Math.round((selectedProduct.Gia * (1 - val / 100)) / 1000) * 1000;
    if (calculatedPrice < 1000) {
      setModalForm((prev) => ({
        ...prev,
        percent: valStr,
        salePrice: '1000',
        error: 'Giá sau giảm không được nhỏ hơn 1.000 VNĐ!',
      }));
      return;
    }
    setModalForm((prev) => ({
      ...prev,
      percent: valStr,
      salePrice: String(calculatedPrice),
      error: '',
    }));
  };

  // Xử lý thay đổi Giá sau giảm -> Tự động tính % giảm
  const handleSalePriceChange = (valStr) => {
    const val = Number(valStr);
    if (!valStr || isNaN(val) || val <= 0) {
      setModalForm((prev) => ({
        ...prev,
        salePrice: valStr,
        percent: '',
        error: '',
      }));
      return;
    }
    if (val >= selectedProduct.Gia) {
      setModalForm((prev) => ({
        ...prev,
        salePrice: valStr,
        percent: '',
        error: 'Giá khuyến mãi phải nhỏ hơn giá gốc niêm yết!',
      }));
      return;
    }
    if (val < 1000) {
      setModalForm((prev) => ({
        ...prev,
        salePrice: valStr,
        percent: '',
        error: 'Giá sau giảm không được nhỏ hơn 1.000 VNĐ!',
      }));
      return;
    }
    const calculatedPercent = Math.round(((selectedProduct.Gia - val) / selectedProduct.Gia) * 100);
    if (calculatedPercent > 90) {
      setModalForm((prev) => ({
        ...prev,
        salePrice: valStr,
        percent: String(calculatedPercent),
        error: 'Quy định thương mại điện tử: % giảm giá tối đa không được vượt quá 90%!',
      }));
      return;
    }
    setModalForm((prev) => ({
      ...prev,
      salePrice: valStr,
      percent: String(calculatedPercent),
      error: '',
    }));
  };

  // Áp dụng nút gợi ý nhanh %
  const handleApplyPresetPercent = (pct) => {
    if (!selectedProduct) return;
    const safePct = Math.min(90, Math.max(1, pct));
    const calculatedPrice = Math.max(1000, Math.round((selectedProduct.Gia * (1 - safePct / 100)) / 1000) * 1000);
    setModalForm((prev) => ({
      ...prev,
      percent: String(safePct),
      salePrice: String(calculatedPrice),
      error: '',
    }));
  };

  // Lưu cài đặt khuyến mãi từ Modal
  const handleSaveModal = async () => {
    if (!selectedProduct) return;
    const priceNum = Number(modalForm.salePrice);
    if (!priceNum || isNaN(priceNum) || priceNum <= 0) {
      setModalForm((prev) => ({ ...prev, error: 'Vui lòng nhập mức giảm giá hoặc giá sau giảm hợp lệ' }));
      return;
    }
    if (priceNum >= selectedProduct.Gia) {
      setModalForm((prev) => ({ ...prev, error: 'Giá khuyến mãi phải nhỏ hơn giá gốc niêm yết!' }));
      return;
    }
    if (priceNum < 1000) {
      setModalForm((prev) => ({ ...prev, error: 'Giá sau giảm không được nhỏ hơn 1.000 VNĐ!' }));
      return;
    }
    const calculatedPercent = Math.round(((selectedProduct.Gia - priceNum) / selectedProduct.Gia) * 100);
    if (calculatedPercent > 90) {
      setModalForm((prev) => ({ ...prev, error: 'Mức giảm giá không được vượt quá 90% giá gốc theo quy định thương mại điện tử!' }));
      return;
    }
    if (calculatedPercent <= 0) {
      setModalForm((prev) => ({ ...prev, error: 'Mức giảm giá phải lớn hơn 0%!' }));
      return;
    }

    let tuNgay = null;
    let denNgay = null;

    if (!modalForm.isIndefinite) {
      if (!modalForm.startDate && !modalForm.endDate) {
        setModalForm((prev) => ({ ...prev, error: 'Vui lòng chọn ngày bắt đầu hoặc kết thúc, hoặc chọn Vô thời hạn' }));
        return;
      }
      if (modalForm.startDate && modalForm.endDate) {
        if (new Date(modalForm.endDate) < new Date(modalForm.startDate)) {
          setModalForm((prev) => ({ ...prev, error: 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu!' }));
          return;
        }
      }
      tuNgay = modalForm.startDate ? new Date(modalForm.startDate).toISOString() : null;
      denNgay = modalForm.endDate ? new Date(modalForm.endDate).toISOString() : null;
    }

    setSubmittingModal(true);
    try {
      await sellerApi.updateProductDiscount(selectedProduct.SanPhamId, {
        giaKhuyenMai: priceNum,
        khuyenMaiTuNgay: tuNgay,
        khuyenMaiDenNgay: denNgay,
      });

      saveLocalDates(selectedProduct.SanPhamId, tuNgay, denNgay);

      setProducts((prev) =>
        prev.map((p) =>
          p.SanPhamId === selectedProduct.SanPhamId
            ? {
                ...p,
                GiaKhuyenMai: priceNum,
                KhuyenMaiTuNgay: tuNgay,
                KhuyenMaiDenNgay: denNgay,
              }
            : p
        )
      );

      showNotification(`Đã cài đặt khuyến mãi cho "${selectedProduct.TenSanPham}" thành công!`);
      handleCloseModal();
    } catch (err) {
      console.error(err);
      setModalForm((prev) => ({ ...prev, error: err.message || 'Lỗi khi lưu cài đặt khuyến mãi' }));
    } finally {
      setSubmittingModal(false);
    }
  };

  // Hủy khuyến mãi / Trở về giá gốc
  const handleRemoveModalDiscount = async () => {
    if (!selectedProduct) return;
    setSubmittingModal(true);
    try {
      await sellerApi.updateProductDiscount(selectedProduct.SanPhamId, {
        giaKhuyenMai: null,
        khuyenMaiTuNgay: null,
        khuyenMaiDenNgay: null,
      });

      saveLocalDates(selectedProduct.SanPhamId, null, null);

      setProducts((prev) =>
        prev.map((p) =>
          p.SanPhamId === selectedProduct.SanPhamId
            ? {
                ...p,
                GiaKhuyenMai: null,
                KhuyenMaiTuNgay: null,
                KhuyenMaiDenNgay: null,
              }
            : p
        )
      );

      showNotification(`Đã tắt giá khuyến mãi cho "${selectedProduct.TenSanPham}". Trở về giá gốc!`);
      handleCloseModal();
    } catch (err) {
      console.error(err);
      setModalForm((prev) => ({ ...prev, error: err.message || 'Lỗi khi hủy khuyến mãi' }));
    } finally {
      setSubmittingModal(false);
    }
  };

  // Thống kê số lượng
  const stats = useMemo(() => {
    let active = 0;
    let upcoming = 0;
    let ended = 0;
    let none = 0;

    products.forEach((p) => {
      const st = getDiscountStatus(p);
      if (st.key === 'active') active++;
      else if (st.key === 'upcoming') upcoming++;
      else if (st.key === 'ended') ended++;
      else none++;
    });

    return {
      total: products.length,
      active,
      upcoming,
      ended,
      none,
      onSale: active + upcoming + ended,
    };
  }, [products]);

  // Lọc sản phẩm theo Search & FilterType
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesSearch =
        !search.trim() ||
        p.TenSanPham?.toLowerCase().includes(search.toLowerCase()) ||
        p.TacGia?.toLowerCase().includes(search.toLowerCase());

      const status = getDiscountStatus(p);

      if (filterType === 'active') return matchesSearch && status.key === 'active';
      if (filterType === 'upcoming') return matchesSearch && status.key === 'upcoming';
      if (filterType === 'ended') return matchesSearch && status.key === 'ended';
      if (filterType === 'none') return matchesSearch && status.key === 'none';
      return matchesSearch;
    });
  }, [products, search, filterType]);

  return (
    <div className="space-y-5">
      {/* Toast thông báo */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 border border-slate-700 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 1. Tiêu đề đơn giản chữ đen, căn trái (Bỏ hoàn toàn banner cam cũ) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Quản lý giá khuyến mãi
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Thiết lập giá bán khuyến mãi, dải thời gian áp dụng và theo dõi trạng thái Flash Sale từng đầu truyện
          </p>
        </div>

        <button
          onClick={fetchShopAndProducts}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition-all cursor-pointer shadow-2xs self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
          <span>Làm mới</span>
        </button>
      </div>

      {/* 2. Thẻ thống kê: Giữ lại 3 thẻ nhưng làm gọn lại, viền xám nhạt, bỏ text màu đỏ chói */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Tổng đầu sách của Shop</p>
            <p className="text-xl font-bold font-mono text-slate-900 mt-1">{stats.total} tác phẩm</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Đang áp dụng giá giảm</p>
            <p className="text-xl font-bold font-mono text-slate-900 mt-1">{stats.active} cuốn</p>
            {stats.upcoming > 0 && (
              <span className="text-[10.5px] text-amber-600 font-medium">({stats.upcoming} cuốn sắp diễn ra)</span>
            )}
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
            <Tag className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Chưa giảm (Giá gốc)</p>
            <p className="text-xl font-bold font-mono text-slate-900 mt-1">{stats.none} cuốn</p>
            {stats.ended > 0 && (
              <span className="text-[10.5px] text-slate-400 font-medium">({stats.ended} cuốn đã hết hạn)</span>
            )}
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
            <Percent className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3. Filters & Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            placeholder="Tìm theo tên truyện, tác giả..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </div>

        <div className="flex items-center gap-1.5 self-stretch sm:self-auto overflow-x-auto text-xs no-scrollbar">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 ${
              filterType === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Tất cả ({products.length})
          </button>
          <button
            onClick={() => setFilterType('active')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 ${
              filterType === 'active'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            Đang diễn ra ({stats.active})
          </button>
          <button
            onClick={() => setFilterType('upcoming')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 ${
              filterType === 'upcoming'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            Sắp diễn ra ({stats.upcoming})
          </button>
          <button
            onClick={() => setFilterType('ended')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 ${
              filterType === 'ended'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            Đã kết thúc ({stats.ended})
          </button>
          <button
            onClick={() => setFilterType('none')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 ${
              filterType === 'none'
                ? 'bg-slate-700 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Chưa cài đặt ({stats.none})
          </button>
        </div>
      </div>

      {/* 4. Danh sách sản phẩm: Bảng chỉ hiển thị trạng thái, không để ô input nhập trực tiếp */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-14 text-center text-slate-400 text-xs">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
            Đang tải dữ liệu sản phẩm từ CSDL...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-14 text-center text-slate-400 text-xs">
            <Tag className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
            Không tìm thấy truyện tranh nào phù hợp bộ lọc
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-4">Sản Phẩm</th>
                  <th className="py-3.5 px-4 text-right">Giá Gốc</th>
                  <th className="py-3.5 px-4 text-right">Giá Sau Giảm &amp; % Giảm</th>
                  <th className="py-3.5 px-4 text-center">Thời Gian Áp Dụng</th>
                  <th className="py-3.5 px-4 text-center">Trạng Thái</th>
                  <th className="py-3.5 px-4 text-center">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => {
                  const hasDiscount = p.GiaKhuyenMai && Number(p.GiaKhuyenMai) > 0 && Number(p.GiaKhuyenMai) < Number(p.Gia);
                  const discountPercent = hasDiscount
                    ? Math.round(((p.Gia - p.GiaKhuyenMai) / p.Gia) * 100)
                    : 0;
                  const status = getDiscountStatus(p);
                  const timeRangeText = formatTimeRange(p);

                  return (
                    <tr key={p.SanPhamId} className="hover:bg-slate-50/70 transition-colors">
                      {/* Cột 1: Sản phẩm (Ảnh + Tên) */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100'}
                            alt={p.TenSanPham}
                            className="w-10 h-14 object-cover rounded-lg border border-slate-200 shrink-0 bg-slate-50"
                          />
                          <div className="min-w-0 max-w-xs">
                            <p className="font-bold text-slate-900 line-clamp-1">{p.TenSanPham}</p>
                            <p className="text-[11px] text-slate-500 line-clamp-1">
                              {p.TacGia || 'Tác giả chưa cập nhật'} {p.SoTap ? `• Tập ${p.SoTap}` : ''}
                            </p>
                            <span className="text-[10px] text-slate-400">
                              Tồn kho: <strong className="text-slate-600">{p.SoLuongTon}</strong> cuốn
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Cột 2: Giá gốc */}
                      <td className="py-3.5 px-4 text-right font-medium text-slate-600">
                        {Number(p.Gia || 0).toLocaleString('vi-VN')}đ
                      </td>

                      {/* Cột 3: Giá sau giảm & % Giảm */}
                      <td className="py-3.5 px-4 text-right">
                        {hasDiscount ? (
                          <div className="flex flex-col items-end">
                            <span className="font-bold text-rose-600 text-sm font-mono">
                              {Number(p.GiaKhuyenMai).toLocaleString('vi-VN')}đ
                            </span>
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[10px] font-bold mt-0.5">
                              <TrendingDown className="w-3 h-3" />
                              Giảm {discountPercent}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs italic">Chưa áp dụng</span>
                        )}
                      </td>

                      {/* Cột 4: Thời gian áp dụng */}
                      <td className="py-3.5 px-4 text-center">
                        {hasDiscount ? (
                          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-medium">
                            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{timeRangeText}</span>
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>

                      {/* Cột 5: Trạng thái */}
                      <td className="py-3.5 px-4 text-center">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${status.badgeClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            status.key === 'active' ? 'bg-emerald-500' :
                            status.key === 'upcoming' ? 'bg-amber-500' :
                            status.key === 'ended' ? 'bg-rose-500' : 'bg-slate-400'
                          }`} />
                          <span>{status.label}</span>
                        </span>
                      </td>

                      {/* Cột 6: Thao tác (Nút Cài đặt khuyến mãi mở Modal) */}
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleOpenModal(p)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs hover:shadow-xs active:scale-95"
                          title="Cài đặt giá giảm và thời gian khuyến mãi"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Cài đặt khuyến mãi</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. POPUP (MODAL) CÀI ĐẶT KHUYẾN MÃI CHI TIẾT */}
      {selectedProduct && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden my-8 animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Cài Đặt Giá Khuyến Mãi</h3>
                  <p className="text-[11px] text-slate-500">Tùy chỉnh mức giảm và thời gian áp dụng ưu đãi</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              {/* Card Thông tin truyện */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center gap-3.5">
                <img
                  src={selectedProduct.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100'}
                  alt={selectedProduct.TenSanPham}
                  className="w-12 h-16 object-cover rounded-lg border border-slate-200 shrink-0 bg-white"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm line-clamp-1">
                    {selectedProduct.TenSanPham}
                  </h4>
                  <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                    {selectedProduct.TacGia || 'Chưa rõ tác giả'} {selectedProduct.SoTap ? `• Tập ${selectedProduct.SoTap}` : ''}
                  </p>
                  <div className="flex items-center gap-4 mt-1.5 text-xs">
                    <span className="text-slate-600">
                      Giá niêm yết gốc: <strong className="text-slate-900 font-mono">{Number(selectedProduct.Gia || 0).toLocaleString('vi-VN')}đ</strong>
                    </span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-600">
                      Tồn kho: <strong className="text-slate-900">{selectedProduct.SoLuongTon}</strong> cuốn
                    </span>
                  </div>
                </div>
              </div>

              {/* Thông báo lỗi nếu có */}
              {modalForm.error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{modalForm.error}</span>
                </div>
              )}

              {/* Nhóm 1: Nhập mức giảm (2-way sync: Nhập % ra tiền, Nhập tiền ra %) */}
              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-800 block">
                  1. Mức giảm giá khuyến mãi
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Ô nhập % Giảm */}
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      Phần trăm giảm (%)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="1"
                        max="99"
                        placeholder="VD: 20"
                        value={modalForm.percent}
                        onChange={(e) => handlePercentChange(e.target.value)}
                        className="w-full pl-3 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none"
                      />
                      <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">%</span>
                    </div>
                  </div>

                  {/* Ô nhập Giá bán sau giảm */}
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      Giá sau giảm (VNĐ)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="1000"
                        min="1000"
                        placeholder="VD: 80000"
                        value={modalForm.salePrice}
                        onChange={(e) => handleSalePriceChange(e.target.value)}
                        className="w-full pl-3 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-rose-600 font-mono focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none"
                      />
                      <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">đ</span>
                    </div>
                  </div>
                </div>

                {/* Các nút chọn nhanh % */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[11px] text-slate-500 mr-1">Gợi ý nhanh:</span>
                  {[10, 15, 20, 30, 50].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleApplyPresetPercent(pct)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        Number(modalForm.percent) === pct
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      -{pct}%
                    </button>
                  ))}
                </div>

                {/* Card Preview số tiền tiết kiệm */}
                {modalForm.salePrice && Number(modalForm.salePrice) > 0 && Number(modalForm.salePrice) < selectedProduct.Gia && (
                  <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center justify-between text-xs">
                    <span className="text-blue-700 font-medium flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                      Tiết kiệm cho khách:
                    </span>
                    <span className="font-bold text-blue-800 font-mono">
                      {(selectedProduct.Gia - Number(modalForm.salePrice)).toLocaleString('vi-VN')}đ ({modalForm.percent}%)
                    </span>
                  </div>
                )}
              </div>

              {/* Nhóm 2: Bộ chọn thời gian (Date Range Picker) */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800">
                    2. Thời gian áp dụng
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={modalForm.isIndefinite}
                      onChange={(e) =>
                        setModalForm((prev) => ({
                          ...prev,
                          isIndefinite: e.target.checked,
                          error: '',
                        }))
                      }
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Vô thời hạn (Không giới hạn ngày)</span>
                  </label>
                </div>

                {/* Date Inputs khi không chọn Vô thời hạn */}
                {!modalForm.isIndefinite && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 animate-in fade-in duration-200">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" /> Ngày bắt đầu:
                      </label>
                      <input
                        type="date"
                        value={modalForm.startDate}
                        onChange={(e) =>
                          setModalForm((prev) => ({ ...prev, startDate: e.target.value, error: '' }))
                        }
                        className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" /> Ngày kết thúc:
                      </label>
                      <input
                        type="date"
                        value={modalForm.endDate}
                        onChange={(e) =>
                          setModalForm((prev) => ({ ...prev, endDate: e.target.value, error: '' }))
                        }
                        className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              {selectedProduct.GiaKhuyenMai && selectedProduct.GiaKhuyenMai < selectedProduct.Gia ? (
                <button
                  type="button"
                  disabled={submittingModal}
                  onClick={handleRemoveModalDiscount}
                  className="px-3 py-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  title="Hủy giá giảm, trở về giá gốc niêm yết"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Tắt khuyến mãi</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={submittingModal}
                  onClick={handleCloseModal}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  Đóng
                </button>

                <button
                  type="button"
                  disabled={submittingModal}
                  onClick={handleSaveModal}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submittingModal ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Lưu Cài Đặt</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
