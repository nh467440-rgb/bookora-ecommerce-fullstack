import React, { useState, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Layers,
  BookOpen,
  ArrowLeft,
  Search,
  Filter,
  CheckCircle2,
  ShoppingCart,
  Zap,
  Bell,
  Star,
  Store,
  Share2,
  Sparkles,
  SlidersHorizontal,
  ChevronRight,
  Info,
  Calendar,
  Building2,
  Tag,
  AlertCircle
} from 'lucide-react';
import { customerApi } from '../../../services/customerApi.js';
import { getProductPath } from '../../../utils/slugUtils.js';
import { useCart } from '../../../contexts/CartContext.jsx';
import { useAuth } from '../../../contexts/AuthContext.jsx';

export default function SeriesDetail({
  seriesId,
  onSelectProduct,
  onBuyNow,
  onViewShop,
  onBack
}) {
  const { seriesId: routeSeriesId } = useParams();
  const effectiveSeriesId = routeSeriesId || seriesId;
  const { addToCart, showToast } = useCart();
  const { user } = useAuth();

  const [series, setSeries] = useState(null);
  const [volumes, setVolumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Bộ lọc trong trang bộ truyện
  const [searchVol, setSearchVol] = useState('');
  const [selectedCondition, setSelectedCondition] = useState('all');
  const [selectedShop, setSelectedShop] = useState('all');
  const [sortBy, setSortBy] = useState('volumeAsc');
  const [isFollowingSeries, setIsFollowingSeries] = useState(false);
  const [addingVolId, setAddingVolId] = useState(null);

  // Tải thông tin bộ truyện và các tập
  useEffect(() => {
    let isMounted = true;
    async function fetchSeriesData() {
      if (!effectiveSeriesId) {
        setError('Không xác định được mã bộ truyện');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        let data = null;
        if (typeof effectiveSeriesId === 'number' || !isNaN(Number(effectiveSeriesId))) {
          data = await customerApi.getSeriesVolumes(Number(effectiveSeriesId));
        } else {
          data = await customerApi.getSeriesByName(effectiveSeriesId);
        }

        if (!isMounted) return;

        const seriesInfo = data?.Series || data?.series;
        const volumeList = data?.Volumes || data?.volumes || [];

        if (!seriesInfo) {
          setError('Không tìm thấy thông tin bộ truyện này');
          return;
        }

        setSeries(seriesInfo);
        setVolumes(volumeList);

        // Kiểm tra trạng thái theo dõi từ CSDL hoặc localStorage
        const sId = seriesInfo.BoTruyenId || seriesInfo.boTruyenId;
        const uId = user?.NguoiDungId || user?.userId;
        if (uId && sId) {
          customerApi.checkSeriesFollow(sId, uId)
            .then(res => {
              if (res && res.IsFollowing !== undefined) {
                setIsFollowingSeries(res.IsFollowing);
              }
            })
            .catch(() => {});
        } else {
          try {
            const raw = localStorage.getItem('bookora_followed_series');
            const list = (raw && raw !== 'undefined' && raw !== 'null') ? JSON.parse(raw) : [];
            setIsFollowingSeries(list.includes(sId));
          } catch {
            // ignore localStorage error
          }
        }
      } catch (err) {
        if (!isMounted) return;
        console.error('Lỗi tải dữ liệu bộ truyện:', err);
        setError(err.message || 'Không thể tải thông tin bộ truyện');
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchSeriesData();
    return () => {
      isMounted = false;
    };
  }, [effectiveSeriesId, user]);

  // Toggle theo dõi bộ truyện (Gửi lên Server lưu vào CSDL theo tài khoản)
  const handleToggleFollow = async () => {
    if (!series) return;
    const sId = series.BoTruyenId || series.boTruyenId;
    const sName = series.TenBo || series.tenBo;
    const uId = user?.NguoiDungId || user?.userId;

    if (!uId) {
      showToast('Vui lòng đăng nhập tài khoản để nhận thông báo chuông khi có tập mới!', 'info');
      return;
    }

    try {
      const res = await customerApi.toggleFollowSeries(sId, uId);
      const isNowFollowing = res?.IsFollowing ?? !isFollowingSeries;
      setIsFollowingSeries(isNowFollowing);
      showToast(isNowFollowing
        ? `Đã theo dõi "${sName}"! Bạn sẽ nhận được thông báo chuông ngay khi có tập mới.`
        : `Đã hủy theo dõi bộ truyện "${sName}".`
      );

      // Đồng bộ vào cache localStorage
      try {
        const raw = localStorage.getItem('bookora_followed_series');
        let list = (raw && raw !== 'undefined' && raw !== 'null') ? JSON.parse(raw) : [];
        if (isNowFollowing) {
          if (!list.includes(sId)) list.push(sId);
        } else {
          list = list.filter((id) => id !== sId);
        }
        localStorage.setItem('bookora_followed_series', JSON.stringify(list));
      } catch {}
    } catch (err) {
      showToast(err.message || 'Không thể cập nhật theo dõi bộ truyện', 'error');
    }
  };

  // Chia sẻ bộ truyện
  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      showToast('Đã sao chép liên kết bộ truyện vào bộ nhớ tạm!');
    }
  };

  // Thêm nhanh tập vào giỏ
  const handleAddToCart = async (vol, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const pId = vol.SanPhamId || vol.sanPhamId;
    setAddingVolId(pId);
    try {
      await addToCart(vol, 1);
      showToast(`Đã thêm "${vol.TenSanPham || vol.tenSanPham}" vào giỏ hàng!`);
    } catch (err) {
      showToast(err.message || 'Không thể thêm vào giỏ hàng', 'error');
    } finally {
      setTimeout(() => setAddingVolId(null), 400);
    }
  };

  // Danh sách các Shop có bán truyện trong bộ này (để làm dropdown lọc theo shop)
  const availableShops = useMemo(() => {
    const map = new Map();
    volumes.forEach((v) => {
      const cId = v.CuaHangId || v.cuaHangId;
      const cName = v.TenCuaHang || v.tenCuaHang || 'Gian Hàng Bookora';
      if (cId && !map.has(cId)) {
        map.set(cId, cName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [volumes]);

  // Thống kê giá dao động
  const priceStats = useMemo(() => {
    if (!volumes.length) return { min: 0, max: 0 };
    const prices = volumes
      .map((v) => v.GiaKhuyenMai ?? v.giaKhuyenMai ?? v.Gia ?? v.gia ?? 0)
      .filter((p) => p > 0);
    if (!prices.length) return { min: 0, max: 0 };
    return {
      min: Math.min(...prices),
      max: Math.max(...prices)
    };
  }, [volumes]);

  // Lọc và sắp xếp danh sách các tập
  const filteredVolumes = useMemo(() => {
    let result = [...volumes];

    // 1. Tìm theo từ khóa / số tập
    if (searchVol.trim()) {
      const kw = searchVol.trim().toLowerCase();
      result = result.filter((v) => {
        const name = (v.TenSanPham || v.tenSanPham || '').toLowerCase();
        const tap = String(v.SoTap || v.soTap || '');
        return name.includes(kw) || tap === kw || tap.includes(kw);
      });
    }

    // 2. Lọc theo tình trạng
    if (selectedCondition !== 'all') {
      result = result.filter((v) => {
        const cond = (v.TinhTrang || v.tinhTrang || '').toLowerCase();
        if (selectedCondition === 'new') {
          return cond.includes('mới') || cond.includes('seal') || cond.includes('100%');
        }
        if (selectedCondition === 'used') {
          return cond.includes('cũ') || cond.includes('sưu tầm') || cond.includes('90%') || cond.includes('95%');
        }
        return true;
      });
    }

    // 3. Lọc theo Shop
    if (selectedShop !== 'all') {
      result = result.filter((v) => {
        const cId = String(v.CuaHangId || v.cuaHangId || '');
        return cId === String(selectedShop);
      });
    }

    // 4. Sắp xếp
    result.sort((a, b) => {
      const tapA = a.SoTap ?? a.soTap ?? 99999;
      const tapB = b.SoTap ?? b.soTap ?? 99999;
      const priceA = a.GiaKhuyenMai ?? a.giaKhuyenMai ?? a.Gia ?? a.gia ?? 0;
      const priceB = b.GiaKhuyenMai ?? b.giaKhuyenMai ?? b.Gia ?? b.gia ?? 0;
      const soldA = a.SoLuongDaBan ?? a.soLuongDaBan ?? 0;
      const soldB = b.SoLuongDaBan ?? b.soLuongDaBan ?? 0;

      switch (sortBy) {
        case 'volumeAsc':
          return tapA - tapB;
        case 'volumeDesc':
          return tapB - tapA;
        case 'priceAsc':
          return priceA - priceB;
        case 'priceDesc':
          return priceB - priceA;
        case 'bestSeller':
          return soldB - soldA;
        default:
          return tapA - tapB;
      }
    });

    return result;
  }, [volumes, searchVol, selectedCondition, selectedShop, sortBy]);

  // Loading skeleton
  if (loading) {
    return (
      <div className="py-8 space-y-8 animate-pulse max-w-7xl mx-auto">
        <div className="h-6 w-48 bg-slate-200 rounded-lg" />
        <div className="bg-white rounded-3xl border border-slate-200 p-8 flex flex-col md:flex-row gap-8 items-center">
          <div className="w-48 h-64 bg-slate-200 rounded-2xl" />
          <div className="flex-1 space-y-4 w-full">
            <div className="h-8 w-2/3 bg-slate-200 rounded-lg" />
            <div className="h-4 w-1/3 bg-slate-200 rounded-lg" />
            <div className="h-20 w-full bg-slate-100 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
            <div key={i} className="h-72 bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
              <div className="h-44 bg-slate-100 rounded-xl" />
              <div className="h-4 bg-slate-200 rounded w-3/4" />
              <div className="h-4 bg-slate-200 rounded w-1/2" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Error state
  if (error || !series) {
    return (
      <div className="py-16 text-center max-w-md mx-auto space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto border border-rose-100">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-black text-slate-800">Không tìm thấy bộ truyện</h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          {error || 'Bộ truyện bạn tìm kiếm hiện không tồn tại hoặc đã bị tạm ẩn.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-all cursor-pointer shadow-md"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại sàn mua sắm
        </button>
      </div>
    );
  }

  const sTitle = series.TenBo || series.tenBo || 'Bộ Truyện Tranh';
  const sAuthor = series.TacGiaMacDinh || series.tacGiaMacDinh || 'Đang cập nhật';
  const sPublisher = series.NhaXuatBanMacDinh || series.nhaXuatBanMacDinh || 'NXB Kim Đồng';
  const sTotalExpected = series.TongSoTap || series.tongSoTap;
  const sStatus = series.TrangThaiPhatHanh || series.trangThaiPhatHanh || 'Đang phát hành';
  const sCover =
    series.HinhAnhDaiDien ||
    series.hinhAnhDaiDien ||
    volumes[0]?.HinhAnhChinh ||
    volumes[0]?.hinhAnhChinh ||
    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500';

  return (
    <div className="py-4 space-y-8 animate-in fade-in duration-200">
      {/* 1. BREADCRUMBS & NAVIGATION */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <button
            type="button"
            onClick={onBack}
            className="hover:text-orange-600 transition-colors font-medium cursor-pointer"
          >
            Trang chủ
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-400">Bộ truyện</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          <span className="font-bold text-slate-800 truncate max-w-xs">{sTitle}</span>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Quay lại
        </button>
      </div>

      {/* 2. HERO BANNER: THÔNG TIN TỔNG QUAN BỘ TRUYỆN */}
      <div className="relative bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl overflow-hidden border border-slate-800">
        {/* Glow ambient background */}
        <div className="absolute top-0 right-0 -mr-20 -mt-20 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-80 h-80 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row gap-6 sm:gap-8 items-center md:items-start">
          {/* Bìa đại diện bộ truyện */}
          <div className="relative shrink-0 group">
            <div className="w-40 sm:w-48 aspect-[3/4] rounded-2xl overflow-hidden shadow-2xl border-2 border-white/10 group-hover:border-orange-500/50 transition-all bg-slate-800">
              <img
                src={sCover}
                alt={sTitle}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/20 text-[10px] font-black uppercase text-amber-400 tracking-wider">
              Trọn Bộ Manga
            </div>
          </div>

          {/* Chi tiết bộ truyện */}
          <div className="flex-1 text-center md:text-left space-y-4">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Bộ Sưu Tập Chính Hãng
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-500/20 text-sky-400 border border-sky-500/30">
                {sStatus}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black font-display tracking-tight text-white">
              {sTitle}
            </h1>

            {/* Meta chips */}
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-y-2 gap-x-4 text-xs text-slate-300">
              <div className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-orange-400" />
                <span>Tác giả: <strong className="text-white">{sAuthor}</strong></span>
              </div>
              <span className="text-slate-600 hidden sm:inline">•</span>
              <div className="flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-sky-400" />
                <span>NXB: <strong className="text-white">{sPublisher}</strong></span>
              </div>
              {sTotalExpected && (
                <>
                  <span className="text-slate-600 hidden sm:inline">•</span>
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-emerald-400" />
                    <span>Dự kiến: <strong className="text-white">{sTotalExpected} tập</strong></span>
                  </div>
                </>
              )}
            </div>

            {/* Thẻ thống kê nhanh */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
                <div className="text-[11px] text-slate-400 font-medium">Số tập có sẵn</div>
                <div className="text-lg font-black text-white mt-0.5">
                  {volumes.length} <span className="text-xs font-normal text-slate-400">tập</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
                <div className="text-[11px] text-slate-400 font-medium">Khoảng giá</div>
                <div className="text-sm font-black text-amber-400 mt-1 truncate">
                  {priceStats.min > 0 ? (
                    `${priceStats.min.toLocaleString('vi-VN')}đ - ${priceStats.max.toLocaleString('vi-VN')}đ`
                  ) : (
                    'Đang cập nhật'
                  )}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
                <div className="text-[11px] text-slate-400 font-medium">Gian hàng bán</div>
                <div className="text-lg font-black text-white mt-0.5">
                  {availableShops.length || 1} <span className="text-xs font-normal text-slate-400">shop</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xs">
                <div className="text-[11px] text-slate-400 font-medium">Cam kết sàn</div>
                <div className="text-xs font-bold text-emerald-400 mt-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 100% Sách Thật
                </div>
              </div>
            </div>

            {/* Nút hành động chính */}
            <div className="pt-2 flex flex-wrap items-center justify-center md:justify-start gap-3">
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-all shadow-md cursor-pointer ${
                  isFollowingSeries
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-black'
                    : 'bg-white hover:bg-slate-100 text-slate-900'
                }`}
              >
                <Bell className="w-4 h-4" />
                {isFollowingSeries ? 'Đang theo dõi bộ truyện' : 'Theo dõi bộ truyện'}
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-white/10 hover:bg-white/15 text-white border border-white/20 transition-all cursor-pointer"
                title="Chia sẻ bộ truyện"
              >
                <Share2 className="w-4 h-4" /> Chia sẻ
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. TOOLBAR: TÌM KIẾM TẬP, LỌC TÌNH TRẠNG, LỌC SHOP & SẮP XẾP */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Ô tìm kiếm tập */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchVol}
              onChange={(e) => setSearchVol(e.target.value)}
              placeholder="Tìm theo số tập (VD: 1, 103) hoặc tên tập truyện..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl text-xs sm:text-sm bg-slate-50 border border-slate-200 focus:outline-none focus:border-orange-500 focus:bg-white transition-all text-slate-800 placeholder-slate-400"
            />
          </div>

          {/* Bộ điều khiển chọn lọc */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Lọc tình trạng */}
            <select
              value={selectedCondition}
              onChange={(e) => setSelectedCondition(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 focus:outline-none focus:border-orange-500 cursor-pointer"
            >
              <option value="all">Tất cả tình trạng</option>
              <option value="new">Mới 100% nguyên seal</option>
              <option value="used">Sách cũ sưu tầm (90% - 95%)</option>
            </select>

            {/* Lọc theo Shop */}
            {availableShops.length > 1 && (
              <select
                value={selectedShop}
                onChange={(e) => setSelectedShop(e.target.value)}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 focus:outline-none focus:border-orange-500 cursor-pointer max-w-[160px]"
              >
                <option value="all">Tất cả gian hàng</option>
                {availableShops.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name}
                  </option>
                ))}
              </select>
            )}

            {/* Sắp xếp tập */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 focus:outline-none focus:border-orange-500 cursor-pointer"
            >
              <option value="volumeAsc">Thứ tự: Tập 1 → Mới nhất</option>
              <option value="volumeDesc">Thứ tự: Mới nhất → Tập 1</option>
              <option value="priceAsc">Giá: Thấp đến cao</option>
              <option value="priceDesc">Giá: Cao đến thấp</option>
              <option value="bestSeller">Bán chạy nhất</option>
            </select>
          </div>
        </div>

        {/* Dòng tóm tắt kết quả lọc */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100 flex-wrap gap-2">
          <div className="flex items-center gap-1.5 font-medium">
            <Layers className="w-3.5 h-3.5 text-orange-500" />
            <span>
              Hiển thị <strong>{filteredVolumes.length}</strong> / {volumes.length} tập truyện trong bộ
            </span>
          </div>

          {(searchVol || selectedCondition !== 'all' || selectedShop !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchVol('');
                setSelectedCondition('all');
                setSelectedShop('all');
                setSortBy('volumeAsc');
              }}
              className="text-xs text-orange-600 hover:text-orange-700 font-bold underline cursor-pointer"
            >
              Đặt lại tất cả bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* 4. DANH SÁCH CÁC TẬP TRUYỆN TRONG BỘ (VOLUME GRID) */}
      {filteredVolumes.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-5">
          {filteredVolumes.map((vol) => {
            const pId = vol.SanPhamId || vol.sanPhamId;
            const pTitle = vol.TenSanPham || vol.tenSanPham;
            const pVolNum = vol.SoTap || vol.soTap;
            const pPrice = vol.GiaKhuyenMai ?? vol.giaKhuyenMai ?? vol.Gia ?? vol.gia ?? 0;
            const pOriginalPrice = vol.Gia ?? vol.gia ?? 0;
            const hasPromo = vol.GiaKhuyenMai && vol.GiaKhuyenMai < pOriginalPrice;
            const pImg =
              vol.HinhAnhChinh ||
              vol.hinhAnhChinh ||
              'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500';
            const pCondition = vol.TinhTrang || vol.tinhTrang || 'Mới 100%';
            const pStock = vol.SoLuongTon ?? vol.soLuongTon ?? 0;
            const isOutOfStock = pStock <= 0;
            const pShopName = vol.TenCuaHang || vol.tenCuaHang || 'Gian Hàng Bookora';
            const pShopId = vol.CuaHangId || vol.cuaHangId;
            const isAdding = addingVolId === pId;

            return (
              <Link
                key={pId}
                to={getProductPath(vol, pTitle)}
                state={{ productId: pId, product: vol }}
                onClick={() => onSelectProduct && onSelectProduct(pId, vol)}
                className="group bg-white rounded-2xl border border-slate-200/90 hover:border-orange-300 hover:shadow-xl transition-all duration-200 flex flex-col justify-between overflow-hidden cursor-pointer relative block no-underline text-inherit"
              >
                {/* Image & Badges */}
                <div className="relative aspect-[3/4] bg-slate-100 overflow-hidden">
                  <img
                    src={pImg}
                    alt={pTitle}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />

                  {/* Volume Badge */}
                  {pVolNum && (
                    <div className="absolute top-2 left-2 px-2.5 py-0.5 rounded-lg bg-orange-600 text-white font-black text-xs shadow-md">
                      #{pVolNum}
                    </div>
                  )}

                  {/* Condition Badge */}
                  <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/80 backdrop-blur-xs text-[10px] font-bold text-white shadow-2xs">
                    {pCondition}
                  </div>

                  {/* Out of Stock Overlay */}
                  {isOutOfStock && (
                    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center">
                      <span className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-black uppercase tracking-wider shadow-lg">
                        Tạm hết hàng
                      </span>
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                  <div className="space-y-1">
                    <h3
                      className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2 group-hover:text-orange-600 transition-colors"
                      title={pTitle}
                    >
                      {pTitle}
                    </h3>

                    {/* Shop info */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onViewShop && pShopId) onViewShop(pShopId);
                      }}
                      className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-emerald-700 transition-colors truncate"
                      title={`Xem gian hàng: ${pShopName}`}
                    >
                      <Store className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">{pShopName}</span>
                    </div>
                  </div>

                  {/* Pricing & Stock */}
                  <div className="pt-1 border-t border-slate-100 space-y-2">
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      <span className="text-sm sm:text-base font-black text-orange-600">
                        {Number(pPrice).toLocaleString('vi-VN')} đ
                      </span>
                      {hasPromo && (
                        <span className="text-[11px] text-slate-400 line-through">
                          {Number(pOriginalPrice).toLocaleString('vi-VN')} đ
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{isOutOfStock ? 'Hết hàng' : `Còn ${pStock} cuốn`}</span>
                      {vol.SoLuongDaBan ? <span>Đã bán: {vol.SoLuongDaBan}</span> : null}
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={isOutOfStock || isAdding}
                        onClick={(e) => handleAddToCart(vol, e)}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer border ${
                          isOutOfStock
                            ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                            : isAdding
                            ? 'bg-emerald-50 text-emerald-600 border-emerald-300'
                            : 'bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-200'
                        }`}
                        title="Thêm tập này vào giỏ hàng"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{isAdding ? 'Đã thêm' : 'Giỏ'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (onBuyNow) onBuyNow(vol, 1);
                        }}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs ${
                          isOutOfStock
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-orange-600 hover:bg-orange-700 text-white shadow-orange-600/20'
                        }`}
                        title="Mua ngay tập này"
                      >
                        <Zap className="w-3.5 h-3.5 fill-current" />
                        <span>Mua ngay</span>
                      </button>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        /* Empty Filter State */
        <div className="py-16 text-center bg-white rounded-3xl border border-slate-200/90 p-8 space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-500 flex items-center justify-center mx-auto border border-orange-100">
            <BookOpen className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-800">Không tìm thấy tập truyện phù hợp</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Không có tập nào khớp với từ khóa tìm kiếm hoặc điều kiện lọc hiện tại của bạn.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchVol('');
              setSelectedCondition('all');
              setSelectedShop('all');
              setSortBy('volumeAsc');
            }}
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
          >
            Xem toàn bộ {volumes.length} tập
          </button>
        </div>
      )}

      {/* 5. GỢI Ý MUA GỘP NHIỀU TẬP CHO TRỌN BỘ */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border border-orange-200/80 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
              Mẹo săn deal trọn bộ "{sTitle}"
            </h4>
            <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
              Thêm các tập còn thiếu vào giỏ hàng và áp dụng mã Freeship cùng Voucher Bookora ở bước thanh toán để tiết kiệm tối đa.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleFollow}
          className="shrink-0 px-4 py-2 rounded-xl bg-white hover:bg-orange-100 text-orange-800 border border-orange-300 text-xs font-bold transition-all cursor-pointer shadow-2xs flex items-center gap-1.5"
        >
          <Bell className="w-3.5 h-3.5" />
          {isFollowingSeries ? 'Đang nhận tin tập mới' : 'Nhận thông báo tập mới'}
        </button>
      </div>
    </div>
  );
}
