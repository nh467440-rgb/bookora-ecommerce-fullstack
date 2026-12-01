import React, { useState, useEffect } from 'react';
import { adminApi } from '../../../services/adminApi.js';
import {
  Store,
  BookOpen,
  CheckCircle,
  XCircle,
  Search,
  Edit3,
  RotateCcw,
  X,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Clock,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';

// Trang phê duyệt cửa hàng đối tác, quản lý Seller và kiểm duyệt truyện tranh đăng bán
const isShopActive = (s) => Boolean(s && (s.TrangThai === 1 || s.TrangThai === true || s.TrangThai === '1'));
const isNewProduct = (b) => {
  const created = new Date(b?.NgayTao || b?.ngayTao).getTime();
  if (isNaN(created)) return false;
  return (Date.now() - created) <= 7 * 24 * 60 * 60 * 1000;
};

export const ShopApprove = ({ initialTab = 'books' }) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [shops, setShops] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Cập nhật tab khi điều hướng từ menu hoặc bên ngoài truyền vào
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const [search, setSearch] = useState('');
  const [shopFilter, setShopFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Quản lý chọn hàng loạt (Bulk Actions)
  const [selectedBooks, setSelectedBooks] = useState([]);
  const [selectedShops, setSelectedShops] = useState([]);

  // Quản lý hộp thoại sửa giá bán, tồn kho và hình ảnh truyện
  const [editingBook, setEditingBook] = useState(null);
  const [editPrice, setEditPrice] = useState(0);
  const [editStock, setEditStock] = useState(0);
  const [editImage, setEditImage] = useState('');

  // Quản lý hộp thoại chỉnh sửa thông tin Shop & Seller
  const [editingShop, setEditingShop] = useState(null);
  const [shopForm, setShopForm] = useState({
    TenCuaHang: '',
    MoTa: '',
    SoDienThoai: '',
    DiaChi: '',
  });

  // Quản lý hộp thoại nhập lý do từ chối duyệt truyện hoặc từ chối mở Shop/Seller
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [toast, setToast] = useState('');

  // Hiển thị thông báo kết quả xử lý ở góc dưới màn hình
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Tải danh sách cửa hàng và kho truyện tranh từ máy chủ (chỉ hiện khung tải ở lần đầu tiên)
  const loadData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [shopsRes, prodRes] = await Promise.all([
        adminApi.getShops(),
        adminApi.getProducts(),
      ]);
      if (shopsRes.success && shopsRes.data) {
        const normalized = (shopsRes.data || []).map((s) => ({
          ...s,
          TrangThai: isShopActive(s) ? 1 : 0
        }));
        setShops(normalized);
      }
      if (prodRes.success && prodRes.data) setProducts(prodRes.data);
    } catch (e) {
      console.error('Lỗi tải dữ liệu Shop & Truyện:', e);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  // Phê duyệt cấp phép mở cửa hàng cho Seller (giữ nguyên vị trí cuộn trang)
  const handleApproveShop = async (shopId) => {
    try {
      const res = await adminApi.approveShop(shopId);
      if (res.success) {
        setShops((prev) =>
          prev.map((s) =>
            s.CuaHangId === shopId
              ? { ...s, TrangThai: 1, TrangThaiNguoiBan: 'DaDuyet' }
              : s
          )
        );
        showToast(res.message);
        loadData(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi duyệt Shop');
    }
  };

  // Khóa hoặc mở khóa hoạt động của cửa hàng (giữ nguyên vị trí cuộn trang)
  const handleToggleShopLock = async (shopId) => {
    try {
      const res = await adminApi.toggleShopLock(shopId);
      if (res.success) {
        setShops((prev) =>
          prev.map((s) =>
            s.CuaHangId === shopId
              ? { ...s, TrangThai: isShopActive(s) ? 0 : 1 }
              : s
          )
        );
        showToast(res.message);
        loadData(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi khóa/mở khóa Shop');
    }
  };

  // Lưu cập nhật thông tin cửa hàng đối tác (giữ nguyên vị trí cuộn trang)
  const handleSaveShopEdit = async (e) => {
    e.preventDefault();
    if (!editingShop) return;
    try {
      const res = await adminApi.updateShop(editingShop.CuaHangId, shopForm);
      if (res.success) {
        setShops((prev) =>
          prev.map((s) =>
            s.CuaHangId === editingShop.CuaHangId ? { ...s, ...shopForm } : s
          )
        );
        showToast(res.message);
        setEditingShop(null);
        loadData(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật thông tin Shop');
    }
  };

  // Duyệt cho phép đăng bán bộ truyện tranh lên sàn (giữ nguyên tại chỗ không nhảy về đầu trang)
  const handleApproveProduct = async (prodId) => {
    try {
      const res = await adminApi.approveProduct(prodId);
      if (res.success) {
        setProducts((prev) =>
          prev.map((p) =>
            p.SanPhamId === prodId
              ? { ...p, TrangThai: 'Approved', TrangThaiHoatDong: 1, LyDoTuChoi: null }
              : p
          )
        );
        showToast(res.message);
        loadData(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi duyệt truyện');
    }
  };

  // Ẩn hoặc hiện lại bộ truyện tranh trên sàn (giữ nguyên tại chỗ không nhảy về đầu trang)
  const handleToggleProductVisibility = async (prodId) => {
    try {
      const res = await adminApi.toggleProductVisibility(prodId);
      if (res.success) {
        setProducts((prev) =>
          prev.map((p) =>
            p.SanPhamId === prodId
              ? {
                  ...p,
                  TrangThai: p.TrangThai === 'An' ? 'DangBan' : 'An',
                  TrangThaiHoatDong: p.TrangThai === 'An' ? 1 : 0,
                }
              : p
          )
        );
        showToast(res.message);
        loadData(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi ẩn/hiện truyện');
    }
  };

  // Mở khóa sản phẩm vi phạm sau khi đã xem xét/khắc phục (Phương án A: Hậu kiểm)
  const handleUnlockProduct = async (prodId) => {
    try {
      const res = await adminApi.unlockProduct(prodId);
      if (res.success) {
        setProducts((prev) =>
          prev.map((p) =>
            p.SanPhamId === prodId
              ? { ...p, TrangThai: 'DangBan', TrangThaiHoatDong: 1, LyDoTuChoi: null }
              : p
          )
        );
        showToast(res.message);
        loadData(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi mở khóa truyện');
    }
  };

  // Bác bỏ báo cáo vi phạm, phán quyết sản phẩm hợp lệ tiếp tục mở bán (Hậu kiểm)
  const handleDismissProductReport = async (prodId) => {
    try {
      const res = await adminApi.dismissProductReport(prodId);
      if (res.success) {
        setProducts((prev) =>
          prev.map((p) =>
            p.SanPhamId === prodId
              ? { ...p, BiBaoCao: 0, LyDoBaoCao: null }
              : p
          )
        );
        showToast(res.message || 'Đã bác bỏ báo cáo vi phạm, xác nhận sản phẩm hợp lệ!');
        loadData(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi gỡ báo cáo');
    }
  };

  // Xác nhận khóa sản phẩm vi phạm hoặc từ chối hồ sơ Seller / Shop kèm lý do (giữ nguyên vị trí cuộn)
  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModal) return;
    try {
      if (rejectModal.type === 'book') {
        const targetId = rejectModal.item.SanPhamId;
        const res = await adminApi.lockProduct(
          targetId,
          rejectReason || 'Vi phạm tiêu chuẩn bản quyền và chất lượng sàn Bookora.'
        );
        if (res.success) {
          setProducts((prev) =>
            prev.map((p) =>
              p.SanPhamId === targetId
                ? { ...p, TrangThai: 'Rejected', TrangThaiHoatDong: 0, LyDoTuChoi: rejectReason, BiBaoCao: 0 }
                : p
            )
          );
          showToast(res.message);
        }
      } else {
        const targetShopId = rejectModal.item.CuaHangId;
        const res = await adminApi.rejectShop(
          targetShopId,
          rejectReason || 'Hồ sơ đăng ký Seller/Shop chưa đầy đủ giấy phép.'
        );
        if (res.success) {
          setShops((prev) =>
            prev.map((s) =>
              s.CuaHangId === targetShopId
                ? { ...s, TrangThai: 0, TrangThaiNguoiBan: 'TuChoi' }
                : s
            )
          );
          showToast(res.message);
        }
      }
      setRejectModal(null);
      setRejectReason('');
      loadData(false);
    } catch (err) {
      showToast(err.message || 'Lỗi từ chối hồ sơ');
    }
  };

  // Lưu cập nhật giá bán, số lượng tồn kho và ảnh bìa của bộ truyện (giữ nguyên vị trí cuộn)
  const handleSaveBookEdit = async (e) => {
    e.preventDefault();
    if (!editingBook) return;
    try {
      const targetId = editingBook.SanPhamId;
      const res = await adminApi.updateProductStock(targetId, {
        Gia: Number(editPrice),
        SoLuongTon: Number(editStock),
        DuongDanAnh: editImage,
      });
      if (res.success) {
        setProducts((prev) =>
          prev.map((p) =>
            p.SanPhamId === targetId
              ? {
                  ...p,
                  Gia: Number(editPrice),
                  SoLuongTon: Number(editStock),
                  DuongDanAnh: editImage,
                }
              : p
          )
        );
        showToast(res.message);
        setEditingBook(null);
        loadData(false);
      }
    } catch (err) {
      showToast(err.message || 'Lỗi cập nhật truyện');
    }
  };

  // Duyệt hàng loạt danh sách truyện đã chọn
  const handleBulkApproveBooks = async () => {
    if (selectedBooks.length === 0) return;
    try {
      await Promise.all(selectedBooks.map((id) => adminApi.approveProduct(id)));
      showToast(`Đã duyệt thành công ${selectedBooks.length} bộ truyện!`);
      setSelectedBooks([]);
      loadData(false);
    } catch (err) {
      showToast(err.message || 'Lỗi khi duyệt truyện hàng loạt');
    }
  };

  // Duyệt cấp phép hàng loạt các cửa hàng đã chọn
  const handleBulkApproveShops = async () => {
    if (selectedShops.length === 0) return;
    try {
      await Promise.all(selectedShops.map((id) => adminApi.approveShop(id)));
      showToast(`Đã duyệt cấp phép thành công ${selectedShops.length} cửa hàng!`);
      setSelectedShops([]);
      loadData(false);
    } catch (err) {
      showToast(err.message || 'Lỗi khi duyệt Shop hàng loạt');
    }
  };

  const reportedBooksCount = products.filter((p) => Number(p.BiBaoCao) === 1).length;

  const filteredBooks = products.filter((b) => {
    const matchShop = shopFilter === 'all' || String(b.CuaHangId) === String(shopFilter);
    let matchStatus = true;
    if (statusFilter === 'reported') {
      matchStatus = Number(b.BiBaoCao) === 1;
    } else if (statusFilter === 'new') {
      matchStatus = isNewProduct(b);
    } else if (statusFilter === 'DangBan' || statusFilter === 'DaDuyet') {
      matchStatus =
        (b.TrangThai === 'DaDuyet' || b.TrangThai === 'Approved' || b.TrangThai === 'DangBan' || b.TrangThai === 'ChoDuyet' || b.TrangThai === 'Pending') &&
        b.TrangThaiHoatDong !== false &&
        b.TrangThai !== 'An';
    } else if (statusFilter === 'violation' || statusFilter === 'Rejected' || statusFilter === 'TuChoi') {
      matchStatus = b.TrangThai === 'Rejected' || b.TrangThai === 'TuChoi' || Boolean(b.LyDoTuChoi);
    } else if (statusFilter === 'hidden' || statusFilter === 'An') {
      matchStatus = b.TrangThai === 'An' || b.TrangThaiHoatDong === false;
    } else if (statusFilter === 'ChoDuyet') {
      matchStatus = b.TrangThai === 'ChoDuyet' || b.TrangThai === 'Pending';
    } else if (statusFilter !== 'all') {
      matchStatus = b.TrangThai === statusFilter;
    }

    const q = (search || '').trim().toLowerCase();
    const matchSearch =
      !q ||
      (b.TenSanPham && b.TenSanPham.toLowerCase().includes(q)) ||
      (b.TacGia && b.TacGia.toLowerCase().includes(q)) ||
      String(b.SanPhamId).includes(q);

    return matchShop && matchStatus && matchSearch;
  });

  const filteredShops = shops.filter((s) => {
    const active = isShopActive(s);
    const matchStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && active) ||
      (statusFilter === 'pending' && !active);
    const matchSearch =
      !search ||
      (s.TenCuaHang && s.TenCuaHang.toLowerCase().includes(search.toLowerCase())) ||
      (s.TenNguoiBan && s.TenNguoiBan.toLowerCase().includes(search.toLowerCase()));
    return matchStatus && matchSearch;
  });

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto">
      {toast && (
        <div className="fixed bottom-6 right-6 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl z-50 flex items-center gap-2 text-xs font-semibold border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle size={16} className="text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hàng 4 thẻ thống kê nhanh tình trạng cửa hàng, Seller và kho truyện */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Store size={20} />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">
              Cửa Hàng Hoạt Động
            </div>
            <div className="text-xl font-bold text-slate-900">
              {shops.filter(isShopActive).length} / {shops.length} Shop
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Store size={20} />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">
              Hồ Sơ Shop Chờ Duyệt
            </div>
            <div className="text-xl font-bold text-amber-600">
              {shops.filter((s) => !isShopActive(s)).length} hồ sơ
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <BookOpen size={20} />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">
              Tổng Đầu Truyện Toàn Sàn
            </div>
            <div className="text-xl font-bold text-slate-900">
              {products.length} bộ truyện
            </div>
          </div>
        </div>

        <div
          onClick={() => {
            setActiveTab('books');
            setStatusFilter(reportedBooksCount > 0 ? 'reported' : 'all');
          }}
          className={`rounded-xl p-4 border shadow-sm flex items-center gap-3.5 cursor-pointer transition-all ${
            reportedBooksCount > 0
              ? 'bg-rose-50/90 border-rose-300 ring-1 ring-rose-200 hover:bg-rose-100/70'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
          title="Nhấn để lọc nhanh các sản phẩm bị báo cáo vi phạm cần phán quyết"
        >
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
            reportedBooksCount > 0 ? 'bg-rose-100 text-rose-600' : 'bg-orange-50 text-orange-600'
          }`}>
            <AlertTriangle size={20} />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">
              Báo Cáo Vi Phạm Cần Hậu Kiểm
            </div>
            <div className={`text-xl font-bold flex items-center gap-1.5 ${
              reportedBooksCount > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}>
              <span>{reportedBooksCount} sản phẩm</span>
              {reportedBooksCount > 0 && (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-600 text-white animate-pulse">
                  Cần xử lý
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Thanh chuyển đổi Tab dạng Pill nhỏ gọn, tinh tế */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setActiveTab('books');
              setStatusFilter('all');
              setSelectedBooks([]);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'books'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <span>📚 Quản lý &amp; Hậu kiểm sản phẩm ({products.length})</span>
            {reportedBooksCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse">
                {reportedBooksCount} báo cáo
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('shops');
              setStatusFilter('all');
              setSelectedShops([]);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'shops'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            🏪 Quản lý Seller &amp; Duyệt Shop ({shops.length})
          </button>
        </div>
      </div>

      {/* Khối Card lớn gộp Bộ lọc tìm kiếm & Bảng dữ liệu */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Bộ lọc tìm kiếm */}
        <div className="p-5 border-b border-slate-200 bg-slate-50/40">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tìm kiếm nhanh
              </label>
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder={
                    activeTab === 'books'
                      ? 'Nhập tên bộ truyện hoặc tác giả...'
                      : 'Nhập tên cửa hàng hoặc chủ Seller...'
                  }
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder-slate-400 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
                />
              </div>
            </div>

            {activeTab === 'books' && (
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Cửa hàng phát hành
                </label>
                <select
                  value={shopFilter}
                  onChange={(e) => setShopFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
                >
                  <option value="all">Tất cả cửa hàng</option>
                  {shops.map((s) => (
                    <option key={s.CuaHangId} value={s.CuaHangId}>
                      {s.TenCuaHang}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={activeTab === 'books' ? 'sm:col-span-2' : 'sm:col-span-5'}>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Trạng thái
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 bg-white outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 transition-colors"
              >
                <option value="all">Tất cả trạng thái</option>
                {activeTab === 'books' ? (
                  <>
                    <option value="reported">🚨 Bị báo cáo vi phạm ({reportedBooksCount})</option>
                    <option value="new">⚡ Mới đăng gần đây</option>
                    <option value="DangBan">Đang mở bán</option>
                    <option value="violation">Bị khóa do vi phạm</option>
                    <option value="hidden">Đang tạm ẩn</option>
                    <option value="ChoDuyet">Chờ duyệt (nếu có)</option>
                  </>
                ) : (
                  <>
                    <option value="active">Đang hoạt động</option>
                    <option value="pending">Chờ phê duyệt / Đang khóa</option>
                  </>
                )}
              </select>
            </div>

            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setShopFilter('all');
                  setStatusFilter('all');
                  setSelectedBooks([]);
                  setSelectedShops([]);
                }}
                className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer border border-slate-300 transition-colors"
              >
                <RotateCcw size={13} />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>
        </div>

        {/* Thanh tác vụ hàng loạt (Bulk Actions) */}
        {activeTab === 'books' && selectedBooks.length > 0 && (
          <div className="p-3 bg-orange-50/70 border-b border-orange-200 flex flex-wrap items-center justify-between gap-3 text-xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800">
                Đã chọn {selectedBooks.length} truyện
              </span>
              <span className="text-slate-500">
                (trong {filteredBooks.length} truyện đang lọc)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBulkApproveBooks}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <CheckCircle size={14} />
                <span>Duyệt tất cả đã chọn ({selectedBooks.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedBooks([])}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Bỏ chọn
              </button>
            </div>
          </div>
        )}

        {activeTab === 'shops' && selectedShops.length > 0 && (
          <div className="p-3 bg-orange-50/70 border-b border-orange-200 flex flex-wrap items-center justify-between gap-3 text-xs animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800">
                Đã chọn {selectedShops.length} cửa hàng
              </span>
              <span className="text-slate-500">
                (trong {filteredShops.length} shop đang lọc)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBulkApproveShops}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <CheckCircle size={14} />
                <span>Duyệt tất cả Shop đã chọn ({selectedShops.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedShops([])}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Bỏ chọn
              </button>
            </div>
          </div>
        )}

        {/* Bảng dữ liệu theo tab */}
        {activeTab === 'books' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        filteredBooks.length > 0 &&
                        filteredBooks.every((b) => selectedBooks.includes(b.SanPhamId))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedBooks(filteredBooks.map((b) => b.SanPhamId));
                        } else {
                          setSelectedBooks([]);
                        }
                      }}
                      className="rounded border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Ấn Phẩm Truyện Tranh</th>
                  <th className="py-3 px-4">Cửa Hàng</th>
                  <th className="py-3 px-4">Thể Loại</th>
                  <th className="py-3 px-4">Giá Bán</th>
                  <th className="py-3 px-4">Tồn Kho</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác Quản Trị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      Đang tải danh sách truyện tranh...
                    </td>
                  </tr>
                ) : filteredBooks.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-500">
                      Không tìm thấy bộ truyện nào phù hợp với bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredBooks.map((book) => {
                    const isReported = Number(book.BiBaoCao) === 1;
                    const isRejected =
                      book.TrangThai === 'TuChoi' || book.TrangThai === 'Rejected' || Boolean(book.LyDoTuChoi);
                    const isHidden = book.TrangThai === 'An' || book.TrangThaiHoatDong === false;
                    const isApproved =
                      !isRejected && !isHidden &&
                      (book.TrangThai === 'DaDuyet' || book.TrangThai === 'Approved' || book.TrangThai === 'DangBan' || book.TrangThai === 'ChoDuyet' || book.TrangThai === 'Pending');
                    const isPending = false;
                    const isNew = isNewProduct(book);

                    return (
                      <tr key={book.SanPhamId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 w-10">
                          <input
                            type="checkbox"
                            checked={selectedBooks.includes(book.SanPhamId)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedBooks((prev) => [...prev, book.SanPhamId]);
                              } else {
                                setSelectedBooks((prev) => prev.filter((id) => id !== book.SanPhamId));
                              }
                            }}
                            className="rounded border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer"
                          />
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-500">
                          #{book.SanPhamId}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={book.DuongDanAnh || book.AnhBia}
                              alt={book.TenSanPham}
                              className="w-10 h-13 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                            <div>
                              <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                <span>{book.TenSanPham}</span>
                                {isReported && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-black bg-rose-100 text-rose-700 border border-rose-300 flex items-center gap-0.5">
                                    <AlertTriangle size={10} className="text-rose-600 shrink-0" />
                                    Bị báo cáo
                                  </span>
                                )}
                                {isNew && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                    ⚡ Mới
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Tác giả: {book.TacGia} {book.TinhTrang && `• ${book.TinhTrang}`}
                              </div>
                              {isReported && book.LyDoBaoCao && (
                                <div className="mt-1 px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-medium flex items-center gap-1 max-w-sm">
                                  <AlertTriangle size={10} className="shrink-0 text-rose-500" />
                                  <span className="truncate">Lý do báo cáo: <strong>{book.LyDoBaoCao}</strong></span>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">
                          {book.TenCuaHang}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{book.TenDanhMuc}</td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {Number(book.Gia || 0).toLocaleString()} đ
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-700">
                          {book.SoLuongTon} cuốn
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            title={
                              isReported && book.LyDoBaoCao
                                ? `Lý do báo cáo: ${book.LyDoBaoCao}`
                                : isRejected && book.LyDoTuChoi
                                ? `Lý do vi phạm: ${book.LyDoTuChoi}`
                                : ''
                            }
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1 ${
                              isReported
                                ? 'bg-rose-100 text-rose-800 border border-rose-300 font-bold'
                                : isRejected
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : isHidden
                                ? 'bg-slate-100 text-slate-600 border border-slate-200'
                                : isApproved
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : isPending
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : book.TrangThai === 'Draft'
                                ? 'bg-slate-100 text-slate-500 border border-slate-200'
                                : 'bg-slate-50 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {isReported ? (
                              <>
                                <AlertTriangle size={11} className="text-rose-600" />
                                <span>Bị báo cáo {book.SoLanBaoCao > 1 ? `(${book.SoLanBaoCao})` : ''}</span>
                              </>
                            ) : isRejected ? (
                              <>
                                <Lock size={11} />
                                <span>Bị khóa vi phạm</span>
                              </>
                            ) : isHidden ? (
                              <>
                                <EyeOff size={11} />
                                <span>Đang tạm ẩn</span>
                              </>
                            ) : isApproved ? (
                              <>
                                <CheckCircle size={11} />
                                <span>Đang bán</span>
                              </>
                            ) : isPending ? (
                              <span>Chờ duyệt</span>
                            ) : book.TrangThai === 'Draft' ? (
                              <span>Bản nháp</span>
                            ) : (
                              book.TrangThai
                            )}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {/* Nút sửa thông tin kho / ảnh */}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBook(book);
                                setEditPrice(book.Gia);
                                setEditStock(book.SoLuongTon);
                                setEditImage(book.DuongDanAnh || book.AnhBia || '');
                              }}
                              className="px-2 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                              title="Quản lý tồn kho, giá bán và hình ảnh sản phẩm"
                            >
                              <Edit3 size={13} />
                              <span>Kho/Ảnh</span>
                            </button>

                            {/* Phán quyết Hậu kiểm khi có báo cáo vi phạm */}
                            {isReported && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDismissProductReport(book.SanPhamId)}
                                  className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                  title="Phán quyết: Bác bỏ báo cáo, xác nhận sản phẩm hợp lệ tiếp tục mở bán"
                                >
                                  <ShieldCheck size={13} className="text-emerald-600" />
                                  <span>Bỏ cờ</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectModal({ type: 'book', item: book });
                                    setRejectReason(book.LyDoBaoCao || 'Vi phạm tiêu chuẩn bản quyền và chất lượng sàn Bookora.');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg font-bold text-xs border border-rose-300 bg-rose-600 text-white hover:bg-rose-700 flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                  title="Phán quyết: Khóa sản phẩm vi phạm tiêu chuẩn sàn (Hậu kiểm)"
                                >
                                  <Lock size={13} />
                                  <span>Khóa vi phạm</span>
                                </button>
                              </>
                            )}

                            {/* Các nút thao tác tiêu chuẩn khi không có cờ báo cáo */}
                            {!isReported && (
                              <>
                                {/* Trường hợp bị khóa do vi phạm: hiển thị nút Mở khóa */}
                                {isRejected ? (
                                  <button
                                    type="button"
                                    onClick={() => handleUnlockProduct(book.SanPhamId)}
                                    className="px-2.5 py-1.5 rounded-lg font-semibold text-xs border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                    title="Mở khóa sản phẩm cho phép tiếp tục bán"
                                  >
                                    <Unlock size={13} />
                                    <span>Mở khóa</span>
                                  </button>
                                ) : (
                                  <>
                                    {/* Nút Ẩn / Hiện */}
                                    {isHidden ? (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleProductVisibility(book.SanPhamId)}
                                        className="px-2 py-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                                        title="Hiện lại sản phẩm trên sàn"
                                      >
                                        <Eye size={13} />
                                        <span>Hiện</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleProductVisibility(book.SanPhamId)}
                                        className="px-2 py-1.5 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                                        title="Tạm ẩn sản phẩm khỏi sàn"
                                      >
                                        <EyeOff size={13} />
                                        <span>Ẩn</span>
                                      </button>
                                    )}

                                    {/* Nút Khóa vi phạm (Hậu kiểm) */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectModal({ type: 'book', item: book });
                                        setRejectReason('');
                                      }}
                                      className="px-2 py-1.5 rounded-lg font-semibold text-xs border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                      title="Khóa sản phẩm vi phạm tiêu chuẩn (Hậu kiểm)"
                                    >
                                      <Lock size={13} />
                                      <span>Khóa</span>
                                    </button>

                                    {isPending && (
                                      <button
                                        type="button"
                                        onClick={() => handleApproveProduct(book.SanPhamId)}
                                        className="px-2 py-1.5 rounded-lg font-semibold text-xs border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                        title="Duyệt sản phẩm"
                                      >
                                        <CheckCircle size={13} />
                                        <span>Duyệt</span>
                                      </button>
                                    )}
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        filteredShops.length > 0 &&
                        filteredShops.every((s) => selectedShops.includes(s.CuaHangId))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedShops(filteredShops.map((s) => s.CuaHangId));
                        } else {
                          setSelectedShops([]);
                        }
                      }}
                      className="rounded border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Tên Cửa Hàng (Shop)</th>
                  <th className="py-3 px-4">Chủ Gian Hàng (Seller)</th>
                  <th className="py-3 px-4">Liên Hệ Seller</th>
                  <th className="py-3 px-4">Địa Chỉ Kho</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác Quản Trị</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredShops.map((shop) => (
                  <tr key={shop.CuaHangId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={selectedShops.includes(shop.CuaHangId)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedShops((prev) => [...prev, shop.CuaHangId]);
                          } else {
                            setSelectedShops((prev) => prev.filter((id) => id !== shop.CuaHangId));
                          }
                        }}
                        className="rounded border-slate-300 text-orange-500 focus:ring-orange-400 cursor-pointer"
                      />
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-500">
                      #{shop.CuaHangId}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{shop.TenCuaHang}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs mt-0.5">
                        {shop.MoTa}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                      {shop.TenNguoiBan}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      <div>{shop.SoDienThoai}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {shop.EmailNguoiBan}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{shop.DiaChi}</td>
                    <td className="py-3.5 px-4">
                      {isShopActive(shop) ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-xs whitespace-nowrap">
                          Đang hoạt động
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-xs whitespace-nowrap">
                          Chờ duyệt / Đang khóa
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isShopActive(shop) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApproveShop(shop.CuaHangId)}
                              className="px-2.5 py-1.5 rounded-lg font-semibold text-xs border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                              title="Duyệt cấp phép mở Shop"
                            >
                              <CheckCircle size={13} />
                              <span>Duyệt Shop</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setRejectModal({ type: 'shop', item: shop });
                                setRejectReason('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg font-semibold text-xs border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                              title="Từ chối cấp phép Shop"
                            >
                              <XCircle size={13} />
                              <span>Từ chối</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditingShop(shop);
                                setShopForm({
                                  TenCuaHang: shop.TenCuaHang || '',
                                  MoTa: shop.MoTa || '',
                                  SoDienThoai: shop.SoDienThoai || '',
                                  DiaChi: shop.DiaChi || '',
                                });
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer transition-colors"
                              title="Chỉnh sửa thông tin Shop"
                            >
                              <Edit3 size={14} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingShop(shop);
                                setShopForm({
                                  TenCuaHang: shop.TenCuaHang || '',
                                  MoTa: shop.MoTa || '',
                                  SoDienThoai: shop.SoDienThoai || '',
                                  DiaChi: shop.DiaChi || '',
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                              title="Chỉnh sửa thông tin Shop"
                            >
                              <Edit3 size={13} />
                              <span>Sửa Shop</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleShopLock(shop.CuaHangId)}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                              title="Khóa hoạt động của Shop"
                            >
                              <Lock size={13} />
                              <span>Khóa</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Hộp thoại chỉnh sửa giá bán, tồn kho và đường dẫn ảnh bìa truyện */}
      {editingBook && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Quản Lý Tồn Kho &amp; Hình Ảnh Truyện
              </h3>
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleSaveBookEdit} className="space-y-3.5 text-xs">
              <div className="font-bold text-slate-900 text-sm bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                {editingBook.TenSanPham}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Giá bán (VNĐ)
                </label>
                <input
                  type="number"
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Số lượng tồn kho
                </label>
                <input
                  type="number"
                  required
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Đường dẫn hình ảnh truyện (URL)
                </label>
                <input
                  type="url"
                  value={editImage}
                  onChange={(e) => setEditImage(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingBook(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Lưu cập nhật
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại chỉnh sửa thông tin cửa hàng đối tác */}
      {editingShop && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Quản Lý Thông Tin Shop #{editingShop.CuaHangId}
              </h3>
              <button
                type="button"
                onClick={() => setEditingShop(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleSaveShopEdit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tên cửa hàng (Shop) *
                </label>
                <input
                  type="text"
                  required
                  value={shopForm.TenCuaHang}
                  onChange={(e) =>
                    setShopForm({ ...shopForm, TenCuaHang: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Số điện thoại liên hệ Seller
                </label>
                <input
                  type="text"
                  value={shopForm.SoDienThoai}
                  onChange={(e) =>
                    setShopForm({ ...shopForm, SoDienThoai: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Địa chỉ kho hàng
                </label>
                <input
                  type="text"
                  value={shopForm.DiaChi}
                  onChange={(e) => setShopForm({ ...shopForm, DiaChi: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mô tả giới thiệu Shop
                </label>
                <textarea
                  rows={3}
                  value={shopForm.MoTa}
                  onChange={(e) => setShopForm({ ...shopForm, MoTa: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 text-slate-800 transition-colors"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingShop(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-bold transition-colors cursor-pointer shadow-xs"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hộp thoại nhập lý do khóa vi phạm hoặc từ chối Seller / Shop */}
      {rejectModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                {rejectModal.type === 'book'
                  ? 'Khóa Sản Phẩm Vi Phạm (Hậu kiểm sàn)'
                  : 'Từ Chối Hồ Sơ Seller / Mở Shop'}
              </h3>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form noValidate onSubmit={handleConfirmReject} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-800">
                {rejectModal.type === 'book'
                  ? `Sản phẩm: ${rejectModal.item.TenSanPham} (#${rejectModal.item.SanPhamId})`
                  : `Cửa hàng: ${rejectModal.item.TenCuaHang} (Seller: ${rejectModal.item.TenNguoiBan})`}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {rejectModal.type === 'book'
                    ? 'Lý do khóa sản phẩm (Ghi nhận nhật ký kiểm duyệt & gửi thông báo Seller) *'
                    : 'Lý do từ chối gửi thông báo cho Seller *'}
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder={
                    rejectModal.type === 'book'
                      ? 'Nhập chi tiết lý do (ví dụ: vi phạm bản quyền, hàng giả, sai lệch thông tin)...'
                      : 'Nhập lý do từ chối rõ ràng để Seller bổ sung...'
                  }
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 text-slate-800 transition-colors"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRejectModal(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold transition-colors cursor-pointer shadow-xs"
                >
                  {rejectModal.type === 'book' ? 'Xác nhận khóa vi phạm' : 'Xác nhận từ chối'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShopApprove;
