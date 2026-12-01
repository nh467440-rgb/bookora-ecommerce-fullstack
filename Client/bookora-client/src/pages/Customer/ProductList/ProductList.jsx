import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search,
  Filter,
  SlidersHorizontal,
  ChevronDown,
  X,
  BookOpen,
  ArrowUpDown,
  ShoppingBag,
  RotateCcw,
  Sparkles,
  Zap,
  Store,
  Star,
  MapPin,
  ChevronRight,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';
import { customerApi } from '../../../services/customerApi.js';
import ProductCard from '../components/ProductCard.jsx';
import { ProductGridSkeleton } from '../components/CustomerSkeleton.jsx';
import styles from './ProductList.module.css';

export default function ProductList({
  initialSearch = '',
  initialCategory = '',
  initialFilters = {},
  onSelectProduct,
  onBuyNow,
  onViewShop
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Khởi tạo bộ lọc từ URL SearchParams (đảm bảo F5 hoặc gửi link URL đều giữ nguyên)
  const queryQ = searchParams.get('q') || searchParams.get('search') || initialSearch || '';
  const queryCat = searchParams.get('category') || searchParams.get('categoryId') || initialCategory || '';
  const queryCondition = searchParams.get('condition') || searchParams.get('tinhTrang') || initialFilters?.tinhTrang || '';
  const queryMinPrice = searchParams.get('minPrice') || (initialFilters?.minPrice ? String(initialFilters.minPrice) : '');
  const queryMaxPrice = searchParams.get('maxPrice') || (initialFilters?.maxPrice ? String(initialFilters.maxPrice) : '');
  const queryFormat = searchParams.get('format') || searchParams.get('hinhThucBia') || initialFilters?.hinhThucBia || '';
  const queryAge = searchParams.get('age') || initialFilters?.age || '';
  const querySort = searchParams.get('sort') || searchParams.get('sortBy') || initialFilters?.sortBy || (queryQ ? 'relevance' : 'newest');
  const queryPromo = (searchParams.get('promo') === 'true' || searchParams.get('isPromo') === 'true') || Boolean(initialFilters?.isPromo);

  // Filters state
  const [search, setSearch] = useState(queryQ);
  const [selectedCat, setSelectedCat] = useState(queryCat);
  const [selectedCondition, setSelectedCondition] = useState(queryCondition);
  const [maxPriceSlider, setMaxPriceSlider] = useState(500000);
  const [usePriceFilter, setUsePriceFilter] = useState(false);
  const [minPriceInput, setMinPriceInput] = useState(queryMinPrice);
  const [maxPriceInput, setMaxPriceInput] = useState(queryMaxPrice);
  const [pricePreset, setPricePreset] = useState('');
  const [selectedAge, setSelectedAge] = useState(queryAge);
  const [selectedFormat, setSelectedFormat] = useState(queryFormat);
  const [onlyPromo, setOnlyPromo] = useState(queryPromo);
  const [sortBy, setSortBy] = useState(querySort);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Related Shops state (Tầng 1 - Shopee Style)
  const [relatedShops, setRelatedShops] = useState([]);
  const [loadingShops, setLoadingShops] = useState(false);
  const [showAllShopsModal, setShowAllShopsModal] = useState(false);
  const [suggestedKeyword, setSuggestedKeyword] = useState(null);

  // Pagination / Load more
  const [visibleCount, setVisibleCount] = useState(12);

  // Đồng bộ từ URL searchParams khi người dùng nhấn nút Back/Forward của trình duyệt
  useEffect(() => {
    const qParam = searchParams.get('q') || searchParams.get('search');
    if (qParam !== null && qParam !== undefined) setSearch(qParam);

    const catParam = searchParams.get('category') || searchParams.get('categoryId');
    if (catParam !== null && catParam !== undefined) setSelectedCat(catParam);

    const condParam = searchParams.get('condition') || searchParams.get('tinhTrang');
    if (condParam !== null && condParam !== undefined) setSelectedCondition(condParam);

    const formatParam = searchParams.get('format') || searchParams.get('hinhThucBia');
    if (formatParam !== null && formatParam !== undefined) setSelectedFormat(formatParam);

    const ageParam = searchParams.get('age');
    if (ageParam !== null && ageParam !== undefined) setSelectedAge(ageParam);

    const minParam = searchParams.get('minPrice');
    if (minParam !== null && minParam !== undefined) setMinPriceInput(minParam);

    const maxParam = searchParams.get('maxPrice');
    if (maxParam !== null && maxParam !== undefined) setMaxPriceInput(maxParam);

    const sortParam = searchParams.get('sort') || searchParams.get('sortBy');
    if (sortParam !== null && sortParam !== undefined) setSortBy(sortParam);

    const promoParam = searchParams.get('promo') || searchParams.get('isPromo');
    if (promoParam !== null && promoParam !== undefined) setOnlyPromo(promoParam === 'true');
  }, [searchParams]);

  // Phản ánh các thay đổi bộ lọc & tìm kiếm lên URL Query Parameters
  useEffect(() => {
    const params = {};
    if (search && search.trim()) params.q = search.trim();
    if (selectedCat) params.category = selectedCat;
    if (selectedCondition) params.condition = selectedCondition;
    if (selectedFormat) params.format = selectedFormat;
    if (selectedAge) params.age = selectedAge;
    if (minPriceInput) params.minPrice = minPriceInput;
    if (maxPriceInput) params.maxPrice = maxPriceInput;
    if (sortBy && sortBy !== 'newest') params.sort = sortBy;
    if (onlyPromo) params.promo = 'true';

    const currentObj = Object.fromEntries(searchParams.entries());
    const isDifferent = Object.keys(params).length !== Object.keys(currentObj).length ||
      Object.keys(params).some(k => params[k] !== currentObj[k]);

    if (isDifferent) {
      setSearchParams(params, { replace: true });
    }
  }, [
    search,
    selectedCat,
    selectedCondition,
    selectedFormat,
    selectedAge,
    minPriceInput,
    maxPriceInput,
    sortBy,
    onlyPromo
  ]);

  useEffect(() => {
    if (initialSearch !== undefined && initialSearch !== search) {
      setSearch(initialSearch);
      if (initialSearch && initialSearch.trim()) {
        setSortBy('relevance');
      }
    }
  }, [initialSearch]);

  useEffect(() => {
    if (initialCategory !== undefined && initialCategory !== selectedCat) {
      setSelectedCat(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    if (initialFilters) {
      if (initialFilters.tinhTrang !== undefined) setSelectedCondition(initialFilters.tinhTrang);
      if (initialFilters.hinhThucBia !== undefined) setSelectedFormat(initialFilters.hinhThucBia);
      if (initialFilters.age !== undefined) setSelectedAge(initialFilters.age);
      if (initialFilters.sortBy !== undefined) setSortBy(initialFilters.sortBy);
      if (initialFilters.minPrice !== undefined) setMinPriceInput(initialFilters.minPrice ? String(initialFilters.minPrice) : '');
      if (initialFilters.maxPrice !== undefined) setMaxPriceInput(initialFilters.maxPrice ? String(initialFilters.maxPrice) : '');
      if (initialFilters.categoryId !== undefined) setSelectedCat(initialFilters.categoryId);
      if (initialFilters.search !== undefined) setSearch(initialFilters.search);
      if (initialFilters.isPromo !== undefined) setOnlyPromo(Boolean(initialFilters.isPromo));
    }
  }, [initialFilters]);

  const fetchCategories = async () => {
    try {
      const data = await customerApi.getCategories();
      setCategories(data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRelatedShops = async (keyword) => {
    if (!keyword || !keyword.trim()) {
      setRelatedShops([]);
      return;
    }
    setLoadingShops(true);
    try {
      const data = await customerApi.getRelatedShops(keyword.trim());
      setRelatedShops(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Lỗi khi lấy gian hàng liên quan:', err);
      setRelatedShops([]);
    } finally {
      setLoadingShops(false);
    }
  };

  const fetchProducts = async () => {
    setLoading(true);
    try {
      let minPrice = minPriceInput ? Number(minPriceInput) : undefined;
      let maxPrice = maxPriceInput ? Number(maxPriceInput) : undefined;

      if (pricePreset === 'under50') {
        minPrice = undefined;
        maxPrice = 50000;
      } else if (pricePreset === '50to100') {
        minPrice = 50000;
        maxPrice = 100000;
      } else if (pricePreset === '100to200') {
        minPrice = 100000;
        maxPrice = 200000;
      } else if (pricePreset === 'above200') {
        minPrice = 200000;
        maxPrice = undefined;
      } else if (usePriceFilter) {
        maxPrice = maxPriceSlider;
      }

      const params = {
        search: search.trim() || undefined,
        categoryId: selectedCat || undefined,
        tinhTrang: selectedCondition || undefined,
        hinhThucBia: selectedFormat || undefined,
        minPrice,
        maxPrice,
        age: selectedAge || undefined,
        sort: sortBy,
        isPromo: onlyPromo ? 'true' : undefined,
      };

      let data = await customerApi.getProducts(params);
      
      // Nếu lọc Flash Sale mà backend trả về rỗng (hoặc chưa seed isPromo), lấy danh sách chung và lọc client-side
      if (onlyPromo && (!data || data.length === 0)) {
        const allProds = await customerApi.getProducts({ ...params, isPromo: undefined });
        if (allProds && Array.isArray(allProds)) {
          data = allProds.filter((p) => {
            const original = Number(p.Gia || 0);
            const promo = Number(p.GiaKhuyenMai || 0);
            const percent = Number(p.PhanTramGiam || p.GiamGia || 0);
            return (promo > 0 && promo < original) || percent > 0;
          });
        }
      }

      const rawList = Array.isArray(data) ? data : [];
      setProducts(rawList);

      // Cập nhật gợi ý sửa lỗi chính tả (Typo Tolerance)
      if (rawList.length > 0 && rawList[0].SuggestedKeyword) {
        setSuggestedKeyword(rawList[0].SuggestedKeyword);
      } else {
        setSuggestedKeyword(null);
      }

      setVisibleCount(12);
    } catch (err) {
      console.error(err);
      setSuggestedKeyword(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    if (search && search.trim()) {
      fetchRelatedShops(search.trim());
    } else {
      setRelatedShops([]);
    }
  }, [search]);

  useEffect(() => {
    fetchProducts();
  }, [
    search,
    selectedCat,
    selectedCondition,
    selectedFormat,
    pricePreset,
    minPriceInput,
    maxPriceInput,
    usePriceFilter ? maxPriceSlider : null,
    selectedAge,
    sortBy,
    onlyPromo
  ]);

  const handleResetFilters = () => {
    setSearch('');
    setSelectedCat('');
    setSelectedCondition('');
    setPricePreset('');
    setMinPriceInput('');
    setMaxPriceInput('');
    setUsePriceFilter(false);
    setMaxPriceSlider(500000);
    setSelectedAge('');
    setSelectedFormat('');
    setSortBy('newest');
    setOnlyPromo(false);
    setSuggestedKeyword(null);
    setSearchParams({}, { replace: true });
  };

  const handleSliderChange = (e) => {
    setPricePreset('');
    setUsePriceFilter(true);
    setMaxPriceSlider(Number(e.target.value));
  };

  const filteredProducts = useMemo(() => {
    let result = products;
    if (selectedFormat) {
      result = result.filter((p) => {
        const format = (p.HinhThuc || '').toLowerCase();
        const version = (p.PhienBan || '').toLowerCase();
        return format.includes(selectedFormat.toLowerCase()) || version.includes(selectedFormat.toLowerCase());
      });
    }
    if (onlyPromo) {
      result = result.filter((p) => {
        const original = Number(p.Gia || 0);
        const promo = Number(p.GiaKhuyenMai || 0);
        const percent = Number(p.PhanTramGiam || p.GiamGia || 0);
        return (promo > 0 && promo < original) || percent > 0;
      });
    }
    return result;
  }, [products, selectedFormat, onlyPromo]);

  return (
    <div className="space-y-6 pb-16">
      {/* Top Banner Flash Sale (chỉ hiện khi lọc Flash Sale) */}
      {onlyPromo && (
        <div className="bg-gradient-to-r from-rose-600 via-orange-500 to-amber-500 text-white rounded-2xl p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5 text-yellow-300 fill-yellow-300" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black">Flash Sale &amp; Giảm Giá Hot</h1>
              <p className="text-xs text-orange-100">Các tác phẩm đang được áp dụng mức giá ưu đãi đặc biệt</p>
            </div>
          </div>
        </div>
      )}

      {/* Mobile filter toggle button */}
      <div className="flex md:hidden items-center justify-between gap-3">
        <button
          onClick={() => setMobileFilterOpen(!mobileFilterOpen)}
          className="flex-1 py-2.5 px-4 bg-white border border-slate-200 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 text-slate-700 shadow-xs"
        >
          <Filter className="w-4 h-4 text-orange-500" />
          {mobileFilterOpen ? 'Ẩn bộ lọc' : 'Mở bộ lọc chi tiết'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
        {/* SIDEBAR FILTERS (U016) */}
        <aside
          className={`${
            mobileFilterOpen ? 'block' : 'hidden'
          } md:block bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-6`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-orange-500" /> Bộ Lọc Chi Tiết
            </h3>
            <button
              onClick={handleResetFilters}
              className="text-xs text-orange-600 hover:text-orange-700 font-bold flex items-center gap-1 hover:underline"
            >
              <RotateCcw className="w-3 h-3" /> Đặt lại
            </button>
          </div>

          {/* 1. Search keyword */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">Tìm kiếm từ khóa</label>
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tên truyện, tác giả..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>
          </div>

          {/* 2. Categories */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">Danh mục thể loại</label>
            <div className="space-y-1 max-h-44 overflow-y-auto pr-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCat('')}
                className={`w-full text-left px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                  selectedCat === ''
                    ? 'bg-orange-50 text-orange-600 font-bold'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Tất cả thể loại
              </button>
              {categories.map((c) => (
                <button
                  key={c.DanhMucId}
                  type="button"
                  onClick={() => setSelectedCat(String(c.DanhMucId))}
                  className={`w-full text-left px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    selectedCat === String(c.DanhMucId)
                      ? 'bg-orange-50 text-orange-600 font-bold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {c.TenDanhMuc}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Price Range Slider & Presets (U016) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Khoảng giá</label>
              {usePriceFilter && (
                <span className="text-xs font-bold text-orange-600">
                  Dưới {maxPriceSlider.toLocaleString()}đ
                </span>
              )}
            </div>

            {/* Slider */}
            <div className="space-y-1">
              <input
                type="range"
                min="20000"
                max="500000"
                step="10000"
                value={maxPriceSlider}
                onChange={handleSliderChange}
                className="w-full accent-orange-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>20.000đ</span>
                <span>250.000đ</span>
                <span>500.000đ+</span>
              </div>
            </div>

            {/* Presets */}
            <div className="space-y-1 text-xs text-slate-600 pt-1">
              {[
                { id: '', label: 'Tất cả mức giá' },
                { id: 'under50', label: 'Dưới 50.000đ' },
                { id: '50to100', label: '50.000đ - 100.000đ' },
                { id: '100to200', label: '100.000đ - 200.000đ' },
                { id: 'above200', label: 'Trên 200.000đ' },
              ].map((p) => (
                <label
                  key={p.id}
                  className="flex items-center gap-2 cursor-pointer hover:text-orange-600 p-1 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <input
                    type="radio"
                    name="priceRange"
                    checked={!usePriceFilter && pricePreset === p.id}
                    onChange={() => {
                      setUsePriceFilter(false);
                      setPricePreset(p.id);
                    }}
                    className="text-orange-500 focus:ring-orange-400"
                  />
                  <span>{p.label}</span>
                </label>
              ))}
            </div>

            {/* Tùy chỉnh Từ - Đến */}
            <div className="pt-2 border-t border-slate-100">
              <label className="text-[11px] font-bold text-slate-500 block mb-1">Tự nhập khoảng giá (đ):</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  placeholder="Từ"
                  value={minPriceInput}
                  onChange={(e) => {
                    setMinPriceInput(e.target.value);
                    setPricePreset('');
                    setUsePriceFilter(false);
                  }}
                  className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
                <span className="text-slate-400">-</span>
                <input
                  type="number"
                  placeholder="Đến"
                  value={maxPriceInput}
                  onChange={(e) => {
                    setMaxPriceInput(e.target.value);
                    setPricePreset('');
                    setUsePriceFilter(false);
                  }}
                  className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-orange-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Tình trạng sách (Marketplace) */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">Tình trạng sách</label>
            <div className="space-y-1 text-xs text-slate-600">
              {[
                { id: '', label: 'Tất cả tình trạng' },
                { id: 'Mới 100% nguyên seal', label: 'Mới 100% nguyên seal' },
                { id: 'Sách cũ sưu tầm 95%', label: 'Sách cũ sưu tầm 95%' },
                { id: 'Sách cũ 90%', label: 'Sách cũ 90%' },
              ].map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2 cursor-pointer hover:text-orange-600 p-1 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <input
                    type="radio"
                    name="bookCondition"
                    checked={selectedCondition === c.id}
                    onChange={() => setSelectedCondition(c.id)}
                    className="text-orange-500 focus:ring-orange-400"
                  />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 4. Format Filter (HinhThuc: Bìa mềm, Bìa cứng, Boxset) */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">Hình thức đóng gói</label>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {[
                { id: '', label: 'Tất cả' },
                { id: 'Bìa mềm', label: 'Bìa mềm' },
                { id: 'Bìa cứng', label: 'Bìa cứng' },
                { id: 'Boxset', label: 'Boxset' },
                { id: 'Đặc biệt', label: 'Bản đặc biệt' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFormat(f.id)}
                  className={`px-2.5 py-1.5 rounded-xl border text-center transition-all ${
                    selectedFormat === f.id
                      ? 'bg-orange-500 text-white border-orange-500 font-bold shadow-xs'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 5. Age Filter (DoTuoi) */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">Độ tuổi phù hợp</label>
            <div className="flex flex-wrap gap-1.5">
              {['', 'Mọi lứa tuổi', '12+', '13+', '15+', '16+', '17+', '18+'].map((age) => (
                <button
                  key={age}
                  type="button"
                  onClick={() => setSelectedAge(age)}
                  className={`text-xs px-2.5 py-1 rounded-xl border transition-all ${
                    selectedAge === age
                      ? 'bg-orange-500 text-white border-orange-500 font-bold shadow-xs'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {age || 'Tất cả'}
                </button>
              ))}
            </div>
          </div>

          {/* 6. Ưu Đãi & Khuyến Mãi (Flash Sale) */}
          <div className="pt-2 border-t border-slate-100">
            <label className="text-xs font-bold text-slate-700 block mb-1.5">Chương trình ưu đãi</label>
            <label className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer transition-all ${
              onlyPromo
                ? 'bg-rose-50 border-rose-300 text-rose-700 font-bold'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}>
              <input
                type="checkbox"
                checked={onlyPromo}
                onChange={(e) => setOnlyPromo(e.target.checked)}
                className="w-4 h-4 text-rose-600 rounded focus:ring-rose-500 accent-rose-600 cursor-pointer"
              />
              <span className="flex items-center gap-1.5 text-xs">
                <Zap className="w-3.5 h-3.5 text-rose-500 fill-current" />
                Chỉ hiện truyện đang giảm giá
              </span>
            </label>
          </div>
        </aside>

        {/* PRODUCT GRID MAIN AREA */}
        <main className="md:col-span-3 space-y-4">
          {/* ============================================================== */}
          {/* GỢI Ý TỪ KHÓA SỬA LỖI CHÍNH TẢ CHUẨN SHOPEE (TYPO TOLERANCE)    */}
          {/* ============================================================== */}
          {Boolean(suggestedKeyword && search && suggestedKeyword.toLowerCase() !== search.trim().toLowerCase()) && (
            <div className="bg-amber-50/90 border border-amber-200/90 text-amber-950 px-4 py-2.5 rounded-2xl text-xs flex items-center justify-between shadow-xs animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  Hiển thị kết quả cho{' '}
                  <button
                    type="button"
                    onClick={() => setSearch(suggestedKeyword)}
                    className="font-extrabold text-orange-600 hover:text-orange-700 hover:underline cursor-pointer"
                  >
                    "{suggestedKeyword}"
                  </button>
                  .
                  <span className="text-slate-500 ml-1.5 hidden sm:inline">
                    Thay vào đó, bạn muốn tìm:{' '}
                    <span className="italic text-slate-700 font-medium">"{search}"</span>?
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TẦNG 1: KHỐI SHOP LIÊN QUAN CHUẨN SHOPEE                      */}
          {/* Lưu ý: CHỈ HIỂN THỊ KHI CÓ TỪ KHÓA TÌM KIẾM (search có giá trị) */}
          {/* KHI XEM TẤT CẢ SẢN PHẨM HOẶC KHÔNG TÌM KIẾM: HOÀN TOÀN ẨN      */}
          {/* ============================================================== */}
          {Boolean(search && search.trim() && relatedShops.length > 0) && (
            <section className="bg-white rounded-2xl border border-orange-200 shadow-xs p-4 overflow-hidden relative transition-all">
              {/* Header Tầng 1 */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-orange-100 text-orange-600">
                    <Store className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-xs sm:text-sm font-extrabold text-slate-800">
                      Gian Hàng Liên Quan Đến <span className="text-orange-600">"{search.trim()}"</span>
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Nhà bán hàng chính hãng và uy tín có sẵn tác phẩm bạn đang tìm kiếm
                    </p>
                  </div>
                </div>

                {relatedShops.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowAllShopsModal(true)}
                    className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-0.5 hover:underline cursor-pointer"
                  >
                    Xem tất cả ({relatedShops.length}) <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Thẻ Shop Nổi Bật Nhất */}
              {(() => {
                const topShop = relatedShops[0];
                return (
                  <div className="flex flex-col lg:flex-row gap-4 lg:items-center">
                    {/* Cột trái: Thông tin Shop */}
                    <div className="lg:w-72 shrink-0 p-3.5 rounded-xl bg-gradient-to-br from-orange-50/70 via-amber-50/40 to-white border border-orange-100/90 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-3 mb-2.5">
                          <div className="relative">
                            {topShop.Logo ? (
                              <img
                                src={topShop.Logo}
                                alt={topShop.TenCuaHang}
                                className="w-12 h-12 rounded-full object-cover border border-orange-200 shadow-xs"
                                onError={(e) => {
                                  e.target.style.display = 'none';
                                  if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                                }}
                              />
                            ) : null}
                            <div
                              className={`w-12 h-12 rounded-full bg-orange-500 text-white font-black text-sm flex items-center justify-center shadow-xs ${
                                topShop.Logo ? 'hidden' : 'flex'
                              }`}
                            >
                              {(topShop.TenCuaHang || 'B')[0].toUpperCase()}
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <h3
                              onClick={() => onViewShop?.(topShop.CuaHangId)}
                              className="font-bold text-xs sm:text-sm text-slate-800 hover:text-orange-600 cursor-pointer truncate transition-colors"
                              title={topShop.TenCuaHang}
                            >
                              {topShop.TenCuaHang}
                            </h3>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                              <span className="flex items-center gap-0.5 font-bold">
                                <Star className={`w-3 h-3 ${topShop.TongDanhGia > 0 ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-300'}`} />
                                <span className={topShop.TongDanhGia > 0 ? 'text-amber-500' : 'text-slate-400'}>
                                  {topShop.TongDanhGia > 0 ? Number(topShop.DiemDanhGia || 0).toFixed(1) : '0.0'}
                                </span>
                              </span>
                              <span className="text-slate-300">•</span>
                              <span className="truncate flex items-center gap-0.5 text-slate-400">
                                <MapPin className="w-3 h-3 shrink-0" />
                                {topShop.TinhThanh || 'Toàn quốc'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Thông số dữ liệu thật 100% từ CSDL */}
                        <div className="grid grid-cols-2 gap-2 text-[11px] py-2 border-y border-orange-100/70 text-slate-600 mb-3">
                          <div>
                            <span className="text-slate-400 block text-[10px]">Sản phẩm</span>
                            <span className="font-bold text-slate-800">{topShop.TongSanPham || 0}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px]">Đã bán</span>
                            <span className="font-bold text-slate-800">{topShop.TongDaBan || 0} cuốn</span>
                          </div>
                        </div>
                      </div>

                      {/* Nút Vào Gian Hàng */}
                      <button
                        type="button"
                        onClick={() => onViewShop?.(topShop.CuaHangId)}
                        className="w-full py-2 px-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm shadow-orange-500/20 transition-all hover:shadow cursor-pointer"
                      >
                        <Store className="w-3.5 h-3.5" />
                        <span>Vào Gian Hàng</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Cột phải: 3-4 Sản phẩm thật của Shop khớp từ khóa */}
                    <div className="flex-1 min-w-0">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {(topShop.TopProducts || []).slice(0, 4).map((p) => {
                          const price = Number(p.GiaKhuyenMai || p.Gia || 0);
                          const originalPrice = Number(p.Gia || 0);
                          const hasDiscount = p.GiaKhuyenMai && p.GiaKhuyenMai < p.Gia;

                          return (
                            <div
                              key={p.SanPhamId}
                              onClick={() => onSelectProduct?.(p)}
                              className="group bg-slate-50 hover:bg-white rounded-xl border border-slate-200/80 hover:border-orange-300 p-2 cursor-pointer transition-all hover:shadow-xs flex flex-col justify-between"
                            >
                              <div>
                                <div className="aspect-[3/4] w-full rounded-lg bg-white overflow-hidden mb-1.5 flex items-center justify-center border border-slate-100">
                                  <img
                                    src={p.HinhAnhChinh}
                                    alt={p.TenSanPham}
                                    className="w-full h-full object-contain p-1 group-hover:scale-105 transition-transform duration-300"
                                    loading="lazy"
                                  />
                                </div>
                                <h4
                                  className="text-[11px] font-medium text-slate-700 line-clamp-1 group-hover:text-orange-600 transition-colors"
                                  title={p.TenSanPham}
                                >
                                  {p.TenSanPham}
                                </h4>
                              </div>

                              <div className="mt-1">
                                <div className="text-xs font-bold text-rose-600">
                                  {price.toLocaleString()}đ
                                </div>
                                {hasDiscount && (
                                  <div className="text-[10px] text-slate-400 line-through">
                                    {originalPrice.toLocaleString()}đ
                                  </div>
                                )}
                                {p.SoLuongDaBan > 0 && (
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    Đã bán {p.SoLuongDaBan}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </section>
          )}

          {/* ============================================================== */}
          {/* TẦNG 2: THANH SẮP XẾP CHUẨN SHOPEE & KẾT QUẢ SẢN PHẨM          */}
          {/* ============================================================== */}
          <div className="bg-white p-3 sm:px-4 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            {/* Thanh công cụ sắp xếp Shopee */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-bold mr-1 flex items-center gap-1">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" /> Sắp xếp:
              </span>

              {/* Nút "Liên quan" (ưu tiên mặc định khi có từ khóa tìm kiếm) */}
              {Boolean(search && search.trim()) && (
                <button
                  type="button"
                  onClick={() => setSortBy('relevance')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all text-xs cursor-pointer ${
                    sortBy === 'relevance'
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Liên quan
                </button>
              )}

              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all text-xs cursor-pointer ${
                  sortBy === 'newest'
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                Mới nhất
              </button>

              <button
                type="button"
                onClick={() => setSortBy('bestSeller')}
                className={`px-3 py-1.5 rounded-xl font-bold transition-all text-xs cursor-pointer ${
                  sortBy === 'bestSeller'
                    ? 'bg-orange-500 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                Bán chạy
              </button>

              {/* Dropdown sắp xếp Giá */}
              <div className="relative inline-block">
                <select
                  value={sortBy === 'priceAsc' || sortBy === 'priceDesc' ? sortBy : ''}
                  onChange={(e) => {
                    if (e.target.value) setSortBy(e.target.value);
                  }}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs border appearance-none pr-7 cursor-pointer transition-all ${
                    sortBy === 'priceAsc' || sortBy === 'priceDesc'
                      ? 'bg-orange-50 text-orange-600 border-orange-300'
                      : 'bg-slate-100 border-transparent text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <option value="" disabled hidden>
                    Giá ▾
                  </option>
                  <option value="priceAsc">Giá: Thấp đến Cao</option>
                  <option value="priceDesc">Giá: Cao đến Thấp</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* Thông tin số lượng kết quả */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 sm:justify-end">
              <span>
                Tìm thấy <span className="text-orange-600 font-bold">{filteredProducts.length}</span> tác phẩm
                {search && <span> cho "{search}"</span>}
                {selectedFormat && <span className="text-slate-400"> • {selectedFormat}</span>}
              </span>

              {/* Tag lọc Flash Sale */}
              {onlyPromo && (
                <button
                  type="button"
                  onClick={() => setOnlyPromo(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 transition-colors cursor-pointer"
                  title="Nhấn để bỏ lọc giảm giá và xem toàn bộ kho truyện"
                >
                  <Zap className="w-3 h-3 fill-rose-500 text-rose-500" />
                  <span>Flash Sale</span>
                  <X className="w-3 h-3 ml-0.5" />
                </button>
              )}
            </div>
          </div>

          {/* Product Grid / Skeleton / Empty State */}
          {loading ? (
            <ProductGridSkeleton count={6} />
          ) : filteredProducts.length === 0 ? (
            /* EMPTY STATE */
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
              <div className="w-16 h-16 bg-orange-50 text-orange-500 rounded-3xl flex items-center justify-center mx-auto shadow-inner">
                <BookOpen className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-800">
                  Không tìm thấy truyện nào phù hợp
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Hãy thử tìm kiếm với từ khóa khác hoặc điều chỉnh lại các tiêu chí khoảng giá, thể loại, hình thức bìa.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/20 transition-all inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Đặt lại bộ lọc & Xem tất cả
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
                {filteredProducts.slice(0, visibleCount).map((p) => (
                  <ProductCard
                    key={p.SanPhamId}
                    product={p}
                    onSelectProduct={onSelectProduct}
                    onBuyNow={onBuyNow}
                  />
                ))}
              </div>

              {/* Load More Button */}
              {visibleCount < filteredProducts.length && (
                <div className="pt-6 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + 12)}
                    className="px-6 py-2.5 bg-white border border-slate-200 hover:border-orange-300 text-slate-700 hover:text-orange-600 rounded-2xl text-xs font-bold shadow-xs hover:shadow-md transition-all inline-flex items-center gap-2"
                  >
                    Xem thêm truyện ({filteredProducts.length - visibleCount} cuốn còn lại)
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* ============================================================== */}
      {/* MODAL XEM TOÀN BỘ GIAN HÀNG LIÊN QUAN                         */}
      {/* ============================================================== */}
      {showAllShopsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Store className="w-5 h-5 text-orange-500" />
                <h3 className="font-extrabold text-sm sm:text-base text-slate-800">
                  Gian Hàng Khớp Với "{search.trim()}" ({relatedShops.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllShopsModal(false)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1 no-scrollbar">
              {relatedShops.map((shop) => (
                <div
                  key={shop.CuaHangId}
                  className="p-3.5 rounded-2xl border border-slate-200/80 hover:border-orange-300 hover:shadow-xs transition-all flex items-center justify-between gap-3 bg-slate-50/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-full overflow-hidden bg-orange-100 shrink-0 border border-orange-200 flex items-center justify-center">
                      {shop.Logo ? (
                        <img
                          src={shop.Logo}
                          alt={shop.TenCuaHang}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.target.style.display = 'none';
                            if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                          }}
                        />
                      ) : null}
                      <div
                        className={`w-full h-full flex items-center justify-center font-bold text-orange-600 ${
                          shop.Logo ? 'hidden' : 'flex'
                        }`}
                      >
                        {(shop.TenCuaHang || 'B')[0]}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-xs sm:text-sm text-slate-800 truncate">
                        {shop.TenCuaHang}
                      </h4>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span className="flex items-center gap-0.5 font-bold">
                          <Star className={`w-3 h-3 ${shop.TongDanhGia > 0 ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-300'}`} />
                          <span className={shop.TongDanhGia > 0 ? 'text-amber-500' : 'text-slate-400'}>
                            {shop.TongDanhGia > 0 ? Number(shop.DiemDanhGia || 0).toFixed(1) : '0.0'}
                          </span>
                        </span>
                        <span>•</span>
                        <span>{shop.TongSanPham} sản phẩm</span>
                        <span>•</span>
                        <span>Đã bán {shop.TongDaBan}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        <span>{shop.TinhThanh || 'Toàn quốc'}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowAllShopsModal(false);
                      onViewShop?.(shop.CuaHangId);
                    }}
                    className="shrink-0 px-3.5 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs shadow-xs transition-all cursor-pointer"
                  >
                    Vào Shop
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
