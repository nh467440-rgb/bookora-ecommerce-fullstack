import {
  MOCK_SYSTEM_CONFIGS,
  MOCK_PAYMENT_CONFIGS,
  MOCK_BANNERS,
  MOCK_CATEGORIES,
  MOCK_SHOPS,
  MOCK_VOUCHERS,
  MOCK_PRODUCTS,
  MOCK_USERS,
  MOCK_INITIAL_ADDRESSES,
  MOCK_INITIAL_ORDERS,
} from '../data/mockData.js';

const STORAGE_KEYS = {
  CART: 'bookora_mock_cart',
  WISHLIST: 'bookora_mock_wishlist',
  ADDRESSES: 'bookora_mock_addresses',
  ORDERS: 'bookora_mock_orders',
  USERS: 'bookora_mock_users',
  PRODUCTS: 'bookora_mock_products',
  SHOPS: 'bookora_mock_shops',
  VOUCHERS: 'bookora_mock_vouchers',
  CATEGORIES: 'bookora_mock_categories',
  BANNERS: 'bookora_mock_banners',
  CONFIGS: 'bookora_mock_configs',
  WALLET: 'bookora_mock_wallet',
  PAYOUTS: 'bookora_mock_payouts',
};

const safeRead = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const safeWrite = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('[MockRouter] Không thể ghi localStorage:', e);
  }
};

const normalizeText = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

const toSlug = (str) =>
  normalizeText(str)
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

