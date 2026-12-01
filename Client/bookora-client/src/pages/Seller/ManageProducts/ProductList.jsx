import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import { 
  Search, 
  Plus, 
  Edit3, 
  Trash2, 
  Eye, 
  EyeOff, 
  AlertCircle, 
  AlertTriangle,
  Filter,
  CheckCircle2,
  Clock,
  BookOpen,
  RefreshCw,
  Loader2,
  ExternalLink,
  Info,
  X
} from 'lucide-react';

export default function ProductList({
  onNavigateToAddProduct,
  onEditProduct,
  onViewShop,
}) {
  const { user } = useAuth();
  const userId = user?.NguoiDungId;

  const [products, setProducts] = useState([]);
  const [shopId, setShopId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState(() => {
    try {
      const saved = localStorage.getItem('sellerProductFilter');
      if (saved) {
        localStorage.removeItem('sellerProductFilter');
        return saved;
      }
    } catch (e) {}
    return 'ALL';
  });
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const { showToast } = useToast();
  
  // Modal xem chi tiết lý do từ chối duyệt
  const [selectedRejectProduct, setSelectedRejectProduct] = useState(null);

  const loadProducts = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      // Backend tự giải mã JWT Token để lấy gian hàng và sản phẩm của chính Seller đang đăng nhập
      const shop = await sellerApi.getShop().catch(() => null);
      if (shop?.CuaHangId) {
        setShopId(shop.CuaHangId);
      }

      const data = await sellerApi.getProducts();
      const list = Array.isArray(data) ? data : (data?.data || data?.Data || data?.items || []);
      setProducts(list);
    } catch (err) {
      console.error('Lỗi khi tải danh sách truyện của shop:', err);
      if (showToast) {
        showToast(err.message || 'Không thể tải danh sách truyện của gian hàng', 'error');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, [userId]);

  // Ẩn / Mở bán truyện trên sàn
  const handleToggleStatus = async (product) => {
    const isCurrentlyActive = product.TrangThaiHoatDong !== false;
    const newStatus = isCurrentlyActive ? 0 : 1;
    setActionLoadingId(product.SanPhamId);

    try {
      await sellerApi.updateProduct(product.SanPhamId, {
        TrangThaiHoatDong: newStatus
      });
      showToast(`Đã ${newStatus === 1 ? 'mở bán' : 'tạm ẩn'} tựa truyện: ${product.TenSanPham}`);
      loadProducts(true);
    } catch (err) {
      showToast(`Không thể cập nhật trạng thái: ${err.message}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Xóa hoặc chuyển truyện sang trạng thái Ẩn
  const handleDeleteProduct = async (productId) => {
    setActionLoadingId(productId);
    try {
      await sellerApi.deleteProduct(productId);
      showToast('Đã xóa hoặc ẩn truyện khỏi gian hàng thành công', 'success');
      setDeleteConfirmId(null);
      loadProducts(true);
    } catch (err) {
      showToast(`Không thể xóa truyện: ${err.message}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);
  };

  // Lọc sản phẩm theo từ khóa và trạng thái
  const filteredProducts = products.filter((p) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = 
      (p.TenSanPham || '').toLowerCase().includes(term) ||
      (p.TenDanhMuc || '').toLowerCase().includes(term) ||
      (p.TacGia || '').toLowerCase().includes(term) ||
      String(p.SanPhamId).includes(term);

    let matchesStatus = true;
    if (statusFilter === 'DangBan') {
      matchesStatus = (p.TrangThai === 'Approved' || p.TrangThai === 'DaDuyet' || p.TrangThai === 'DangBan' || p.TrangThai === 'Pending' || p.TrangThai === 'ChoDuyet') && 
                      p.TrangThaiHoatDong !== false && p.TrangThai !== 'An' && p.TrangThai !== 'NgungKinhDoanh' && p.TrangThai !== 'DaXoa' && (p.SoLuongTon || 0) > 0;
    } else if (statusFilter === 'BiKhoa' || statusFilter === 'Rejected') {
      matchesStatus = p.TrangThai === 'Rejected' || p.TrangThai === 'TuChoi' || Boolean(p.LyDoTuChoi);
    } else if (statusFilter === 'Draft') {
      matchesStatus = p.TrangThai === 'Draft' || p.TrangThai === 'Nhap';
    } else if (statusFilter === 'SapHetHang' || statusFilter === 'lowStock') {
      matchesStatus = (p.SoLuongTon || 0) <= 20 && p.TrangThai !== 'NgungKinhDoanh' && p.TrangThai !== 'DaXoa';
    } else if (statusFilter === 'HetHang') {
      matchesStatus = (p.SoLuongTon || 0) <= 0 && p.TrangThai !== 'NgungKinhDoanh' && p.TrangThai !== 'DaXoa';
    } else if (statusFilter === 'TamAn') {
      matchesStatus = p.TrangThaiHoatDong === false || p.TrangThai === 'An' || p.TrangThai === 'NgungKinhDoanh' || p.TrangThai === 'DaXoa';
    }

    return matchesSearch && matchesStatus;
  });

  // Render Badge trạng thái phát hành & bán hàng (Phương án A)
  const getStatusBadge = (p) => {
    // 1. Bị khóa vi phạm bởi Admin
    if (p.TrangThai === 'Rejected' || p.TrangThai === 'TuChoi' || (p.LyDoTuChoi && p.LyDoTuChoi.trim().length > 0)) {
      return (
        <button
          type="button"
          onClick={() => setSelectedRejectProduct(p)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100 transition-colors cursor-pointer"
          title="Nhấn để xem lý do vi phạm từ Ban quản trị"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
          <span>Bị khóa vi phạm</span>
        </button>
      );
    }

    // 2. Bản nháp
    if (p.TrangThai === 'Draft' || p.TrangThai === 'Nhap') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 text-slate-600 border border-slate-300">
          <Clock className="w-3.5 h-3.5" />
          <span>Bản nháp</span>
        </span>
      );
    }

    // 4. Ngừng kinh doanh (Xóa mềm)
    if (p.TrangThai === 'NgungKinhDoanh' || p.TrangThai === 'DaXoa') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 text-slate-700 border border-slate-300">
          <EyeOff className="w-3.5 h-3.5 text-slate-500" />
          <span>Ngừng kinh doanh</span>
        </span>
      );
    }

    // 5. Tạm ẩn
    if (p.TrangThaiHoatDong === false || p.TrangThai === 'An') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 text-slate-600 border border-slate-200">
          <EyeOff className="w-3.5 h-3.5" />
          <span>Tạm ẩn</span>
        </span>
      );
    }

    // 5. Hết hàng
    if ((p.SoLuongTon || 0) <= 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
          <AlertCircle className="w-3.5 h-3.5" />
          <span>Hết hàng</span>
        </span>
      );
    }

    // 6. Đang bán trên sàn (Đã duyệt)
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-300">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Đang bán</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">Danh Sách Quản Lý Kho Truyện</h2>
          <p className="text-xs text-slate-500">
            Theo dõi trạng thái kiểm duyệt, quản lý giá bán, tồn kho, phân loại phiên bản và kích thước bưu kiện
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onViewShop && shopId && (
            <button
              type="button"
              onClick={() => onViewShop(shopId)}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-xs"
              title="Xem trang hồ sơ công khai của gian hàng trên sàn Bookora"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Xem Hồ Sơ Shop</span>
            </button>
          )}

          <button
            onClick={() => loadProducts(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : 'text-slate-500'}`} />
            <span>Làm Mới</span>
          </button>

          <button
            onClick={onNavigateToAddProduct}
            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Đăng Truyện Mới</span>
          </button>
        </div>
      </div>

      {/* Khối Card lớn duy nhất bọc Search, Filters và Bảng Dữ Liệu */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Khu vực Tìm kiếm & Bộ lọc (Tabs) */}
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm theo tên truyện, tác giả, thể loại, mã #SP..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          {/* Status Filters - Phương án A */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'DangBan', label: 'Đang bán' },
              { id: 'SapHetHang', label: 'Sắp hết hàng (≤20)' },
              { id: 'HetHang', label: 'Hết hàng' },
              { id: 'BiKhoa', label: 'Bị khóa / Vi phạm' },
              { id: 'TamAn', label: 'Tạm ẩn' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-blue-600 text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 bg-slate-50 border border-slate-200/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Product Table */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-2">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <p className="text-xs text-slate-500 font-medium">Đang tải danh sách tác phẩm từ máy chủ Bookora...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">Không tìm thấy tác phẩm nào phù hợp</p>
            <p className="text-xs text-slate-400">Hãy thử từ khóa khác hoặc nhấn "Đăng Truyện Mới" để thêm sản phẩm vào kho</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3.5 px-4">Tác Phẩm / Bìa</th>
                  <th className="py-3.5 px-4">Chất Lượng &amp; Phiên Bản</th>
                  <th className="py-3.5 px-4">Giá Bán</th>
                  <th className="py-3.5 px-4 text-center">Tồn Kho</th>
                  <th className="py-3.5 px-4 text-center">Đóng Gói (Ship)</th>
                  <th className="py-3.5 px-4 text-center">Trạng Thái</th>
                  <th className="py-3.5 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredProducts.map((p) => {
                  const alertThreshold = p.NguongCanhBao || 10;
                  const isLowStock = (p.SoLuongTon || 0) <= alertThreshold;

                  return (
                    <tr key={p.SanPhamId} className="hover:bg-slate-50/70 transition-colors">
                      {/* Product Name & Cover */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-16 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0 shadow-2xs">
                            <img
                              src={p.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=150'}
                              alt={p.TenSanPham}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div className="min-w-0 max-w-xs">
                            <span className="text-[10px] font-mono text-slate-400">#SP{p.SanPhamId}</span>
                            <p className="font-bold text-slate-900 truncate text-xs">{p.TenSanPham}</p>
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {p.NhaXuatBan || 'NXB Kim Đồng'} {p.SoTap ? `· Tập ${p.SoTap}` : ''} • {p.TacGia || 'Đang cập nhật'}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Tình trạng & Phiên bản của Shop */}
                      <td className="py-3.5 px-4">
                        <span className="inline-block bg-orange-100 text-orange-700 px-2 py-1 rounded-md text-xs font-semibold">
                          {p.TinhTrang || 'Mới 100% nguyên seal'}
                        </span>
                        <p className="text-slate-600 mt-1 font-medium text-[11px] truncate max-w-[170px]" title={p.PhienBan}>
                          {p.PhienBan || 'Bản thường'}
                        </p>
                      </td>

                      {/* Price */}
                      <td className="py-3.5 px-4">
                        <p className="font-bold font-mono text-slate-900">{formatCurrency(p.Gia)}</p>
                        {p.GiaKhuyenMai && p.GiaKhuyenMai < p.Gia && (
                          <p className="text-[10px] font-mono text-slate-400 line-through">
                            {formatCurrency(p.GiaKhuyenMai)}
                          </p>
                        )}
                      </td>

                      {/* Stock */}
                      <td className="py-3.5 px-4 text-center">
                        <span className={`inline-block font-mono font-bold px-2 py-0.5 rounded-md text-xs ${
                          (p.SoLuongTon || 0) === 0 ? 'bg-red-100 text-red-700 font-extrabold' :
                          isLowStock ? 'bg-amber-100 text-amber-800' :
                          'bg-emerald-50 text-emerald-700'
                        }`}>
                          {p.SoLuongTon ?? 0}
                        </span>
                        {isLowStock && (p.SoLuongTon || 0) > 0 && (
                          <span className="block text-[10px] text-amber-700 font-semibold mt-0.5">
                            Sắp hết hàng
                          </span>
                        )}
                      </td>

                      {/* Thông tin vận chuyển đóng gói */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="font-mono text-slate-700 font-semibold text-xs block">
                          {p.KhoiLuong || 250}g
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono block">
                          {p.KichThuoc || '20 x 14 x 3 cm'}
                        </span>
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 px-4 text-center">
                        {getStatusBadge(p)}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Toggle Active / Hide */}
                          <button
                            onClick={() => handleToggleStatus(p)}
                            disabled={actionLoadingId === p.SanPhamId}
                            title={p.TrangThaiHoatDong === false ? 'Mở bán lại' : 'Tạm ẩn khỏi gian hàng'}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            {p.TrangThaiHoatDong === false ? (
                              <Eye className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <EyeOff className="w-4 h-4" />
                            )}
                          </button>

                          {/* Edit: Mặc định text-slate-400, hover:text-blue-600 */}
                          <button
                            onClick={() => onEditProduct && onEditProduct(p)}
                            title="Chỉnh sửa thông tin truyện"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {/* Delete: Mặc định text-slate-400, hover:text-red-600 */}
                          <button
                            onClick={() => setDeleteConfirmId(p.SanPhamId)}
                            title="Xóa truyện"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL XEM CHI TIẾT LÝ DO KHÓA / VI PHẠM SẢN PHẨM */}
      {selectedRejectProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-2xs animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3 text-rose-600">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Chi Tiết Vi Phạm / Khóa Sản Phẩm</h3>
                  <span className="text-[11px] font-mono text-slate-400">#SP{selectedRejectProduct.SanPhamId}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedRejectProduct(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-800">{selectedRejectProduct.TenSanPham}</p>
              <p className="text-[11px] text-slate-500">Tác giả: {selectedRejectProduct.TacGia} · Gian hàng Shop</p>
            </div>

            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-1.5">
              <span className="text-xs font-bold text-rose-800 block">Lý do khóa từ Ban Quản Trị:</span>
              <p className="text-xs text-rose-900 leading-relaxed font-medium">
                {selectedRejectProduct.LyDoTuChoi || 'Nội dung hoặc thông tin xuất bản vi phạm quy định kiểm soát chất lượng của sàn Bookora.'}
              </p>
            </div>

            <p className="text-[11px] text-slate-500 italic">
              Bạn có thể nhấn nút "Chỉnh sửa ngay" để bổ sung hoặc điều chỉnh thông tin chính xác, sau đó bấm <strong>Lưu Thay Đổi</strong> để cập nhật lại sản phẩm.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedRejectProduct(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = selectedRejectProduct;
                  setSelectedRejectProduct(null);
                  if (onEditProduct) onEditProduct(p);
                }}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Chỉnh sửa ngay</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL XÁC NHẬN XÓA */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-2xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 border border-slate-200 space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Xác Nhận Xóa Tác Phẩm</h3>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Bạn có chắc chắn muốn xóa tác phẩm này khỏi gian hàng? Nếu truyện đã từng phát sinh đơn hàng, hệ thống sẽ tự động chuyển sang trạng thái Tạm Ẩn để bảo toàn dữ liệu lịch sử.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                onClick={() => handleDeleteProduct(deleteConfirmId)}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Đồng ý xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
