import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  Store, 
  MapPin, 
  Phone, 
  Calendar, 
  Star, 
  Package, 
  CheckCircle2, 
  Search, 
  ChevronLeft, 
  Loader2, 
  BookOpen, 
  MessageCircle,
  Clock,
  Sparkles,
  TicketPercent,
  Copy,
  Check,
  ArrowRight,
  X,
  Layers,
  ChevronRight
} from 'lucide-react';
import sellerApi from '../../../services/sellerApi.js';
import { customerApi } from '../../../services/customerApi.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useShopChat } from '../../../contexts/ShopChatContext.jsx';
import { useCart } from '../../../contexts/CartContext.jsx';
import ProductCard from '../components/ProductCard.jsx';

// =========================================================================
// CÁC HÀM HELPER TÌM KIẾM THÔNG MINH SHOPEE (TOKEN, DIACRITICS, FUZZY, TYPO)
// =========================================================================

// Loại bỏ dấu tiếng Việt để tìm kiếm mờ không dấu
function removeDiacritics(text) {
  if (!text) return '';
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

// Khử ký tự lặp thừa (ví dụ: "connan" -> "conan", "narutto" -> "naruto")
function collapseRepeatedChars(s) {
  if (!s) return '';
  let res = '';
  let prev = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== prev) {
      res += c;
      prev = c;
    }
  }
  return res;
}

// Khoảng cách chỉnh sửa Damerau-Levenshtein
function damerauLevenshteinDistance(s, t) {
  if (!s) return t ? t.length : 0;
  if (!t) return s.length;
  const n = s.length;
  const m = t.length;
  const d = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));

  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[n][m];
}

// Kiểm tra khớp từ khóa kèm Typo Tolerance (Fuzzy)
function isTokenMatchWithTypo(token, targetText) {
  if (!token || !targetText) return { isMatch: false, isExact: false, matchedWord: null };
  const cleanToken = token.trim().toLowerCase();
  const cleanTarget = targetText.trim().toLowerCase();

  // 1. Khớp chính xác
  if (cleanTarget.includes(cleanToken)) {
    return { isMatch: true, isExact: true, matchedWord: cleanToken };
  }

  // 2. Khử ký tự lặp thừa
  const collapsedToken = collapseRepeatedChars(cleanToken);
  if (collapsedToken !== cleanToken && cleanTarget.includes(collapsedToken)) {
    return { isMatch: true, isExact: false, matchedWord: collapsedToken };
  }

  // 3. Khoảng cách Levenshtein (chỉ áp dụng cho từ >= 4 ký tự)
  if (cleanToken.length < 4) {
    return { isMatch: false, isExact: false, matchedWord: null };
  }

  const targetWords = cleanTarget.split(/[\s,.\-_:;!?()]+/);
  for (const word of targetWords) {
    if (!word || word.length < 3) continue;

    const distDirect = damerauLevenshteinDistance(cleanToken, word);
    const maxAllowedDirect = cleanToken.length <= 6 ? 1 : 2;
    if (distDirect <= maxAllowedDirect) {
      return { isMatch: true, isExact: false, matchedWord: word };
    }

    if (collapsedToken !== cleanToken) {
      const distCollapsed = damerauLevenshteinDistance(collapsedToken, word);
      if (distCollapsed <= maxAllowedDirect) {
        return { isMatch: true, isExact: false, matchedWord: word };
      }
    }
  }

  return { isMatch: false, isExact: false, matchedWord: null };
}