const getProductsStore = () => {
  const saved = safeRead(STORAGE_KEYS.PRODUCTS, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : MOCK_PRODUCTS;
};

const getUsersStore = () => {
  const saved = safeRead(STORAGE_KEYS.USERS, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : MOCK_USERS;
};

const getShopsStore = () => {
  const saved = safeRead(STORAGE_KEYS.SHOPS, null);
  const base = Array.isArray(saved) && saved.length > 0 ? saved : MOCK_SHOPS;
  return base.map((s) => ({
    ...s,
    TrangThai: s.TrangThai === 0 || s.TrangThai === false ? 0 : 1,
  }));
};

const getVouchersStore = () => {
  const saved = safeRead(STORAGE_KEYS.VOUCHERS, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : MOCK_VOUCHERS;
};

const getCategoriesStore = () => {
  const saved = safeRead(STORAGE_KEYS.CATEGORIES, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : MOCK_CATEGORIES;
};

const getBannersStore = () => {
  const saved = safeRead(STORAGE_KEYS.BANNERS, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : MOCK_BANNERS;
};

const getConfigsStore = () => {
  const saved = safeRead(STORAGE_KEYS.CONFIGS, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : MOCK_SYSTEM_CONFIGS;
};

const getAddressesStore = () => {
  const saved = safeRead(STORAGE_KEYS.ADDRESSES, null);
  if (Array.isArray(saved)) return saved;
  safeWrite(STORAGE_KEYS.ADDRESSES, MOCK_INITIAL_ADDRESSES);
  return MOCK_INITIAL_ADDRESSES;
};

const getOrdersStore = () => {
  const saved = safeRead(STORAGE_KEYS.ORDERS, null);
  if (Array.isArray(saved)) return saved;
  safeWrite(STORAGE_KEYS.ORDERS, MOCK_INITIAL_ORDERS);
  return MOCK_INITIAL_ORDERS;
};

const getWalletStore = () => {
  const saved = safeRead(STORAGE_KEYS.WALLET, null);
  if (saved) return saved;
  return {
    tenCuaHang: 'Bookora Official Store',
    soDuKhaDung: 1850000,
    soDuKyQuy: 320000,
    tongDoanhThu: 4250000,
    congNoSan: 0,
    thongTinNganHang: {
      nganHang: 'MB Bank (Quân Đội)',
      soTaiKhoan: '0987654321',
      tenChuTaiKhoan: 'BOOKORA OFFICIAL STORE',
    },
  };
};

const getPayoutsStore = () => {
  const saved = safeRead(STORAGE_KEYS.PAYOUTS, null);
  if (Array.isArray(saved)) return saved;
  return [
    {
      YeuCauRutTienId: 1,
      CuaHangId: 1,
      TenCuaHang: 'Bookora Official Store',
      TenChuShop: 'Bookora Official Seller',
      SoTien: 500000,
      NganHang: 'MB Bank (Quân Đội)',
      SoTaiKhoan: '0987654321',
      TenChuTaiKhoan: 'BOOKORA OFFICIAL STORE',
      TrangThai: 'HoanThanh',
      NgayTao: '2026-11-15T10:00:00Z',
    },
  ];
};

const getCartStore = () => safeRead(STORAGE_KEYS.CART, []);
const getWishlistStore = () => safeRead(STORAGE_KEYS.WISHLIST, []);

const enrichProduct = (p) => {
  const shop = getShopsStore().find((s) => s.CuaHangId === p.CuaHangId) || getShopsStore()[0];
  return { ...p, CuaHang: shop };
};

const parseBody = (options = {}) => {
  if (!options.body) return {};
  if (typeof options.body === 'string') {
    try {
      return JSON.parse(options.body);
    } catch {
      return {};
    }
  }
  return options.body;
};

export async function mockRequest(endpoint, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const [rawPath, queryStr = ''] = endpoint.split('?');
  const path = rawPath.startsWith('http')
    ? new URL(rawPath).pathname.replace(/^\/api/, '')
    : rawPath.replace(/^\/api/, '');
  const params = Object.fromEntries(new URLSearchParams(queryStr).entries());
  const body = parseBody(options);

  await new Promise((r) => setTimeout(r, 50));

  // =========================================================================
  // 1. CẤU HÌNH HỆ THỐNG & THANH TOÁN
  // =========================================================================
  if (path === '/admin/config' && method === 'GET') {
    return getConfigsStore();
  }
  if (path === '/admin/config' && method === 'POST') {
    const configs = getConfigsStore();
    const key = body.TenCauHinh || body.MaCauHinh || body.key;
    const val = body.GiaTri ?? body.value;
    if (key) {
      const exists = configs.some((c) => c.TenCauHinh === key);
      const next = exists
        ? configs.map((c) => (c.TenCauHinh === key ? { ...c, GiaTri: String(val) } : c))
        : [...configs, { TenCauHinh: key, GiaTri: String(val) }];
      safeWrite(STORAGE_KEYS.CONFIGS, next);
    }
    return { success: true, data: getConfigsStore() };
  }
  if (path === '/admin/payment-configs/active' && method === 'GET') {
    return MOCK_PAYMENT_CONFIGS;
  }
  if (path === '/admin/payment-configs' && method === 'GET') {
    return MOCK_PAYMENT_CONFIGS;
  }

  // =========================================================================
  // 2. BANNERS & CATEGORIES
  // =========================================================================
  if ((path === '/banners' || path === '/admin/banners') && method === 'GET') {
    return getBannersStore();
  }
  if (path === '/admin/banners' && method === 'POST') {
    const banners = getBannersStore();
    const newB = { BannerId: Date.now(), TrangThai: true, ...body };
    safeWrite(STORAGE_KEYS.BANNERS, [newB, ...banners]);
    return { success: true, data: newB };
  }
  if (/^\/admin\/banners\/\d+$/.test(path) && method === 'DELETE') {
    const id = Number(path.split('/').pop());
    safeWrite(STORAGE_KEYS.BANNERS, getBannersStore().filter((b) => b.BannerId !== id));
    return { success: true };
  }

  if ((path === '/categories' || path === '/danhmuc' || path === '/admin/categories') && method === 'GET') {
    return getCategoriesStore();
  }
  if (path === '/admin/categories' && method === 'POST') {
    const cats = getCategoriesStore();
    const newC = { DanhMucId: Date.now(), TrangThai: true, ...body };
    safeWrite(STORAGE_KEYS.CATEGORIES, [...cats, newC]);
    return { success: true, data: newC };
  }

  // =========================================================================
  // 3. SẢN PHẨM (CUSTOMER)
  // =========================================================================
  if (path === '/products/search-suggest' && method === 'GET') {
    const kw = normalizeText(params.keyword || '');
    const shopId = params.shopId ? Number(params.shopId) : null;
    const all = getProductsStore().filter((p) => !shopId || p.CuaHangId === shopId);
    const matched = kw
      ? all.filter(
          (p) =>
            normalizeText(p.TenSanPham).includes(kw) ||
            normalizeText(p.TacGia).includes(kw) ||
            normalizeText(p.TenDanhMuc).includes(kw)
        )
      : all.slice(0, 6);
    return { suggestedKeyword: null, series: [], products: matched.slice(0, 8) };
  }

  if (path === '/products/related-shops' && method === 'GET') {
    const kw = normalizeText(params.keyword || '');
    const prods = getProductsStore();
    return getShopsStore()
      .filter(
        (s) =>
          !kw ||
          normalizeText(s.TenCuaHang).includes(kw) ||
          prods.some((p) => p.CuaHangId === s.CuaHangId && normalizeText(p.TenSanPham).includes(kw))
      )
      .map((s) => ({
        ...s,
        Products: prods.filter((p) => p.CuaHangId === s.CuaHangId).slice(0, 4),
      }));
  }

  if (path.startsWith('/products/by-slug/') && method === 'GET') {
    const slug = decodeURIComponent(path.replace('/products/by-slug/', ''));
    const all = getProductsStore();
    const idMatch = slug.match(/(\d+)$/);
    const found =
      all.find((p) => toSlug(p.TenSanPham) === toSlug(slug)) ||
      (idMatch ? all.find((p) => p.SanPhamId === Number(idMatch[1])) : null) ||
      all[0];
    return enrichProduct(found);
  }

  if (/^\/products\/\d+$/.test(path) && method === 'GET') {
    const id = Number(path.split('/').pop());
    const all = getProductsStore();
    return enrichProduct(all.find((p) => p.SanPhamId === id) || all[0]);
  }

  if (/^\/products\/\d+\/report$/.test(path) && method === 'POST') {
    return { success: true, message: 'Đã ghi nhận báo cáo sản phẩm trong chế độ Demo.' };
  }

  if (path === '/products' && method === 'GET') {
    let list = [...getProductsStore()];
    const kw = normalizeText(params.search || params.keyword || '');
    if (kw) {
      list = list.filter(
        (p) =>
          normalizeText(p.TenSanPham).includes(kw) ||
          normalizeText(p.TacGia).includes(kw) ||
          normalizeText(p.NhaXuatBan).includes(kw) ||
          normalizeText(p.TenDanhMuc).includes(kw) ||
          normalizeText(p.TenCuaHang).includes(kw)
      );
    }
    if (params.categoryId) list = list.filter((p) => p.DanhMucId === Number(params.categoryId));
    if (params.shopId) list = list.filter((p) => p.CuaHangId === Number(params.shopId));
    if (params.tinhTrang) list = list.filter((p) => normalizeText(p.TinhTrang) === normalizeText(params.tinhTrang));
    if (params.hinhThucBia) list = list.filter((p) => normalizeText(p.HinhThucBia).includes(normalizeText(params.hinhThucBia)));
    if (params.age) list = list.filter((p) => String(p.DoTuoi || '').includes(params.age));
    if (params.minPrice) list = list.filter((p) => (p.GiaKhuyenMai || p.Gia) >= Number(params.minPrice));
    if (params.maxPrice) list = list.filter((p) => (p.GiaKhuyenMai || p.Gia) <= Number(params.maxPrice));
    if (params.isPromo === 'true') list = list.filter((p) => p.GiaKhuyenMai && p.GiaKhuyenMai < p.Gia);

    const sort = (params.sort || 'newest').toLowerCase();
    if (sort === 'bestseller') {
      list.sort((a, b) => (b.SoLuongDaBan || 0) - (a.SoLuongDaBan || 0));
    } else if (sort === 'priceasc' || sort === 'price_asc') {
      list.sort((a, b) => (a.GiaKhuyenMai || a.Gia) - (b.GiaKhuyenMai || b.Gia));
    } else if (sort === 'pricedesc' || sort === 'price_desc') {
      list.sort((a, b) => (b.GiaKhuyenMai || b.Gia) - (a.GiaKhuyenMai || a.Gia));
    } else {
      list.sort((a, b) => new Date(b.NgayTao) - new Date(a.NgayTao));
    }

    if (params.limit) list = list.slice(0, Number(params.limit));
    return list;
  }

  // =========================================================================
  // 4. AUTH & USERS
  // =========================================================================
  if (path === '/auth/login' && method === 'POST') {
    const emailInput = String(body.Email || body.email || '').trim().toLowerCase();
    const users = getUsersStore();
    let matched = users.find((u) => u.Email.toLowerCase() === emailInput);
    if (!matched) {
      const role = emailInput.includes('admin')
        ? 'Admin'
        : emailInput.includes('seller')
        ? 'NguoiBan'
        : 'KhachHang';
      matched = {
        NguoiDungId: role === 'Admin' ? 103 : role === 'NguoiBan' ? 102 : 101,
        HoTen:
          role === 'Admin'
            ? 'Quản Trị Viên Bookora'
            : role === 'NguoiBan'
            ? 'Bookora Official Seller'
            : emailInput
            ? emailInput.split('@')[0]
            : 'Trần Thị Hoài',
        Email: emailInput || 'hoai.tester@bookora.vn',
        SoDienThoai: '0396341395',
        VaiTro: role,
        CuaHangId: role === 'NguoiBan' ? 1 : null,
        TrangThai: true,
      };
    }
    return {
      accessToken: 'mock_jwt_' + Date.now(),
      userId: matched.NguoiDungId,
      userRole: matched.VaiTro,
      user: matched,
    };
  }

  if (path === '/auth/register' && method === 'POST') {
    const users = getUsersStore();
    const role = body.VaiTro || (String(body.Email || '').toLowerCase().includes('seller') ? 'NguoiBan' : 'KhachHang');
    const newUser = {
      NguoiDungId: Date.now(),
      HoTen: body.HoTen || body.hoTen || 'Bạn Đọc Bookora',
      Email: body.Email || body.email || `user${Date.now()}@bookora.vn`,
      SoDienThoai: body.SoDienThoai || body.soDienThoai || '0396341395',
      VaiTro: role,
      CuaHangId: role === 'NguoiBan' ? 1 : null,
      TrangThai: true,
      NgayTao: new Date().toISOString(),
    };
    safeWrite(STORAGE_KEYS.USERS, [...users, newUser]);
    return {
      accessToken: 'mock_jwt_' + Date.now(),
      userId: newUser.NguoiDungId,
      userRole: newUser.VaiTro,
      user: newUser,
    };
  }

  if ((path === '/auth/google' || path === '/auth/facebook') && method === 'POST') {
    const userObj = {
      NguoiDungId: 101,
      HoTen: body.name || body.HoTen || 'Trần Thị Hoài',
      Email: body.email || body.Email || 'hoai.tester@bookora.vn',
      SoDienThoai: '0396341395',
      AnhDaiDien: body.picture || MOCK_USERS[0].AnhDaiDien,
      VaiTro: 'KhachHang',
      TrangThai: true,
    };
    return {
      accessToken: 'mock_oauth_' + Date.now(),
      userId: userObj.NguoiDungId,
      userRole: 'KhachHang',
      user: userObj,
    };
  }

  if (/^\/user\/\d+$/.test(path) && method === 'GET') {
    const id = Number(path.split('/').pop());
    const users = getUsersStore();
    return users.find((u) => u.NguoiDungId === id) || users[0];
  }

  if (/^\/user\/\d+$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/').pop());
    const users = getUsersStore();
    const updated = users.map((u) => (u.NguoiDungId === id ? { ...u, ...body } : u));
    safeWrite(STORAGE_KEYS.USERS, updated);
    return updated.find((u) => u.NguoiDungId === id) || { ...users[0], ...body };
  }

  if (path.includes('forgot-password')) {
    return { success: true, emailSent: true, message: 'Chế độ Demo: Mã PIN mặc định là 123456.' };
  }

  // =========================================================================
  // 5. CART, WISHLIST, ADDRESSES, VOUCHERS, ORDERS (CUSTOMER)
  // =========================================================================
  if (path === '/cart' && method === 'GET') {
    return { Items: getCartStore() };
  }

  if (path === '/cart' && method === 'POST') {
    const items = getCartStore();
    const pId = Number(body.sanPhamId || body.SanPhamId);
    const bId = body.bienTheId ? Number(body.bienTheId) : null;
    const qty = Number(body.soLuong || 1);
    const prod = getProductsStore().find((p) => p.SanPhamId === pId) || MOCK_PRODUCTS[0];
    const variant = bId ? (prod.BienTheSanPhams || []).find((v) => v.BienTheId === bId) : null;

    const existingIdx = items.findIndex((i) => i.SanPhamId === pId && (i.BienTheId || null) === bId);
    if (existingIdx >= 0) {
      items[existingIdx].SoLuong += qty;
    } else {
      items.push({
        ChiTietGioHangId: Date.now() + Math.floor(Math.random() * 1000),
        SanPhamId: pId,
        BienTheId: bId,
        BienThe: variant || null,
        SoLuong: qty,
        SanPham: prod,
      });
    }
    safeWrite(STORAGE_KEYS.CART, items);
    return { success: true, Items: items };
  }

  if (/^\/cart\/\w+$/.test(path) && method === 'PUT') {
    const id = path.split('/').pop();
    const items = getCartStore().map((i) =>
      String(i.ChiTietGioHangId) === String(id) ? { ...i, SoLuong: Math.max(1, Number(body.soLuong || 1)) } : i
    );
    safeWrite(STORAGE_KEYS.CART, items);
    return { success: true, Items: items };
  }

  if (/^\/cart\/\w+$/.test(path) && method === 'DELETE') {
    const id = path.split('/').pop();
    const items = getCartStore().filter((i) => String(i.ChiTietGioHangId) !== String(id));
    safeWrite(STORAGE_KEYS.CART, items);
    return { success: true, Items: items };
  }

  if (path === '/wishlist' && method === 'GET') return getWishlistStore();

  if (path === '/wishlist' && method === 'POST') {
    const pId = Number(body.sanPhamId || body.SanPhamId);
    const list = getWishlistStore();
    const exists = list.some((w) => w.SanPhamId === pId);
    const next = exists
      ? list.filter((w) => w.SanPhamId !== pId)
      : [
          ...list,
          {
            YeuThichId: Date.now(),
            SanPhamId: pId,
            SanPham: getProductsStore().find((p) => p.SanPhamId === pId) || MOCK_PRODUCTS[0],
          },
        ];
    safeWrite(STORAGE_KEYS.WISHLIST, next);
    return { isFavorite: !exists };
  }

  if (path === '/addresses' && method === 'GET') return getAddressesStore();

  if (path === '/addresses' && method === 'POST') {
    const addrs = getAddressesStore();
    const newAddr = {
      DiaChiId: Date.now(),
      ...body,
      LaMacDinh: addrs.length === 0 || body.LaMacDinh ? 1 : 0,
    };
    const next = newAddr.LaMacDinh === 1 ? addrs.map((a) => ({ ...a, LaMacDinh: 0 })).concat(newAddr) : [...addrs, newAddr];
    safeWrite(STORAGE_KEYS.ADDRESSES, next);
    return newAddr;
  }

  if (/^\/addresses\/\d+$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/').pop());
    let addrs = getAddressesStore();
    if (body.laMacDinh === 1 || body.LaMacDinh === 1) {
      addrs = addrs.map((a) => ({ ...a, LaMacDinh: a.DiaChiId === id ? 1 : 0 }));
    } else {
      addrs = addrs.map((a) => (a.DiaChiId === id ? { ...a, ...body } : a));
    }
    safeWrite(STORAGE_KEYS.ADDRESSES, addrs);
    return addrs.find((a) => a.DiaChiId === id);
  }

  if (/^\/addresses\/\d+$/.test(path) && method === 'DELETE') {
    const id = Number(path.split('/').pop());
    safeWrite(STORAGE_KEYS.ADDRESSES, getAddressesStore().filter((a) => a.DiaChiId !== id));
    return { success: true };
  }

  if (path === '/vouchers' && method === 'GET') return getVouchersStore();

  if (path === '/vouchers/apply' && method === 'POST') {
    const code = String(body.code || '').trim().toUpperCase();
    const voucher = getVouchersStore().find((v) => v.MaCode.toUpperCase() === code);
    if (!voucher) {
      const err = new Error(`Mã giảm giá "${code}" không tồn tại hoặc đã hết hạn.`);
      err.status = 400;
      throw err;
    }
    const cartTotal = Number(body.cartTotal || 0);
    const shippingFee = Number(body.shippingFee || 0);
    if (cartTotal < Number(voucher.DonHangToiThieu || 0)) {
      const err = new Error(
        `Đơn hàng cần tối thiểu ${Number(voucher.DonHangToiThieu).toLocaleString('vi-VN')}đ để áp dụng mã ${code}.`
      );
      err.status = 400;
      throw err;
    }
    let discountAmount = 0;
    const loai = (voucher.LoaiGiamGia || '').toLowerCase();
    if (loai === 'freeship') {
      discountAmount = Math.min(shippingFee, Number(voucher.GiaTriGiam || shippingFee));
    } else if (loai === 'phantram') {
      discountAmount = cartTotal * (Number(voucher.GiaTriGiam) / 100);
      if (voucher.GiamToiDa > 0) discountAmount = Math.min(discountAmount, Number(voucher.GiamToiDa));
    } else {
      discountAmount = Math.min(cartTotal, Number(voucher.GiaTriGiam || 0));
    }
    return {
      voucher,
      discountAmount: Math.round(discountAmount),
      isShopVoucher: Boolean(voucher.CuaHangId),
      tenCuaHang: voucher.TenCuaHang,
      message: `Áp dụng mã ${code} thành công!`,
    };
  }

  if (path === '/orders/check-cod-eligibility' && method === 'POST') {
    return { canUseCod: true, lockedShops: [], message: null };
  }

  if (path === '/orders' && method === 'GET') {
    let orders = getOrdersStore();
    if (params.status && params.status !== 'All') {
      orders = orders.filter((o) => o.TrangThaiDonHang === params.status);
    }
    return [...orders].sort((a, b) => new Date(b.NgayDat) - new Date(a.NgayDat));
  }

  if (/^\/orders\/\d+$/.test(path) && method === 'GET') {
    const id = Number(path.split('/').pop());
    return getOrdersStore().find((o) => o.DonHangId === id) || getOrdersStore()[0];
  }

  if (path === '/orders' && method === 'POST') {
    const prods = getProductsStore();
    let cartItems = getCartStore();
    let orderedItems = [];

    if (Array.isArray(body.directItems) && body.directItems.length > 0) {
      orderedItems = body.directItems.map((di) => {
        const p = prods.find((x) => x.SanPhamId === Number(di.sanPhamId)) || prods[0];
        const v = di.bienTheId ? (p.BienTheSanPhams || []).find((x) => x.BienTheId === Number(di.bienTheId)) : null;
        return { SanPham: p, BienThe: v, SoLuong: Number(di.soLuong || 1) };
      });
    } else {
      const targetIds = Array.isArray(body.itemIds) ? body.itemIds : [];
      orderedItems = targetIds.length > 0 ? cartItems.filter((i) => targetIds.includes(i.ChiTietGioHangId)) : cartItems;
      cartItems = cartItems.filter((i) => !targetIds.includes(i.ChiTietGioHangId));
      safeWrite(STORAGE_KEYS.CART, cartItems);
    }

    const subtotal = orderedItems.reduce((sum, item) => {
      const price = item.BienThe
        ? (item.BienThe.GiaKhuyenMai || item.BienThe.Gia || 0)
        : (item.SanPham.GiaKhuyenMai || item.SanPham.Gia || 0);
      return sum + price * item.SoLuong;
    }, 0);
    const discount = Number(body.soTienGiam || 0);
    const shipping = subtotal >= 250000 ? 0 : 18000;
    const total = Math.max(0, subtotal + shipping - discount);
    const newId = Math.floor(202600 + Math.random() * 9000);
    const firstShop = getShopsStore().find((s) => s.CuaHangId === orderedItems[0]?.SanPham?.CuaHangId) || getShopsStore()[0];

    const newOrder = {
      DonHangId: newId,
      MaDonHang: `BK${newId}`,
      NguoiDungId: body.userId || 101,
      CuaHangId: firstShop.CuaHangId,
      TenCuaHang: firstShop.TenCuaHang,
      TenNguoiNhan: body.tenNguoiNhan || 'Trần Thị Hoài',
      SoDienThoaiNhan: body.soDienThoaiNhan || '0396341395',
      DiaChiGiaoHang: body.diaChiGiaoHang || 'TP. Hồ Chí Minh',
      PhuongThucThanhToan: body.phuongThucThanhToan || 'COD',
      TrangThaiThanhToan: body.phuongThucThanhToan === 'ChuyenKhoan' ? 'ChoThanhToan' : 'ChuaThanhToan',
      TrangThaiDonHang: 'ChoXacNhan',
      PhiVanChuyen: shipping,
      SoTienGiam: discount,
      TongTien: total,
      NgayDat: new Date().toISOString(),
      GhiChu: body.ghiChu || '',
      ChiTietDonHangs: orderedItems.map((item, idx) => ({
        ChiTietDonHangId: newId * 10 + idx + 1,
        SanPhamId: item.SanPham.SanPhamId,
        TenSanPham: item.SanPham.TenSanPham,
        HinhAnhChinh: item.BienThe?.HinhAnh || item.SanPham.HinhAnhChinh,
        SoLuong: item.SoLuong,
        DonGia: item.BienThe
          ? (item.BienThe.GiaKhuyenMai || item.BienThe.Gia || 0)
          : (item.SanPham.GiaKhuyenMai || item.SanPham.Gia || 0),
      })),
    };

    safeWrite(STORAGE_KEYS.ORDERS, [newOrder, ...getOrdersStore()]);
    return { ...newOrder, Orders: [newOrder] };
  }

  if (/^\/orders\/\d+\/cancel$/.test(path) && method === 'POST') {
    const id = Number(path.split('/')[2]);
    safeWrite(
      STORAGE_KEYS.ORDERS,
      getOrdersStore().map((o) =>
        o.DonHangId === id ? { ...o, TrangThaiDonHang: 'DaHuy', LyDoHuy: body.lyDo || 'Khách hủy đơn' } : o
      )
    );
    return { success: true };
  }

  if (/^\/orders\/\d+\/confirm-received$/.test(path) && method === 'POST') {
    const id = Number(path.split('/')[2]);
    safeWrite(
      STORAGE_KEYS.ORDERS,
      getOrdersStore().map((o) =>
        o.DonHangId === id ? { ...o, TrangThaiDonHang: 'HoanThanh', TrangThaiThanhToan: 'DaThanhToan' } : o
      )
    );
    return { success: true };
  }

  if (/^\/orders\/\d+\/(confirm-payment|notify-transfer)$/.test(path)) {
    const id = Number(path.split('/')[2]);
    safeWrite(
      STORAGE_KEYS.ORDERS,
      getOrdersStore().map((o) => (o.DonHangId === id ? { ...o, TrangThaiThanhToan: 'DaThanhToan' } : o))
    );
    return { success: true };
  }

  if (path === '/orders/confirm-payment-bulk' && method === 'POST') {
    const ids = Array.isArray(body.orderIds) ? body.orderIds.map(Number) : [];
    safeWrite(
      STORAGE_KEYS.ORDERS,
      getOrdersStore().map((o) => (ids.includes(o.DonHangId) ? { ...o, TrangThaiThanhToan: 'DaThanhToan' } : o))
    );
    return { success: true };
  }

  // =========================================================================
  // 6. KÊNH NGƯỜI BÁN (SELLER PORTAL)
  // =========================================================================
  if (/^\/seller\/public-shop\/\d+$/.test(path) && method === 'GET') {
    const shopId = Number(path.split('/').pop());
    const shop = getShopsStore().find((s) => s.CuaHangId === shopId) || getShopsStore()[0];
    return {
      Shop: shop,
      Products: getProductsStore().filter((p) => p.CuaHangId === shop.CuaHangId),
      Vouchers: getVouchersStore().filter((v) => v.CuaHangId === shop.CuaHangId),
    };
  }

  if (path === '/seller/shop' && method === 'GET') {
    return getShopsStore()[0];
  }

  if ((path === '/seller/shop' && method === 'PUT') || (path === '/seller/register-shop' && method === 'POST')) {
    const shops = getShopsStore();
    const updated = { ...shops[0], ...body };
    safeWrite(STORAGE_KEYS.SHOPS, [updated, ...shops.slice(1)]);
    return updated;
  }

  if (path === '/seller/dashboard' && method === 'GET') {
    const shopOrders = getOrdersStore().filter((o) => o.CuaHangId === 1);
    const shopProds = getProductsStore().filter((p) => p.CuaHangId === 1);
    return {
      totalRevenue: shopOrders.reduce((s, o) => s + (o.TongTien || 0), 0),
      totalOrders: shopOrders.length,
      totalProducts: shopProds.length,
      pendingOrders: shopOrders.filter((o) => o.TrangThaiDonHang === 'ChoXacNhan').length,
      avgRating: 4.9,
    };
  }

  if (path === '/seller/products' && method === 'GET') {
    return getProductsStore().filter((p) => p.CuaHangId === 1);
  }

  if (/^\/seller\/products\/\d+$/.test(path) && method === 'GET') {
    const id = Number(path.split('/').pop());
    return getProductsStore().find((p) => p.SanPhamId === id) || getProductsStore()[0];
  }

  if (path === '/seller/products' && method === 'POST') {
    const prods = getProductsStore();
    const newP = {
      SanPhamId: Date.now(),
      CuaHangId: 1,
      TenCuaHang: 'Bookora Official Store',
      TrangThai: 'Approved',
      TrangThaiHoatDong: true,
      NgayTao: new Date().toISOString(),
      SoLuongDaBan: 0,
      DiemDanhGia: 5.0,
      ...body,
    };
    safeWrite(STORAGE_KEYS.PRODUCTS, [newP, ...prods]);
    return newP;
  }

  if (/^\/seller\/products\/\d+$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/').pop());
    const next = getProductsStore().map((p) => (p.SanPhamId === id ? { ...p, ...body } : p));
    safeWrite(STORAGE_KEYS.PRODUCTS, next);
    return next.find((p) => p.SanPhamId === id);
  }

  if (/^\/seller\/products\/\d+\/discount$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/')[3]);
    const next = getProductsStore().map((p) =>
      p.SanPhamId === id
        ? { ...p, GiaKhuyenMai: Number(body.giaKhuyenMai ?? body.GiaKhuyenMai ?? p.GiaKhuyenMai) }
        : p
    );
    safeWrite(STORAGE_KEYS.PRODUCTS, next);
    return next.find((p) => p.SanPhamId === id);
  }

  if (/^\/seller\/products\/\d+$/.test(path) && method === 'DELETE') {
    const id = Number(path.split('/').pop());
    safeWrite(STORAGE_KEYS.PRODUCTS, getProductsStore().filter((p) => p.SanPhamId !== id));
    return { success: true };
  }

  if (path === '/seller/orders' && method === 'GET') {
    return getOrdersStore().filter((o) => o.CuaHangId === 1);
  }

  if (/^\/seller\/orders\/\d+\/status$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/')[3]);
    const next = getOrdersStore().map((o) =>
      o.DonHangId === id ? { ...o, TrangThaiDonHang: body.newStatus || body.status || o.TrangThaiDonHang } : o
    );
    safeWrite(STORAGE_KEYS.ORDERS, next);
    return { success: true };
  }

  if (path === '/seller/vouchers' && method === 'GET') {
    return getVouchersStore().filter((v) => v.CuaHangId === 1);
  }

  if (path === '/seller/vouchers' && method === 'POST') {
    const newV = {
      MaGiamGiaId: Date.now(),
      CuaHangId: 1,
      IsShopVoucher: true,
      TenCuaHang: 'Bookora Official Store',
      TrangThai: true,
      ...body,
    };
    safeWrite(STORAGE_KEYS.VOUCHERS, [newV, ...getVouchersStore()]);
    return newV;
  }

  if (path === '/seller/wallet' && method === 'GET') {
    return getWalletStore();
  }

  if (path === '/seller/wallet/transactions' && method === 'GET') {
    return {
      items: [
        {
          giaoDichId: 9001,
          loaiGiaoDich: 'QuyetToan',
          soTien: 225700,
          donHangId: 202601,
          trangThai: 'HoanThanh',
          ngayTao: '2026-11-22T10:00:00Z',
          ghiChu: 'Quyết toán đơn hàng #BK202601 (đã trừ 7.5% phí sàn)',
        },
        {
          giaoDichId: 9002,
          loaiGiaoDich: 'RutTien',
          soTien: -500000,
          trangThai: 'HoanThanh',
          ngayTao: '2026-11-15T10:00:00Z',
          ghiChu: 'Rút tiền về tài khoản MB Bank 0987654321',
        },
      ],
    };
  }

  if (path === '/seller/wallet/bank' && method === 'PUT') {
    const w = getWalletStore();
    const updated = { ...w, thongTinNganHang: { ...w.thongTinNganHang, ...body } };
    safeWrite(STORAGE_KEYS.WALLET, updated);
    return updated;
  }

  if (path === '/seller/wallet/payout' && method === 'POST') {
    const w = getWalletStore();
    const amt = Number(body.soTien || body.amount || 0);
    const updatedW = { ...w, soDuKhaDung: Math.max(0, w.soDuKhaDung - amt) };
    safeWrite(STORAGE_KEYS.WALLET, updatedW);
    const newP = {
      YeuCauRutTienId: Date.now(),
      CuaHangId: 1,
      TenCuaHang: 'Bookora Official Store',
      TenChuShop: 'Bookora Official Seller',
      SoTien: amt,
      NganHang: w.thongTinNganHang.nganHang,
      SoTaiKhoan: w.thongTinNganHang.soTaiKhoan,
      TenChuTaiKhoan: w.thongTinNganHang.tenChuTaiKhoan,
      TrangThai: 'ChoDuyet',
      NgayTao: new Date().toISOString(),
    };
    safeWrite(STORAGE_KEYS.PAYOUTS, [newP, ...getPayoutsStore()]);
    return { success: true, data: newP };
  }

  if (path === '/seller/returns') return [];
  if (path === '/seller/notifications') return [];
  if (path === '/series') return [];

  // =========================================================================
  // 7. QUẢN TRỊ VIÊN (ADMIN PORTAL)
  // =========================================================================
  if (path === '/admin/dashboard' || path === '/admin/dashboard/stats') {
    const users = getUsersStore();
    const shops = getShopsStore();
    const products = getProductsStore();
    const orders = getOrdersStore();
    return {
      totalUsers: users.length,
      totalSellers: users.filter((u) => u.VaiTro === 'NguoiBan').length,
      totalCustomers: users.filter((u) => u.VaiTro === 'KhachHang').length,
      totalShops: shops.length,
      activeShops: shops.filter((s) => s.TrangThai === 1).length,
      pendingShops: 0,
      totalProducts: products.length,
      activeProducts: products.filter((p) => p.TrangThaiHoatDong !== false).length,
      pendingProducts: 0,
      totalOrders: orders.length,
      totalRevenue: orders.reduce((s, o) => s + (o.TongTien || 0), 0),
      pendingComplaints: 0,
      pendingReturns: 0,
      orderStatusCounts: {
        HoanThanh: orders.filter((o) => o.TrangThaiDonHang === 'HoanThanh').length,
        ChoXacNhan: orders.filter((o) => o.TrangThaiDonHang === 'ChoXacNhan').length,
        DangGiao: orders.filter((o) => o.TrangThaiDonHang === 'DangGiao').length,
        DaHuy: orders.filter((o) => o.TrangThaiDonHang === 'DaHuy').length,
      },
      topBooks: [...products].sort((a, b) => (b.SoLuongDaBan || 0) - (a.SoLuongDaBan || 0)).slice(0, 5),
      topShops: shops,
    };
  }

  if (path === '/admin/users' && method === 'GET') {
    let users = getUsersStore();
    if (params.role && params.role !== 'all') {
      users = users.filter((u) => u.VaiTro === params.role);
    }
    if (params.search) {
      const kw = normalizeText(params.search);
      users = users.filter(
        (u) => normalizeText(u.HoTen).includes(kw) || normalizeText(u.Email).includes(kw)
      );
    }
    return users;
  }

  if (path === '/admin/users' && method === 'POST') {
    const users = getUsersStore();
    const newU = { NguoiDungId: Date.now(), TrangThai: true, NgayTao: new Date().toISOString(), ...body };
    safeWrite(STORAGE_KEYS.USERS, [newU, ...users]);
    return newU;
  }

  if (/^\/admin\/users\/\d+\/toggle-lock$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/')[3]);
    const next = getUsersStore().map((u) => (u.NguoiDungId === id ? { ...u, TrangThai: !u.TrangThai } : u));
    safeWrite(STORAGE_KEYS.USERS, next);
    return { success: true };
  }

  if (path === '/admin/shops' && method === 'GET') return getShopsStore();

  if (/^\/admin\/shops\/\d+\/toggle-lock$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/')[3]);
    const next = getShopsStore().map((s) => (s.CuaHangId === id ? { ...s, TrangThai: s.TrangThai === 1 ? 0 : 1 } : s));
    safeWrite(STORAGE_KEYS.SHOPS, next);
    return { success: true };
  }

  if (path === '/admin/products' && method === 'GET') return getProductsStore();
  if (path === '/admin/products/pending' && method === 'GET') return [];

  if (/^\/admin\/products\/\d+\/toggle-visibility$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/')[3]);
    const next = getProductsStore().map((p) =>
      p.SanPhamId === id ? { ...p, TrangThaiHoatDong: !p.TrangThaiHoatDong } : p
    );
    safeWrite(STORAGE_KEYS.PRODUCTS, next);
    return { success: true };
  }

  if (path === '/admin/orders' && method === 'GET') return getOrdersStore();

  if (/^\/admin\/orders\/\d+\/status$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/')[3]);
    const next = getOrdersStore().map((o) =>
      o.DonHangId === id ? { ...o, TrangThaiDonHang: body.status || body.newStatus || o.TrangThaiDonHang } : o
    );
    safeWrite(STORAGE_KEYS.ORDERS, next);
    return { success: true };
  }

  if (/^\/admin\/orders\/\d+\/confirm-payment$/.test(path) && method === 'PUT') {
    const id = Number(path.split('/')[3]);
    safeWrite(
      STORAGE_KEYS.ORDERS,
      getOrdersStore().map((o) => (o.DonHangId === id ? { ...o, TrangThaiThanhToan: 'DaThanhToan' } : o))
    );
    return { success: true };
  }

  if (path === '/admin/vouchers' && method === 'GET') return getVouchersStore();

  if (path === '/admin/vouchers' && method === 'POST') {
    const newV = { MaGiamGiaId: Date.now(), TrangThai: true, ...body };
    safeWrite(STORAGE_KEYS.VOUCHERS, [newV, ...getVouchersStore()]);
    return newV;
  }

  if (/^\/admin\/vouchers\/\d+$/.test(path) && method === 'DELETE') {
    const id = Number(path.split('/').pop());
    safeWrite(STORAGE_KEYS.VOUCHERS, getVouchersStore().filter((v) => v.MaGiamGiaId !== id));
    return { success: true };
  }

  if (path === '/admin/commission/stats' && method === 'GET') {
    const orders = getOrdersStore();
    const gmv = orders.reduce((s, o) => s + (o.TongTien || 0), 0);
    const rate = 7.5;
    const totalComm = Math.round(gmv * (rate / 100));
    return {
      rate,
      totalCompletedOrders: orders.filter((o) => o.TrangThaiDonHang === 'HoanThanh').length,
      settledOrdersCount: orders.filter((o) => o.TrangThaiDonHang === 'HoanThanh').length,
      escrowOrdersCount: orders.filter((o) => o.TrangThaiDonHang !== 'HoanThanh' && o.TrangThaiDonHang !== 'DaHuy').length,
      totalGmv: gmv,
      totalCommissionRevenue: totalComm,
      pendingCommissionRevenue: 10800,
      totalExpectedCommission: totalComm + 10800,
      thisMonthCommissionRevenue: totalComm,
      thisMonthPendingCommission: 10800,
      thisMonthGmv: gmv,
      thisMonthOrders: orders.length,
      monthlyStats: [],
      recentOrders: orders.slice(0, 5),
      topShops: getShopsStore(),
      rateAuditLogs: [],
      periods: [{ id: '1', name: 'Kỳ hiện tại (7.5%)', rate: 7.5 }],
      currentPeriodId: '1',
    };
  }

  if (path === '/admin/payouts' && method === 'GET') {
    const list = getPayoutsStore();
    return {
      items: list,
      stats: {
        totalRequests: list.length,
        pendingCount: list.filter((p) => p.TrangThai === 'ChoDuyet').length,
        pendingAmount: list.filter((p) => p.TrangThai === 'ChoDuyet').reduce((s, p) => s + p.SoTien, 0),
        completedCount: list.filter((p) => p.TrangThai === 'HoanThanh').length,
        completedAmount: list.filter((p) => p.TrangThai === 'HoanThanh').reduce((s, p) => s + p.SoTien, 0),
        rejectedCount: 0,
        undisbursedAmount: 1850000,
        totalAvailable: 1850000,
        totalEscrow: 320000,
        totalDebtAmount: 0,
        debtShopsCount: 0,
      },
    };
  }

  if (path === '/admin/payouts/shops-balance' && method === 'GET') {
    return {
      items: getShopsStore().map((s) => ({
        CuaHangId: s.CuaHangId,
        TenCuaHang: s.TenCuaHang,
        SoDuKhaDung: 1850000,
        SoDuKyQuy: 320000,
        CongNoSan: 0,
      })),
      stats: {
        totalShops: getShopsStore().length,
        debtShopsCount: 0,
        totalDebtAmount: 0,
        positiveShopsCount: getShopsStore().length,
        totalPositiveAmount: 1850000,
      },
    };
  }

  // =========================================================================
  // 8. REVIEWS, NOTIFICATIONS, CHAT, CONTACT, AI
  // =========================================================================
  if (path.startsWith('/reviews/eligibility/')) {
    return { canReview: true, hasPurchased: true, reason: '' };
  }

  if (path === '/reviews' && method === 'POST') {
    const pId = Number(body.sanPhamId || body.SanPhamId);
    const prods = getProductsStore().map((p) => {
      if (p.SanPhamId !== pId) return p;
      const newRev = {
        DanhGiaId: Date.now(),
        TenNguoiDung: 'Bạn đọc Bookora',
        SoSao: Number(body.soSao || body.SoSao || 5),
        NoiDung: body.noiDung || body.NoiDung || '',
        NgayTao: new Date().toISOString(),
      };
      return { ...p, DanhGia: [newRev, ...(p.DanhGia || [])] };
    });
    safeWrite(STORAGE_KEYS.PRODUCTS, prods);
    return { DanhGiaId: Date.now(), success: true };
  }

  if (path === '/notifications' && method === 'GET') {
    return [
      {
        ThongBaoId: 1,
        TieuDe: 'Chào mừng đến với Bookora Demo!',
        NoiDung: 'Bạn đang trải nghiệm Bookora với dữ liệu mẫu (hỗ trợ Khách hàng, Người bán & Admin).',
        DaDoc: false,
        NgayTao: new Date().toISOString(),
      },
    ];
  }

  if (path.startsWith('/shop-chat/conversations')) {
    return getShopsStore().slice(0, 1).map((s) => ({
      CuaHangId: s.CuaHangId,
      TenCuaHang: s.TenCuaHang,
      Logo: s.Logo,
      LastMessage: 'Shop sẵn sàng hỗ trợ bạn chọn truyện!',
      LastMessageTime: new Date().toISOString(),
      UnreadCount: 0,
      IsOnline: true,
    }));
  }

  if (path.startsWith('/shop-chat/messages/')) return { Messages: [] };

  if (path === '/ai/chat' && method === 'POST') {
    return {
      reply:
        'Xin chào! Mình là trợ lý Bookora (chế độ Demo). Bạn có thể gõ tên truyện như "Conan", "Chú Thuật Hồi Chiến", "Solo Leveling" trên thanh tìm kiếm hoặc dùng mã BOOKORA20K khi thanh toán nhé!',
    };
  }

  if (path === '/chatbot/message' && method === 'POST') {
    return {
      success: true,
      reply: 'Trợ lý Quản trị Bookora (Demo): Hệ thống hiện có 3 gian hàng, 14 sản phẩm đang mở bán và 2 đơn hàng mẫu.',
    };
  }

  if (path === '/contact' && method === 'POST') {
    return { success: true, message: 'Cảm ơn bạn! Yêu cầu hỗ trợ đã được ghi nhận (Chế độ Demo).' };
  }

  if (path === '/complaints' || path === '/returns') {
    return { success: true, message: 'Đã ghi nhận yêu cầu thành công (Chế độ Demo).' };
  }

  if (path.startsWith('/admin')) {
    return [];
  }

  return [];
}
