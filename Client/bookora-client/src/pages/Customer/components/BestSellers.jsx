import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  ShoppingCart,
  TrendingUp,
  ArrowRight,
  BookOpen,
  Building2,
  User,
  CheckCircle2,
  Zap,
  Loader2
} from 'lucide-react';
import { customerApi } from '../../../services/customerApi.js';
import { useCart } from '../../../contexts/CartContext.jsx';
import { getProductPath } from '../../../utils/slugUtils.js';
import ProductVariantModal from './ProductVariantModal.jsx';

export default function BestSellers({
  products = [],
  categories = [],
  onSelectProduct,
  onBuyNow,
  onViewAll
}) {
  const { addToCart } = useCart();
  const [serverCategories, setServerCategories] = useState(categories || []);
  const [internalProducts, setInternalProducts] = useState([]);
  const [activeTab, setActiveTab] = useState('all');
  const [categoryBooks, setCategoryBooks] = useState(null);
  const [loadingTab, setLoadingTab] = useState(false);
  const [selectedBookId, setSelectedBookId] = useState(null);
  const [addedToast, setAddedToast] = useState(false);
  const [variantModalProduct, setVariantModalProduct] = useState(null);
  const [showVariantModal, setShowVariantModal] = useState(false);

  const checkHasMultipleAttributes = (prodData) => {
    if (!prodData) return false;
    const rawVars = prodData.BienTheSanPhams || prodData.bienTheSanPhams || [];
    const validVars = rawVars.filter(
      (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
    );
    const g1Opts = [...new Set(validVars.map((v) => v.GiaTri1 || v.giaTri1).filter(Boolean))];
    const g2Opts = [...new Set(validVars.map((v) => v.GiaTri2 || v.giaTri2).filter(Boolean))];

    return validVars.length > 1 || g1Opts.length > 1 || g2Opts.length > 0;
  };

  // Nạp danh sách sách bán chạy thật nếu prop products chưa có
  useEffect(() => {
    if (!products || products.length === 0) {
      customerApi
        .getProducts({ sort: 'bestSeller', limit: 10 })
        .then((res) => {
          const list = Array.isArray(res) ? res : (res?.data || res?.Data || res?.items || []);
          setInternalProducts(list);
        })
        .catch((err) => {
          console.warn('[BestSellers] Lỗi nạp dữ liệu bán chạy thật:', err);
        });
    }
  }, [products]);

  // 1. Đồng bộ thể loại từ Server
  useEffect(() => {
    if (categories && categories.length > 0) {
      setServerCategories(categories);
    } else {
      customerApi
        .getCategories()
        .then((cats) => {
          if (Array.isArray(cats) && cats.length > 0) {
            setServerCategories(cats);
          }
        })
        .catch((err) => {
          console.error('Lỗi khi tải thể loại từ server cho Best Sellers:', err);
        });
    }
  }, [categories]);

  // 2. Danh sách tab thể loại (Nạp thật từ Server)
  const categoryTabs = useMemo(() => {
    const tabs = [{ id: 'all', name: 'Tất Cả Thể Loại' }];
    if (serverCategories && serverCategories.length > 0) {
      serverCategories.forEach((cat) => {
        tabs.push({
          id: String(cat.DanhMucId),
          name: cat.TenDanhMuc
        });
      });
    }
    return tabs;
  }, [serverCategories]);

  // Helper chuẩn hóa dữ liệu sách từ CSDL thật
  const mapProductToBook = (p) => {
    const curPrice = Number(p.GiaKhuyenMai || p.Gia || 0);
    const oPrice = Number(p.Gia || curPrice);
    const disc = oPrice > curPrice ? Math.round(((oPrice - curPrice) / oPrice) * 100) : 0;
    const sold = Number(p.SoLuongDaBan || 0);
    const soldNumStr = sold.toLocaleString('vi-VN');

    return {
      id: p.SanPhamId || p.id,
      title: p.TenSanPham || 'Truyện tranh',
      author: p.TacGia || 'Nhiều tác giả',
      publisher: p.NhaXuatBan || 'NXB Kim Đồng',
      categoryId: String(p.DanhMucId ?? ''),
      categoryName: p.TenDanhMuc || 'Manga',
      price: curPrice,
      oldPrice: oPrice,
      discount: disc,
      soldQuantity: soldNumStr,
      soldCount: sold,
      soldWeekText: `Đã bán ${soldNumStr} cuốn trong tuần qua`,
      description: p.MoTa || 'Tác phẩm truyện tranh kinh điển được đông đảo độc giả đón nhận và yêu thích nhất tại Bookora.',
      image: p.HinhAnhChinh || p.HinhAnh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',
      rawProduct: p
    };
  };

  // 3. Danh sách sách bán chạy hiển thị theo tab (Lọc soldCount > 0, không lấy dữ liệu ảo)
  const displayBooks = useMemo(() => {
    let source = [];
    const baseSource = (products && products.length > 0) ? products : internalProducts;

    if (activeTab === 'all') {
      source = baseSource;
    } else if (categoryBooks !== null) {
      source = categoryBooks;
    } else {
      source = (baseSource || []).filter((p) => String(p.DanhMucId) === String(activeTab));
    }

    return source
      .filter((p) => Number(p.SoLuongDaBan || 0) > 0)
      .slice(0, 6)
      .map(mapProductToBook);
  }, [products, internalProducts, categoryBooks, activeTab]);

  // Cuốn sách đang được chọn ở cột trái (Master-Detail)
  const selectedBook = useMemo(() => {
    if (!displayBooks || displayBooks.length === 0) return null;
    const found = displayBooks.find((b) => b.id === selectedBookId);
    return found || displayBooks[0];
  }, [displayBooks, selectedBookId]);

  useEffect(() => {
    if (displayBooks && displayBooks.length > 0) {
      if (!displayBooks.some((b) => b.id === selectedBookId)) {
        setSelectedBookId(displayBooks[0].id);
      }
    } else {
      setSelectedBookId(null);
    }
  }, [displayBooks, selectedBookId]);

  // 4. Xử lý chuyển tab thể loại từ Server
  const handleTabChange = async (tabId) => {
    setActiveTab(tabId);

    if (tabId === 'all') {
      setCategoryBooks(null);
      return;
    }

    try {
      setLoadingTab(true);
      const res = await customerApi.getProducts({
        sort: 'bestSeller',
        categoryId: tabId,
        limit: 10
      });
      const list = Array.isArray(res) ? res : (res?.data || res?.Data || res?.items || []);
      setCategoryBooks(list);
    } catch (err) {
      console.warn('Lỗi lấy sách theo thể loại từ server:', err);
      const local = (products || []).filter((p) => String(p.DanhMucId) === String(tabId));
      setCategoryBooks(local);
    } finally {
      setLoadingTab(false);
    }
  };

  const handleAddToCart = async () => {
    if (!selectedBook) return;
    let targetProduct = selectedBook.rawProduct || {
      SanPhamId: selectedBook.id,
      TenSanPham: selectedBook.title,
      Gia: selectedBook.price,
      GiaKhuyenMai: selectedBook.price,
      HinhAnhChinh: selectedBook.image
    };

    const rawVars = targetProduct.BienTheSanPhams || targetProduct.bienTheSanPhams;
    if (!Array.isArray(rawVars)) {
      try {
        const detailRes = await customerApi.getProductDetail(selectedBook.id);
        const detailData = detailRes?.data || detailRes?.Data || detailRes;
        if (detailData && (detailData.SanPhamId || detailData.id)) {
          targetProduct = detailData;
        }
      } catch (err) {}
    }

    if (checkHasMultipleAttributes(targetProduct)) {
      setVariantModalProduct(targetProduct);
      setShowVariantModal(true);
      return;
    }

    const validVars = (targetProduct.BienTheSanPhams || targetProduct.bienTheSanPhams || []).filter(
      (v) => v.TrangThai !== false && v.trangThai !== false && v.TrangThai !== 'KhongBan' && v.trangThai !== 'KhongBan'
    );
    if (validVars.length === 1) {
      const singleVar = validVars[0];
      if (addToCart) {
        await addToCart(selectedBook.id, 1, targetProduct, singleVar.BienTheId, {
          BienTheId: singleVar.BienTheId,
          Gia: singleVar.Gia,
          GiaKhuyenMai: singleVar.GiaKhuyenMai,
          HinhAnh: singleVar.HinhAnh || targetProduct.HinhAnhChinh,
          TenBienThe: singleVar.GiaTri1 || singleVar.giaTri1
        });
      }
      setAddedToast(true);
      setTimeout(() => setAddedToast(false), 2000);
      return;
    }

    if (addToCart) {
      await addToCart(selectedBook.id, 1, targetProduct);
    }
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2000);
  };

  const handleBuyNow = async () => {
    if (!selectedBook) return;
    let targetProduct = selectedBook.rawProduct || {
      SanPhamId: selectedBook.id,
      TenSanPham: selectedBook.title,
      Gia: selectedBook.price,
      GiaKhuyenMai: selectedBook.price,
      HinhAnhChinh: selectedBook.image
    };

    const rawVars = targetProduct.BienTheSanPhams || targetProduct.bienTheSanPhams;
    if (!Array.isArray(rawVars)) {
      try {
        const detailRes = await customerApi.getProductDetail(selectedBook.id);
        const detailData = detailRes?.data || detailRes?.Data || detailRes;
        if (detailData && (detailData.SanPhamId || detailData.id)) {
          targetProduct = detailData;
        }
      } catch (err) {}
    }

    if (checkHasMultipleAttributes(targetProduct)) {
      setVariantModalProduct(targetProduct);
      setShowVariantModal(true);
      return;
    }

    if (onBuyNow) {
      onBuyNow(targetProduct, 1);
    } else {
      handleAddToCart();
    }
  };

  return (
    // 4. Tinh chỉnh đồng bộ với Flash Sale: max-w-[1200px], rounded-xl, bg-white, shadow-sm
    <section className="w-full max-w-[1200px] mx-auto rounded-xl bg-white shadow-sm border border-slate-200/80 p-4 sm:p-5 space-y-4">
      
      {/* 1. HEADER & TABS */}
      <div className="space-y-3 pb-1 border-b border-slate-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Tiêu đề Best Sellers (Đã bỏ badge TOP BÁN CHẠY thừa ở tiêu đề) */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-red-600 via-rose-500 to-amber-500 flex items-center justify-center text-white shadow-xs shrink-0">
              <Flame className="w-4 h-4 sm:w-5 sm:h-5 fill-white animate-pulse" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight font-display">
                Best Sellers
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500">
                Các tác phẩm được bạn đọc đặt mua nhiều nhất tuần này theo thời gian thực
              </p>
            </div>
          </div>

          {/* Nút Xem tất cả */}
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1 self-start sm:self-auto group cursor-pointer transition-colors"
            >
              <span>Khám phá thêm</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}
        </div>

        {/* Thanh Menu thể loại: Có whitespace-nowrap overflow-x-auto không bị rớt dòng */}
        <div className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar whitespace-nowrap pt-1 border-b border-slate-100">
          {categoryTabs.map((cat) => {
            const isActive = activeTab === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleTabChange(cat.id)}
                className={`pb-2.5 text-xs sm:text-sm whitespace-nowrap transition-all cursor-pointer relative font-bold flex items-center gap-1.5 ${
                  isActive
                    ? 'text-red-600 font-extrabold'
                    : 'text-slate-500 hover:text-red-500 font-medium'
                }`}
              >
                <span>{cat.name}</span>
                {isActive && loadingTab && (
                  <Loader2 className="w-3 h-3 animate-spin text-red-500" />
                )}
                {/* Đường gạch chân đỏ khi active */}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-red-600 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. BỐ CỤC CHÍNH (GRID 2 CỘT: CỘT TRÁI 1/3, CỘT PHẢI 2/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

        {/* CỘT TRÁI (1/3): DANH SÁCH TOP 1-6 (Đã thu gọn padding p-2, thumbnail 40x56px, chỉ giữ badge Top 1-6, bỏ HOT DEALS) */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1 px-1">
            <span>Bảng Xếp Hạng Tuần</span>
          </div>

          <div className="space-y-1.5">
            {displayBooks.length === 0 ? (
              <div className="p-6 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400 space-y-2">
                <BookOpen className="w-6 h-6 mx-auto text-slate-300" />
                <p>Chưa có tác phẩm nào có lượt bán trong thể loại này.</p>
                <button
                  type="button"
                  onClick={() => handleTabChange('all')}
                  className="text-red-600 font-bold hover:underline cursor-pointer"
                >
                  Xem tất cả
                </button>
              </div>
            ) : (
              displayBooks.map((book, index) => {
                const rank = index + 1;
                const isSelected = selectedBook?.id === book.id;

                return (
                  <div
                    key={book.id}
                    onClick={() => setSelectedBookId(book.id)}
                    className={`relative p-2 rounded-xl transition-all duration-150 cursor-pointer flex items-center gap-2.5 border ${
                      isSelected
                        ? 'bg-rose-50/90 border-red-200 border-l-4 border-l-red-600 shadow-2xs'
                        : 'bg-white hover:bg-slate-50 border-slate-200/70 border-l-4 border-l-transparent'
                    }`}
                  >
                    {/* Số thứ tự: 1 - 6 */}
                    <div className="w-6 text-center shrink-0">
                      <span
                        className={`text-xl sm:text-2xl font-black font-display tracking-tight leading-none ${
                          rank === 1
                            ? 'text-red-600'
                            : rank === 2
                            ? 'text-orange-500'
                            : rank === 3
                            ? 'text-amber-500'
                            : 'text-slate-400'
                        }`}
                      >
                        {rank}
                      </span>
                    </div>

                    {/* Ảnh thu nhỏ nhỏ gọn chuẩn 40x56px */}
                    <div className="w-[40px] h-[56px] rounded-md overflow-hidden bg-[#FAFAFA] shrink-0 border border-slate-200/80 relative p-0.5 flex items-center justify-center">
                      <img
                        src={book.image}
                        alt={book.title}
                        className="w-full h-full object-contain"
                        loading="lazy"
                      />
                    </div>

                    {/* Thông tin: Giữ lại badge Top 1 - Top 6 */}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider bg-red-600 text-white leading-none">
                          Top {rank}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium truncate">
                          {book.categoryName}
                        </span>
                      </div>

                      <h4
                        className={`text-xs sm:text-[13px] font-bold truncate leading-tight transition-colors ${
                          isSelected ? 'text-red-700' : 'text-slate-800'
                        }`}
                        title={book.title}
                      >
                        {book.title}
                      </h4>

                      {/* Dòng chữ Đã bán */}
                      <div className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                        <TrendingUp className="w-3 h-3 text-red-500 shrink-0" />
                        <span className="truncate">Đã bán {book.soldQuantity} cuốn/tuần</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* CỘT PHẢI (2/3): KHUNG CHI TIẾT SẢN PHẨM (Đã bỏ viền bọc giá, nút h-10, chỉ giữ badge Thể loại, bỏ tag lặp lại) */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs">
          {selectedBook ? (
            <div className="space-y-4">
              
              {/* Phần trên: Bìa sách to + Thông tin chính */}
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start">
                
                {/* Ảnh bìa sách tỉ lệ 3/4 */}
                <Link
                  to={getProductPath(selectedBook.rawProduct || selectedBook, selectedBook.title)}
                  state={{ productId: selectedBook.id, product: selectedBook.rawProduct }}
                  onClick={() => onSelectProduct && onSelectProduct(selectedBook.id, selectedBook.rawProduct)}
                  className="w-full sm:w-44 md:w-48 aspect-[3/4] rounded-xl overflow-hidden bg-[#FAFAFA] p-2 border border-slate-200/90 shrink-0 relative group block cursor-pointer flex items-center justify-center"
                >
                  <img
                    src={selectedBook.image}
                    alt={selectedBook.title}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                  {selectedBook.discount > 0 && (
                    <div className="absolute top-2.5 left-2.5 bg-red-600 text-white font-black text-xs px-2 py-0.5 rounded shadow-2xs">
                      -{selectedBook.discount}%
                    </div>
                  )}
                </Link>

                {/* Tiêu đề, Tác giả, NXB, Giá tiền trên nền trắng, Nút Mua h-10 */}
                <div className="flex-1 space-y-3">
                  
                  {/* Badge Thể loại (Đã bỏ Bán Chạy Nhất Tuần) */}
                  <div className="space-y-1">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                      {selectedBook.categoryName}
                    </span>

                    {/* Tiêu đề sách */}
                    <Link
                      to={getProductPath(selectedBook.rawProduct || selectedBook, selectedBook.title)}
                      state={{ productId: selectedBook.id, product: selectedBook.rawProduct }}
                      onClick={() => onSelectProduct && onSelectProduct(selectedBook.id, selectedBook.rawProduct)}
                      className="block text-lg sm:text-xl font-black text-slate-900 tracking-tight leading-snug cursor-pointer hover:text-red-600 transition-colors no-underline pt-0.5"
                    >
                      {selectedBook.title}
                    </Link>

                    {/* Dòng Đã bán */}
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-red-600">
                      <TrendingUp className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      <span>{selectedBook.soldWeekText}</span>
                    </div>
                  </div>

                  {/* Tên Tác giả và NXB */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 py-2 border-y border-slate-100 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-600 truncate">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        Tác giả: <strong className="text-slate-800">{selectedBook.author}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 truncate">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        NXB: <strong className="text-slate-800">{selectedBook.publisher}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Giá tiền: Đặt chữ giá màu đỏ đậm trực tiếp trên nền trắng (đã bỏ khung viền bọc ngoài) */}
                  <div className="flex items-baseline gap-2.5 flex-wrap py-0.5">
                    <span className="text-2xl sm:text-3xl font-black text-red-600 tracking-tight font-display">
                      {selectedBook.price.toLocaleString('vi-VN')}đ
                    </span>
                    {selectedBook.oldPrice && selectedBook.oldPrice > selectedBook.price && (
                      <span className="text-sm text-slate-400 line-through font-semibold">
                        {selectedBook.oldPrice.toLocaleString('vi-VN')}đ
                      </span>
                    )}
                    {selectedBook.discount > 0 && (
                      <span className="px-2 py-0.5 rounded text-xs font-black bg-red-600 text-white shadow-2xs">
                        -{selectedBook.discount}%
                      </span>
                    )}
                  </div>

                  {/* 2 nút Thêm vào giỏ hàng và Mua ngay có chiều cao vừa phải (h-10) */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleAddToCart}
                      className="flex-1 h-10 px-4 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-xs sm:text-sm font-extrabold rounded-lg shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      title="Thêm sách này vào giỏ hàng"
                    >
                      <ShoppingCart className="w-4 h-4" />
                      <span>Thêm vào giỏ</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleBuyNow}
                      className="h-10 px-4 sm:px-5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs sm:text-sm font-extrabold rounded-lg shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                      title="Mua ngay lập tức"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      <span>Mua ngay</span>
                    </button>
                  </div>

                  {addedToast && (
                    <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200 text-xs font-bold flex items-center gap-1.5 animate-in fade-in duration-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Đã thêm vào giỏ hàng thành công!</span>
                    </div>
                  )}

                </div>
              </div>

              {/* Phần text Mô tả sản phẩm ở dưới (Đã bỏ các tags lặp lại thừa ở cuối) */}
              <div className="pt-3 border-t border-slate-100 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-800">
                  <BookOpen className="w-3.5 h-3.5 text-red-500" />
                  <span>Mô Tả Sản Phẩm</span>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed text-justify line-clamp-3">
                  {selectedBook.description}
                </p>
              </div>

            </div>
          ) : (
            <div className="py-16 text-center text-slate-400 space-y-2">
              <BookOpen className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-medium">Chưa có tác phẩm bán chạy nào trong thể loại này.</p>
              <p className="text-xs text-slate-400">Vui lòng chọn thể loại khác hoặc bấm xem tất cả.</p>
            </div>
          )}
        </div>

      </div>
      {/* POPUP CHỌN PHÂN LOẠI CHO TRUYỆN BEST SELLER CÓ TRÊN 1 THUỘC TÍNH */}
      <ProductVariantModal
        isOpen={showVariantModal}
        onClose={() => setShowVariantModal(false)}
        product={variantModalProduct}
        onAddToCartSuccess={() => {
          setAddedToast(true);
          setTimeout(() => setAddedToast(false), 2000);
        }}
        onBuyNow={onBuyNow}
      />
    </section>
  );
}