// Tách từ khóa và nhận diện số tập (Volume)
function parseSearchKeyword(raw) {
  if (!raw) return { tokens: [], targetVolume: null, cleanKeyword: '' };
  const cleanKeyword = removeDiacritics(raw.trim().toLowerCase());
  let targetVolume = null;

  // Regex bắt số tập: tap 1, vol 1, t1, #1
  const volMatch = cleanKeyword.match(/(?:tap|vol|volume|t|#)\s*(\d+)/i);
  if (volMatch) {
    targetVolume = parseInt(volMatch[1], 10);
  }

  // Tách các từ
  const tokens = cleanKeyword
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !['tap', 'vol', 'volume', 't'].includes(t));

  return { tokens, targetVolume, cleanKeyword };
}

// Kiểm tra 1 sản phẩm có khớp tìm kiếm hay không
function matchesProduct(product, tokens, targetVolume, cleanKeyword) {
  const tenUn = removeDiacritics((product.TenSanPham || '').toLowerCase());
  const tacGiaUn = removeDiacritics((product.TacGia || '').toLowerCase());
  const nxbUn = removeDiacritics((product.NhaXuatBan || '').toLowerCase());
  const tenBoUn = removeDiacritics((product.TenBo || product.BoTruyen?.TenBo || '').toLowerCase());
  const comboText = `${tenUn} ${tacGiaUn} ${nxbUn} ${tenBoUn}`;

  // Kiểm tra số tập nếu người dùng tìm số tập cụ thể
  if (targetVolume !== null && product.SoTap !== undefined && product.SoTap !== null) {
    if (Number(product.SoTap) !== targetVolume) {
      const volInName = new RegExp(`(?:tap|t|#|vol|volume|\\s)${targetVolume}(?:\\s|$)`, 'i');
      if (!volInName.test(tenUn)) {
        return { isMatch: false, allExact: false, suggestedKeyword: null };
      }
    }
  }

  if (tokens.length === 0) {
    return { isMatch: true, allExact: true, suggestedKeyword: null };
  }

  let allMatch = true;
  let allExact = true;
  let suggested = null;

  for (const token of tokens) {
    const res = isTokenMatchWithTypo(token, comboText);
    if (!res.isMatch) {
      allMatch = false;
      break;
    }
    if (!res.isExact) {
      allExact = false;
      if (res.matchedWord && !suggested) {
        suggested = res.matchedWord;
      }
    }
  }

  if (allMatch) {
    return { isMatch: true, allExact, suggestedKeyword: suggested };
  }

  // Thử khớp cả cụm cleanKeyword
  const fullRes = isTokenMatchWithTypo(cleanKeyword, comboText);
  if (fullRes.isMatch) {
    return { isMatch: true, allExact: fullRes.isExact, suggestedKeyword: fullRes.matchedWord };
  }

  return { isMatch: false, allExact: false, suggestedKeyword: null };
}

// Tính điểm liên quan (Relevance Score)
function calculateRelevance(product, tokens, targetVolume, cleanKeyword) {
  let score = 0;
  const tenUn = removeDiacritics((product.TenSanPham || '').toLowerCase());
  const tacGiaUn = removeDiacritics((product.TacGia || '').toLowerCase());
  const tenBoUn = removeDiacritics((product.TenBo || product.BoTruyen?.TenBo || '').toLowerCase());

  if (tenUn.includes(cleanKeyword)) score += 100;
  else if (tenBoUn.includes(cleanKeyword)) score += 80;

  if (targetVolume !== null && Number(product.SoTap) === targetVolume) {
    score += 60;
  }

  for (const token of tokens) {
    if (tenUn.includes(token)) score += 30;
    if (tenBoUn.includes(token)) score += 20;
    if (tacGiaUn.includes(token)) score += 15;
  }

  // Cộng thêm số lượng đã bán
  score += Math.min((product.SoLuongDaBan || 0) * 0.1, 20);
  return score;
}

// =========================================================================
// MAIN COMPONENT: SHOP PROFILE
// =========================================================================

export default function ShopProfile({ 
  shopId = 1, 
  onSelectProduct, 
  onBack, 
  onBuyNow 
}) {
  const { shopId: routeShopId } = useParams();
  const effectiveShopId = routeShopId || shopId;
  const { user } = useAuth();
  const { showToast } = useCart();
  const { openChatWithShop } = useShopChat();
  const [data, setData] = useState(null);
  const [shopVouchers, setShopVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');
  const [copiedCode, setCopiedCode] = useState(null);

  // States tìm kiếm thông minh và dropdown gợi ý (giống thanh tìm kiếm Header)
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [suggestions, setSuggestions] = useState({ suggestedKeyword: null, series: [], products: [] });
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const searchContainerRef = useRef(null);

  // Lưu trữ mã giảm giá đã lưu của người dùng
  const storageKey = `saved_vouchers_${user?.NguoiDungId || 'guest'}`;
  const [savedCodes, setSavedCodes] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Trạng thái theo dõi shop
  const followKey = `followed_shop_${user?.NguoiDungId || 'guest'}_${effectiveShopId}`;
  const [isFollowing, setIsFollowing] = useState(() => {
    try {
      return localStorage.getItem(followKey) === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleFollow = () => {
    const next = !isFollowing;
    setIsFollowing(next);
    try {
      localStorage.setItem(followKey, String(next));
    } catch (e) {
      console.warn('Lỗi lưu theo dõi:', e);
    }
    const shopName = data?.Shop?.TenCuaHang || 'gian hàng';
    if (showToast) {
      showToast(next ? `Đã theo dõi ${shopName}!` : `Đã bỏ theo dõi ${shopName}`, 'info');
    }
  };

  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code).then(() => {
      setCopiedCode(code);
      if (showToast) showToast(`Đã sao chép mã [${code}] vào bộ nhớ tạm!`, 'success');
      setTimeout(() => setCopiedCode(null), 2500);
    }).catch(() => {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2500);
    });
  };

  const handleToggleSave = (voucher) => {
    const code = voucher.MaCode || voucher.code;
    if (!code) return;

    let updated = [];
    if (savedCodes.includes(code)) {
      updated = savedCodes.filter((c) => c !== code);
      if (showToast) showToast(`Đã gỡ mã [${code}] khỏi danh sách mã đã lưu.`, 'info');
    } else {
      updated = [...savedCodes, code];
      if (showToast) showToast(`Đã lưu mã [${code}] vào ví voucher của bạn!`, 'success');
    }
    setSavedCodes(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (e) {
      console.warn('Lỗi ghi localStorage:', e);
    }
  };

  const scrollToProducts = () => {
    const el = document.getElementById('shop-products-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Đóng dropdown gợi ý khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Gọi gợi ý tìm kiếm tức thì theo shopId với debounce 250ms (giống Header)
  useEffect(() => {
    const raw = searchTerm.trim();
    if (!raw) {
      setSuggestions({ suggestedKeyword: null, series: [], products: [] });
      setIsLoadingSuggestions(false);
      return;
    }

    setIsLoadingSuggestions(true);
    const timer = setTimeout(() => {
      const targetId = Number(effectiveShopId) > 0 ? Number(effectiveShopId) : null;
      customerApi.searchSuggest(raw, targetId)
        .then((res) => {
          const d = res?.Data || res?.data || res;
          setSuggestions({
            suggestedKeyword: d?.suggestedKeyword || null,
            series: d?.series || [],
            products: d?.products || []
          });
        })
        .catch((err) => {
          console.warn('Lỗi gợi ý tìm kiếm shop:', err);
        })
        .finally(() => {
          setIsLoadingSuggestions(false);
        });
    }, 250);

    return () => clearTimeout(timer);
  }, [searchTerm, effectiveShopId]);

  useEffect(() => {
    let isMounted = true;
    async function loadShop() {
      setLoading(true);
      setErrorMsg('');

      let targetId = Number(effectiveShopId) > 0 ? Number(effectiveShopId) : null;

      // Nếu không nhận được shopId từ prop nhưng đang đăng nhập: thử lấy gian hàng của tài khoản
      if (!targetId && user?.NguoiDungId) {
        try {
          const myShop = await sellerApi.getShop(user.NguoiDungId);
          if (myShop && myShop.CuaHangId) {
            targetId = myShop.CuaHangId;
          }
        } catch {
          // ignore
        }
      }

      if (!targetId) {
        if (isMounted) {
          setErrorMsg('Vui lòng chọn một gian hàng để xem hồ sơ.');
          setLoading(false);
        }
        return;
      }

      try {
        let shopInfo = null;
        let productList = [];
        let vouchersList = [];
        let realSold = 0;
        let realRating = 0.0;
        let realReviews = 0;
        let responseRate = '100%';
        let responseTime = 'Nhanh (< 15p)';

        // 1. Gọi API hồ sơ gian hàng chuẩn
        try {
          const profileRes = await sellerApi.getPublicShopProfile(targetId);
          if (profileRes) {
            const raw = profileRes?.Data || profileRes?.data || profileRes;
            shopInfo = raw?.Shop || raw?.shop || raw;
            if (Array.isArray(raw?.Products) && raw.Products.length > 0) {
              productList = raw.Products;
            } else if (Array.isArray(raw?.products) && raw.products.length > 0) {
              productList = raw.products;
            }

            if (Array.isArray(raw?.Vouchers)) {
              vouchersList = raw.Vouchers;
            } else if (Array.isArray(raw?.vouchers)) {
              vouchersList = raw.vouchers;
            }

            realSold = (raw?.TotalSold !== undefined) ? raw.TotalSold : (raw?.totalSold !== undefined ? raw.totalSold : 0);
            realReviews = raw?.TotalReviews !== undefined ? raw.TotalReviews : (raw?.totalReviews !== undefined ? raw.totalReviews : 0);
            realRating = realReviews > 0 ? (raw?.Rating !== undefined ? raw.Rating : (raw?.rating !== undefined ? raw.rating : 0.0)) : 0.0;
            responseRate = raw?.ResponseRate || raw?.responseRate || '100%';
            responseTime = raw?.ResponseTime || raw?.responseTime || 'Nhanh (< 15p)';
          }
        } catch (profileErr) {
          console.warn('getPublicShopProfile API failed:', profileErr);
        }

        // 2. Tải danh sách mã giảm giá của Shop từ API Vouchers chung để đồng bộ nếu cần
        try {
          const allVouchersRes = await customerApi.getVouchers();
          const allVouchers = Array.isArray(allVouchersRes) ? allVouchersRes : (allVouchersRes?.data || []);
          const filteredShopVouchers = allVouchers.filter((v) => {
            const vShopId = Number(v.CuaHangId);
            return vShopId > 0 && vShopId === targetId;
          });

          if (filteredShopVouchers.length > 0) {
            const existingCodes = new Set(vouchersList.map(v => (v.MaCode || v.code || '').toUpperCase()));
            const newUnique = filteredShopVouchers.filter(v => !existingCodes.has((v.MaCode || v.code || '').toUpperCase()));
            vouchersList = [...vouchersList, ...newUnique];
          }
        } catch (vErr) {
          console.warn('Lỗi khi tải mã giảm giá shop:', vErr);
        }

        // 3. Fallback lấy sản phẩm & thông tin Shop từ customerApi nếu API chuyên biệt chưa trả về
        if (!shopInfo || productList.length === 0) {
          try {
            const prodsRes = await customerApi.getProducts();
            const allProds = prodsRes?.Items || prodsRes?.items || (Array.isArray(prodsRes) ? prodsRes : []);
            const matchingProds = allProds.filter(p => {
              const pShopId = Number(p.CuaHangId || p.CuaHang?.CuaHangId);
              return pShopId > 0 && pShopId === targetId;
            });

            if (matchingProds.length > 0) {
              if (productList.length === 0) productList = matchingProds;
              if (!shopInfo || !shopInfo.TenCuaHang) {
                const sample = matchingProds.find(p => p.CuaHang) || matchingProds[0];
                if (sample?.CuaHang) {
                  shopInfo = sample.CuaHang;
                }
              }
            }
          } catch (prodsErr) {
            console.warn('Fallback getProducts error:', prodsErr);
          }
        }

        // 4. Nếu không tìm thấy thông tin gian hàng trong cơ sở dữ liệu
        if (!shopInfo || !shopInfo.TenCuaHang) {
          throw new Error(`Không tìm thấy thông tin gian hàng #${targetId} trên cơ sở dữ liệu.`);
        }

        if (isMounted) {
          setData({
            Shop: shopInfo,
            shop: shopInfo,
            Products: productList,
            products: productList,
            TotalProducts: productList.length,
            totalProducts: productList.length,
            TotalSold: realSold || (productList.reduce((acc, p) => acc + (p.SoLuongDaBan || 0), 0)),
            totalSold: realSold || (productList.reduce((acc, p) => acc + (p.SoLuongDaBan || 0), 0)),
            Rating: realRating,
            rating: realRating,
            TotalReviews: realReviews,
            totalReviews: realReviews,
            ResponseRate: responseRate,
            responseRate: responseRate,
            ResponseTime: responseTime,
            responseTime: responseTime
          });
          setShopVouchers(vouchersList);
        }
      } catch (err) {
        if (isMounted) {
          console.error('Lỗi khi tải hồ sơ shop:', err);
          setErrorMsg(err.message || 'Không thể tải thông tin hồ sơ cửa hàng');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadShop();
    return () => { isMounted = false; };
  }, [effectiveShopId, user]);

  const shop = data?.Shop || data?.shop || (data?.TenCuaHang ? data : {});
  const products = data?.Products || data?.products || [];

  // Lấy danh mục duy nhất của shop
  const categories = useMemo(() => {
    const set = new Set();
    products.forEach(p => {
      if (p.TenDanhMuc) set.add(p.TenDanhMuc);
    });
    return Array.from(set);
  }, [products]);

  // Lọc và sắp xếp sản phẩm thuộc shop bằng thuật toán tìm kiếm thông minh Shopee
  const { filteredProducts, activeSuggestion } = useMemo(() => {
    let list = [...products];
    let detectedSuggestion = suggestions?.suggestedKeyword || null;

    if (searchTerm.trim()) {
      const { tokens, targetVolume, cleanKeyword } = parseSearchKeyword(searchTerm);
      const scored = [];

      for (const p of list) {
        const check = matchesProduct(p, tokens, targetVolume, cleanKeyword);
        if (check.isMatch) {
          const score = calculateRelevance(p, tokens, targetVolume, cleanKeyword);
          scored.push({ product: p, score, check });
          if (!check.allExact && check.suggestedKeyword && !detectedSuggestion) {
            detectedSuggestion = check.suggestedKeyword;
          }
        }
      }

      // Xếp sản phẩm khớp nhất và liên quan nhất lên đầu
      scored.sort((a, b) => b.score - a.score);
      list = scored.map(x => x.product);
    }

    if (selectedCat !== 'ALL') {
      list = list.filter(p => p.TenDanhMuc === selectedCat);
    }

    if (sortBy === 'newest') {
      list.sort((a, b) => new Date(b.NgayTao || 0) - new Date(a.NgayTao || 0));
    } else if (sortBy === 'priceAsc') {
      list.sort((a, b) => (a.GiaKhuyenMai || a.Gia) - (b.GiaKhuyenMai || b.Gia));
    } else if (sortBy === 'priceDesc') {
      list.sort((a, b) => (b.GiaKhuyenMai || b.Gia) - (a.GiaKhuyenMai || a.Gia));
    } else if (sortBy === 'bestSeller') {
      list.sort((a, b) => (b.SoLuongDaBan || 0) - (a.SoLuongDaBan || 0));
    }

    return { filteredProducts: list, activeSuggestion: detectedSuggestion };
  }, [products, searchTerm, selectedCat, sortBy, suggestions]);

  // Áp dụng từ khóa gợi ý khi người dùng click
  const handleApplySuggestion = (kw) => {
    if (!kw) return;
    setSearchTerm(kw);
    setIsSearchFocused(false);
  };

  // Xóa trắng thanh tìm kiếm
  const handleClearSearch = () => {
    setSearchTerm('');
    setSuggestions({ suggestedKeyword: null, series: [], products: [] });
    setIsSearchFocused(false);
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-10 h-10 text-[#ee4d2d] animate-spin" />
        <p className="text-sm font-semibold text-slate-700">Đang tải hồ sơ gian hàng và sản phẩm...</p>
      </div>
    );
  }

  if (errorMsg && !data) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto">
          <Store className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">Không tìm thấy gian hàng</h2>
        <p className="text-xs text-slate-500">{errorMsg || 'Cửa hàng không tồn tại hoặc đã tạm dừng hoạt động'}</p>
        {onBack && (
          <button
            onClick={onBack}
            className="px-5 py-2.5 bg-[#ee4d2d] hover:bg-[#d73211] text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <ChevronLeft className="w-4 h-4" /> Quay Về Trang Trước
          </button>
        )}
      </div>
    );
  }

  const defaultLogo = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=200&auto=format&fit=crop&q=80';
  const shopLocation = shop.TinhThanh || shop.DiaChi || 'Toàn quốc';

  return (
    <div className="space-y-4 sm:space-y-5 pb-16">
      {/* Nút quay lại */}
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#ee4d2d] transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Quay lại trang trước</span>
        </button>
      )}

      {/* ========================================================================= */}
      {/* 1. BANNER SHOP: ĐẬM PHONG CÁCH SHOPEE, TƯƠNG PHẢN CAO, DỄ ĐỌC */}
      {/* ========================================================================= */}
      <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-md">
        {/* Nền gradient tối lịch lãm kết hợp vệt màu cam thương hiệu */}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-850" />
        <div className="absolute -right-8 -bottom-8 opacity-10 text-[#ee4d2d] pointer-events-none">
          <Store className="w-72 h-72" />
        </div>
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 p-4 sm:p-6 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-5">
          {/* Cột trái: Card Hồ Sơ Shop */}
          <div className="flex items-center gap-4 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 sm:p-5 lg:min-w-[400px]">
            <div className="relative shrink-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden ring-2 ring-white/90 shadow-md bg-slate-800">
                <img
                  src={shop.Logo || defaultLogo}
                  alt={shop.TenCuaHang}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            <div className="space-y-2 flex-1 min-w-0">
              <div>
                <h1 className="text-base sm:text-lg font-black text-white tracking-tight truncate" title={shop.TenCuaHang}>
                  {shop.TenCuaHang}
                </h1>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Đang hoạt động
                  </span>
                  <span className="text-white/30 text-xs">•</span>
                  <span className="text-[11px] text-slate-200 truncate" title={shopLocation}>
                    {shopLocation}
                  </span>
                </div>
              </div>

              {/* Nút hành động: Chat 1-1 & Theo dõi */}
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => openChatWithShop(shop)}
                  className="px-3 py-1.5 bg-[#ee4d2d] hover:bg-[#d73211] active:scale-95 text-white rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  title="Chat trực tiếp 1-1 với Shop"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Chat Ngay</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleFollow}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1 cursor-pointer border ${
                    isFollowing
                      ? 'bg-white/20 border-white/40 text-white'
                      : 'bg-transparent border-white/40 hover:bg-white/10 text-white'
                  }`}
                >
                  {isFollowing ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Đang theo dõi</span>
                    </>
                  ) : (
                    <span>+ Theo Dõi</span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Cột phải: 4 ô chỉ số hoạt động thanh thoát, chữ sáng tương phản cao */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 flex-1">
            <div className="p-3 bg-white/5 backdrop-blur-md rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-slate-300 text-[11px] font-medium">
                <Package className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Sản Phẩm</span>
              </div>
              <div className="mt-1">
                <span className="text-base sm:text-lg font-black text-amber-300">
                  {data?.TotalProducts || products.length}
                </span>
                <p className="text-[10px] text-slate-400">Đang bán</p>
              </div>
            </div>

            <div className="p-3 bg-white/5 backdrop-blur-md rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-slate-300 text-[11px] font-medium">
                <Sparkles className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>Đã Bán</span>
              </div>
              <div className="mt-1">
                <span className="text-base sm:text-lg font-black text-orange-400">
                  {(data?.TotalSold || 0).toLocaleString('vi-VN')}
                </span>
                <p className="text-[10px] text-slate-400">Cuốn</p>
              </div>
            </div>

            <div className="p-3 bg-white/5 backdrop-blur-md rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-slate-300 text-[11px] font-medium">
                <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300 shrink-0" />
                <span>Đánh Giá</span>
              </div>
              <div className="mt-1">
                <div className="flex items-baseline gap-1">
                  <span className="text-base sm:text-lg font-black text-white">
                    {Number(data?.TotalReviews > 0 ? (data?.Rating || 0) : 0).toFixed(1)}
                  </span>
                  <span className="text-[10px] text-slate-400">/ 5.0</span>
                </div>
                <p className="text-[10px] text-slate-400">
                  {data?.TotalReviews > 0 ? `${data.TotalReviews} đánh giá` : 'Cửa hàng mới'}
                </p>
              </div>
            </div>

            <div className="p-3 bg-white/5 backdrop-blur-md rounded-xl border border-white/10 flex flex-col justify-between">
              <div className="flex items-center gap-1.5 text-slate-300 text-[11px] font-medium">
                <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Phản Hồi Chat</span>
              </div>
              <div className="mt-1">
                <span className="text-base sm:text-lg font-black text-emerald-400">
                  {data?.ResponseRate || '100%'}
                </span>
                <p className="text-[10px] text-slate-400" title={data?.ResponseTime || 'Nhanh (< 15p)'}>
                  {data?.ResponseTime || 'Nhanh (< 15p)'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Dải thông tin phụ: Tỉnh/thành phố, Hotline, Ngày tham gia */}
        <div className="relative z-10 px-4 sm:px-6 py-2.5 bg-black/40 border-t border-white/10 flex flex-wrap items-center justify-between gap-y-2 gap-x-6 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-y-1 gap-x-5">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-orange-400" />
              <span className="text-slate-400">Khu vực:</span>
              <strong className="text-white font-medium">{shopLocation}</strong>
            </span>

            {shop.SoDienThoai && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-slate-400">Hotline:</span>
                <strong className="text-white font-medium">{shop.SoDienThoai}</strong>
              </span>
            )}

            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-slate-400">Tham gia:</span>
              <strong className="text-white font-medium">
                {shop.NgayTao ? new Date(shop.NgayTao).toLocaleDateString('vi-VN') : '2026'}
              </strong>
            </span>
          </div>

          {shop.MoTa && (
            <div className="text-[11px] text-slate-300 max-w-xl truncate" title={shop.MoTa}>
              <span className="text-slate-400">Mô tả: </span>
              <span>{shop.MoTa}</span>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. VOUCHER CỦA SHOP: DẠNG THẺ NGANG (HORIZONTAL TICKET), DỮ LIỆU THẬT */}
      {/* ========================================================================= */}
      {shopVouchers.length > 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-orange-50 text-[#ee4d2d] flex items-center justify-center font-bold">
                <TicketPercent className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  Mã Giảm Giá Của Shop ({shopVouchers.length})
                </h2>
                <p className="text-xs text-slate-500">Lưu mã để được giảm giá trực tiếp vào đơn hàng của shop</p>
              </div>
            </div>

            <button
              type="button"
              onClick={scrollToProducts}
              className="text-xs font-bold text-[#ee4d2d] hover:text-[#d73211] flex items-center gap-1 cursor-pointer"
            >
              <span>Xem truyện áp dụng</span>
              <ArrowRight size={12} />
            </button>
          </div>

          {/* Lưới Voucher Thẻ Ngang Gọn Gàng */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {shopVouchers.map((v) => {
              const code = v.MaCode || v.code;
              const isSaved = savedCodes.includes(code);
              const minOrder = Number(v.DonHangToiThieu ?? v.min ?? 0);
              const maxDiscount = v.GiamToiDa ? Number(v.GiamToiDa) : null;
              const discountValue = Number(v.GiaTriGiam ?? v.GiamGia ?? 0);
              const loai = (v.LoaiGiamGia || '').toLowerCase();
              const isFreeship = loai === 'freeship' || loai === 'vanchuyen';

              const discountDisplay = isFreeship
                ? 'Freeship'
                : loai === 'phantram' || loai === '%'
                ? `Giảm ${discountValue}%`
                : `Giảm ${discountValue.toLocaleString('vi-VN')}₫`;

              let expiryStr = 'HSD: Vô thời hạn';
              if (v.NgayKetThuc) {
                const expDate = new Date(v.NgayKetThuc);
                if (!isNaN(expDate.getTime())) {
                  expiryStr = `HSD: ${expDate.toLocaleDateString('vi-VN')}`;
                }
              }

              return (
                <div
                  key={v.MaGiamGiaId || code}
                  className="bg-white rounded-xl border border-orange-200/90 shadow-2xs hover:shadow-md transition-all flex items-stretch overflow-hidden group hover:border-[#ee4d2d]"
                >
                  {/* Cùi vé bên trái (Ticket Stub) */}
                  <div className="w-24 sm:w-28 shrink-0 bg-gradient-to-br from-[#ee4d2d] to-orange-500 text-white p-3 flex flex-col items-center justify-center text-center relative border-r border-dashed border-white/50 select-none">
                    {/* Vết khuyết bán nguyệt trên & dưới */}
                    <div className="absolute -top-1.5 -right-1.5 w-3 h-3 rounded-full bg-white border-b border-orange-200" />
                    <div className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-full bg-white border-t border-orange-200" />

                    <span className="text-[9px] font-extrabold uppercase tracking-wider text-orange-100">MÃ SHOP</span>
                    <span className="text-xs sm:text-sm font-black leading-tight mt-0.5">{discountDisplay}</span>
                  </div>

                  {/* Thân vé bên phải (Ticket Body) */}
                  <div className="flex-1 p-3 flex flex-col justify-between gap-1.5 min-w-0 bg-white">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 tracking-wider">
                          {code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(code)}
                          className="text-[10px] text-slate-400 hover:text-[#ee4d2d] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                          title="Sao chép mã"
                        >
                          {copiedCode === code ? (
                            <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                              <Check size={11} /> Đã chép
                            </span>
                          ) : (
                            <span className="flex items-center gap-0.5">
                              <Copy size={11} /> Copy
                            </span>
                          )}
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-600 font-medium">
                        Đơn tối thiểu {minOrder > 0 ? `${minOrder.toLocaleString('vi-VN')}₫` : '0₫'}
                      </p>

                      {maxDiscount && maxDiscount > 0 && (
                        <p className="text-[10px] text-slate-400">
                          Giảm tối đa {maxDiscount.toLocaleString('vi-VN')}₫
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 gap-2">
                      <span className="text-[10px] text-slate-400 truncate">
                        {expiryStr}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleToggleSave(v)}
                        className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer shrink-0 ${
                          isSaved
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-orange-50 hover:bg-[#ee4d2d] text-[#ee4d2d] hover:text-white border border-orange-200 hover:border-transparent'
                        }`}
                      >
                        {isSaved ? 'Đã lưu' : 'Lưu mã'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Trạng thái rỗng thực tế khi shop chưa có voucher riêng */
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <TicketPercent className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Gian hàng hiện chưa có mã giảm giá riêng. Bạn có thể áp dụng các mã voucher chung của Bookora khi thanh toán.</span>
          </div>
          <button
            type="button"
            onClick={scrollToProducts}
            className="text-[#ee4d2d] hover:text-[#d73211] font-bold shrink-0 flex items-center gap-1 self-start sm:self-auto cursor-pointer"
          >
            <span>Mua sắm ngay</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. TÌM KIẾM & LỌC TRONG SHOP (CÔNG NGHỆ TÌM KIẾM THÔNG MINH NHƯ HEADER) */}
      {/* ========================================================================= */}
      <div id="shop-products-section" className="space-y-3.5">
        <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Tiêu đề tác phẩm */}
          <div className="flex items-center gap-2 shrink-0">
            <BookOpen className="w-4 h-4 text-[#ee4d2d]" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Tất Cả Tác Phẩm Của Shop ({filteredProducts.length})
            </h2>
          </div>

          {/* Cụm công cụ tìm kiếm, danh mục, sắp xếp trên 1 hàng */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 md:justify-end">
            {/* Ô TÌM KIẾM THÔNG MINH KÈM DROPDOWN GỢI Ý TỨC THÌ (GIỐNG HEADER) */}
            <div ref={searchContainerRef} className="relative flex-1 sm:w-72 min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Tìm tên truyện, tập..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setIsSearchFocused(false);
                  }
                }}
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-[#ee4d2d] focus:outline-hidden transition-all"
              />

              {/* Nút X xóa nhanh từ khóa khi có nội dung */}
              {searchTerm && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200/70 transition-colors cursor-pointer"
                  title="Xóa từ khóa"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* DROPDOWN GỢI Ý TÌM KIẾM TỨC THÌ CHUẨN HEADER */}
              {isSearchFocused && searchTerm.trim() && (
                <div className="absolute top-full left-0 right-0 sm:w-80 mt-1.5 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
                  {/* Loading indicator */}
                  {isLoadingSuggestions && (
                    <div className="p-3 text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 text-[#ee4d2d] animate-spin" />
                      <span>Đang tìm kiếm gợi ý...</span>
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto no-scrollbar">
                    {/* A. GỢI Ý SỬA LỖI CHÍNH TẢ (DID YOU MEAN) */}
                    {suggestions.suggestedKeyword && suggestions.suggestedKeyword.toLowerCase() !== searchTerm.trim().toLowerCase() && (
                      <div className="p-2.5 bg-amber-50/70 border-b border-amber-100 flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-[#ee4d2d] shrink-0" />
                        <span className="text-xs text-slate-600">Có phải bạn muốn tìm:</span>
                        <button
                          type="button"
                          onClick={() => handleApplySuggestion(suggestions.suggestedKeyword)}
                          className="text-xs font-black text-[#ee4d2d] hover:underline cursor-pointer"
                        >
                          {suggestions.suggestedKeyword}
                        </button>
                      </div>
                    )}

                    {/* B. BỘ TRUYỆN TRONG SHOP KHỚP TỪ KHÓA */}
                    {suggestions.series?.length > 0 && (
                      <div className="p-2.5 bg-slate-50/50">
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-600 mb-1.5">
                          <Layers className="w-3 h-3" />
                          <span>Bộ Truyện Trong Shop ({suggestions.series.length})</span>
                        </div>
                        <div className="space-y-1">
                          {suggestions.series.map((item) => {
                            const sId = item.BoTruyenId ?? item.boTruyenId;
                            const sTitle = item.TenBo ?? item.tenBo;
                            return (
                              <button
                                key={sId}
                                type="button"
                                onClick={() => handleApplySuggestion(sTitle)}
                                className="w-full text-left p-1.5 rounded-lg hover:bg-sky-50 transition-colors flex items-center justify-between group cursor-pointer"
                              >
                                <span className="text-xs font-bold text-slate-800 group-hover:text-sky-600 truncate">
                                  {sTitle}
                                </span>
                                <span className="text-[10px] font-bold text-sky-500 flex items-center gap-0.5 shrink-0">
                                  Lọc bộ <ChevronRight className="w-3 h-3" />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* C. TRUYỆN GỢI Ý NHANH CỦA SHOP */}
                    {suggestions.products?.length > 0 ? (
                      <div className="p-2.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-orange-600 mb-1.5">
                          <BookOpen className="w-3 h-3" />
                          <span>Tác Phẩm Gợi Ý Nhanh ({suggestions.products.length})</span>
                        </div>
                        <div className="space-y-1">
                          {suggestions.products.map((item) => {
                            const pId = item.SanPhamId ?? item.sanPhamId;
                            const pName = item.TenSanPham ?? item.tenSanPham;
                            const pImg = item.HinhAnhChinh ?? item.hinhAnhChinh ?? defaultLogo;
                            const pPrice = item.GiaKhuyenMai ?? item.giaKhuyenMai ?? item.Gia ?? item.gia ?? item.GiaHienThi ?? item.giaHienThi;

                            return (
                              <div
                                key={pId}
                                onClick={() => {
                                  setIsSearchFocused(false);
                                  if (onSelectProduct) onSelectProduct(pId);
                                }}
                                className="w-full text-left p-1.5 rounded-lg hover:bg-orange-50/70 transition-colors flex items-center gap-2.5 group cursor-pointer"
                              >
                                <img
                                  src={pImg}
                                  alt={pName}
                                  className="w-8 h-11 object-cover rounded border border-slate-200 shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="text-xs font-bold text-slate-800 group-hover:text-[#ee4d2d] truncate">
                                    {pName}
                                  </div>
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-xs font-black text-[#ee4d2d]">
                                      {pPrice ? `${Number(pPrice).toLocaleString('vi-VN')}₫` : 'Liên hệ'}
                                    </span>
                                    {item.SoTap && (
                                      <span className="text-[10px] text-slate-400">
                                        Tập {item.SoTap}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      !isLoadingSuggestions && (
                        <div className="p-3 text-center text-xs text-slate-400">
                          Không tìm thấy gợi ý nào trong shop
                        </div>
                      )
                    )}
                  </div>

                  {/* Chân dropdown: Bấm xem tất cả */}
                  <div className="p-2 bg-slate-50 border-t border-slate-100 text-center">
                    <button
                      type="button"
                      onClick={() => setIsSearchFocused(false)}
                      className="text-[11px] font-bold text-slate-600 hover:text-[#ee4d2d] cursor-pointer"
                    >
                      Xem tất cả tác phẩm khớp &quot;{searchTerm}&quot; ↵
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Dropdown danh mục thể loại */}
            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-[#ee4d2d] focus:outline-hidden text-slate-700 cursor-pointer font-medium"
            >
              <option value="ALL">Tất cả thể loại</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {/* Dropdown sắp xếp */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-[#ee4d2d] focus:outline-hidden text-slate-700 cursor-pointer font-medium"
            >
              <option value="newest">Mới nhất</option>
              <option value="bestSeller">Bán chạy nhất</option>
              <option value="priceAsc">Giá: Thấp đến Cao</option>
              <option value="priceDesc">Giá: Cao đến Thấp</option>
            </select>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* BANNER GỢI Ý SỬA LỖI CHÍNH TẢ SHOPEE TRÊN DANH SÁCH SẢN PHẨM */}
        {/* ========================================================================= */}
        {searchTerm.trim() && activeSuggestion && activeSuggestion.toLowerCase() !== searchTerm.trim().toLowerCase() && (
          <div className="bg-orange-50 border border-orange-200/90 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-orange-950 shadow-2xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#ee4d2d] shrink-0" />
              <span>
                Đang hiển thị kết quả gần đúng cho <strong className="font-extrabold text-[#ee4d2d]">&quot;{searchTerm}&quot;</strong>.
                Có phải bạn muốn tìm: 
                <button
                  type="button"
                  onClick={() => handleApplySuggestion(activeSuggestion)}
                  className="font-black text-[#ee4d2d] underline hover:text-[#d73211] ml-1 cursor-pointer"
                >
                  {activeSuggestion}
                </button>
                ?
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearSearch}
              className="text-[11px] font-bold text-slate-500 hover:text-[#ee4d2d] cursor-pointer"
            >
              Xóa tìm kiếm
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 4. DANH SÁCH SẢN PHẨM: LƯỚI 5 CỘT CÂN ĐỐI, TỈ LỆ ASPECT-[3/4] BÌA TRUYỆN */}
        {/* ========================================================================= */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white p-12 rounded-xl border border-slate-200/90 text-center space-y-2">
            <Package className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700">Chưa có tác phẩm nào phù hợp</h3>
            <p className="text-xs text-slate-400">
              {searchTerm ? `Không tìm thấy tác phẩm nào khớp với "${searchTerm}"` : 'Thử chuyển sang danh mục khác'}
            </p>
            {searchTerm && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="mt-2 px-3.5 py-1.5 bg-[#ee4d2d] text-white rounded-lg text-xs font-bold hover:bg-[#d73211] transition-colors cursor-pointer inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Xem tất cả tác phẩm của shop
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-3.5">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.SanPhamId}
                product={{
                  ...product,
                  HinhAnhChinh: product.DuongDanAnh || product.HinhAnhChinh || defaultLogo,
                  HinhAnh: product.DuongDanAnh || defaultLogo,
                  TinhThanhCuaHang: shopLocation
                }}
                aspectRatio="aspect-[3/4]"
                onSelectProduct={onSelectProduct}
                onBuyNow={onBuyNow}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
