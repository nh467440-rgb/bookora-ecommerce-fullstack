import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Tag,
  Ticket,
  CreditCard,
  Truck,
  ShieldCheck,
  ChevronLeft,
  CheckCircle,
  QrCode,
  Clock,
  DollarSign,
  AlertCircle,
  X,
  Sparkles,
  Copy,
  Check,
  Store,
  ShoppingBag,
  Lock,
  LogIn,
  UserPlus,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { customerApi } from '../../../services/customerApi.js';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useCart } from '../../../contexts/CartContext.jsx';
import { useSystemConfig } from '../../../contexts/SystemConfigContext.jsx';
import { VIETNAM_PROVINCES } from './vietnamAddressData.js';
import styles from './Checkout.module.css';

export default function Checkout({
  selectedItemIds = [],
  buyNowItem = null,
  onBack,
  onOrderSuccess
}) {
  const { user } = useAuth();
  const { cart, fetchCart, showToast } = useCart();
  const { freeshipMin } = useSystemConfig();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);

  // Address inputs with cascading Vietnam dropdowns
  const [TenNguoiNhan, setTenNguoiNhan] = useState(user?.HoTen || '');
  const [SoDienThoai, setSoDienThoai] = useState(user?.SoDienThoai || '');
  const [selectedProvinceName, setSelectedProvinceName] = useState('Hà Nội');
  const [selectedDistrictName, setSelectedDistrictName] = useState('Quận Cầu Giấy');
  const [selectedWardName, setSelectedWardName] = useState('Phường Dịch Vọng Hậu');
  const [DiaChiChiTiet, setDiaChiChiTiet] = useState('');

  // Voucher state:
  // 1. Từng Shop có thể áp dụng 1 voucher của Shop đó (ngay dưới sản phẩm của shop)
  // 2. Toàn Sàn Bookora / Freeship có thể áp dụng 1 voucher toàn sàn
  const [voucherCode, setVoucherCode] = useState('');
  const [modalInputCode, setModalInputCode] = useState('');
  const [appliedShopVouchers, setAppliedShopVouchers] = useState({}); // { [shopId]: { voucher, discountAmount } }
  const [appliedPlatformVoucher, setAppliedPlatformVoucher] = useState(null);
  const [platformDiscountAmount, setPlatformDiscountAmount] = useState(0);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [systemVouchers, setSystemVouchers] = useState([]);
  const [expandedShopVouchers, setExpandedShopVouchers] = useState({});

  const toggleExpandShopVouchers = (shopId) => {
    setExpandedShopVouchers((prev) => ({
      ...prev,
      [shopId]: !prev[shopId]
    }));
  };

  // Lấy danh sách mã voucher đã lưu từ trang VoucherHub
  const savedVouchersStorageKey = `saved_vouchers_${user?.NguoiDungId || 'guest'}`;
  const savedVoucherCodes = useMemo(() => {
    try {
      const raw = localStorage.getItem(savedVouchersStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }, [user, showVoucherModal]);

  // Payment method & QR state (U034)
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [activePaymentConfigs, setActivePaymentConfigs] = useState([]);
  const [loadingPaymentConfigs, setLoadingPaymentConfigs] = useState(true);
  const [codEligibility, setCodEligibility] = useState({
    canUseCod: true,
    lockedShops: [],
    message: null,
    loading: false,
  });
  const [ghiChu, setGhiChu] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [createdOrderData, setCreatedOrderData] = useState(null);
  const [copiedBank, setCopiedBank] = useState(false);

  // Lấy danh sách Quận / Huyện dựa trên Tỉnh đã chọn
  const availableDistricts = useMemo(() => {
    const prov = VIETNAM_PROVINCES.find((p) => p.name === selectedProvinceName);
    return prov ? prov.districts : [];
  }, [selectedProvinceName]);

  // Lấy danh sách Phường / Xã dựa trên Huyện đã chọn
  const availableWards = useMemo(() => {
    const dist = availableDistricts.find((d) => d.name === selectedDistrictName);
    return dist ? dist.wards : [];
  }, [availableDistricts, selectedDistrictName]);

  const handleProvinceChange = (e) => {
    const provName = e.target.value;
    setSelectedProvinceName(provName);
    const prov = VIETNAM_PROVINCES.find((p) => p.name === provName);
    if (prov && prov.districts.length > 0) {
      setSelectedDistrictName(prov.districts[0].name);
      setSelectedWardName(prov.districts[0].wards[0] || '');
    }
  };

  const handleDistrictChange = (e) => {
    const distName = e.target.value;
    setSelectedDistrictName(distName);
    const dist = availableDistricts.find((d) => d.name === distName);
    if (dist && dist.wards.length > 0) {
      setSelectedWardName(dist.wards[0]);
    }
  };

  // Lấy dữ liệu BuyNow hoặc SelectedItemIds bền vững từ props hoặc sessionStorage khi F5
  const effectiveBuyNowItem = useMemo(() => {
    if (buyNowItem && buyNowItem.product) return buyNowItem;
    try {
      const saved = sessionStorage.getItem('bookora_buy_now_item');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }, [buyNowItem]);

  const effectiveSelectedItemIds = useMemo(() => {
    if (selectedItemIds && selectedItemIds.length > 0) return selectedItemIds;
    try {
      const saved = sessionStorage.getItem('bookora_checkout_item_ids');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }, [selectedItemIds]);

  // Xác định danh sách món hàng cần mua: Nếu có buyNowItem thì ưu tiên, ngược lại lấy từ giỏ
  const itemsToBuy = useMemo(() => {
    if (effectiveBuyNowItem && effectiveBuyNowItem.product) {
      const p = effectiveBuyNowItem.product;
      const v = effectiveBuyNowItem.variantDetails || p.SelectedVariant || null;
      return [
        {
          ChiTietGioHangId: 'buynow_' + p.SanPhamId + (effectiveBuyNowItem.bienTheId ? '_' + effectiveBuyNowItem.bienTheId : ''),
          SanPhamId: p.SanPhamId,
          BienTheId: effectiveBuyNowItem.bienTheId || p.BienTheId || null,
          BienThe: v ? {
            BienTheId: effectiveBuyNowItem.bienTheId || p.BienTheId,
            TenPhanLoai: v.TenPhanLoai || v.TenBienThe || [v.GiaTri1 || v.giaTri1, v.GiaTri2 || v.giaTri2].filter(Boolean).join(', '),
            Gia: v.Gia ?? v.gia ?? p.Gia,
            GiaKhuyenMai: v.GiaKhuyenMai ?? v.giaKhuyenMai ?? p.GiaKhuyenMai,
            SoLuongTon: v.SoLuongTon ?? v.soLuongTon ?? p.SoLuongTon,
            HinhAnh: v.HinhAnh ?? v.hinhAnh ?? p.HinhAnhChinh
          } : null,
          SoLuong: effectiveBuyNowItem.quantity || 1,
          SanPham: p,
        },
      ];
    }
    const allItems = cart?.Items || [];
    const filtered = effectiveSelectedItemIds.length > 0
      ? allItems.filter((i) => effectiveSelectedItemIds.includes(i.ChiTietGioHangId))
      : allItems;

    // Lọc chỉ lấy các tác phẩm hợp lệ (còn tồn kho và đang mở bán)
    return filtered.filter((i) => {
      const p = i.SanPham;
      if (!p) return false;
      const stock = i.BienThe?.SoLuongTon ?? p.SoLuongTon ?? 0;
      const isOutOfStock = stock <= 0;
      const isInactive =
        p.TrangThaiHoatDong === false ||
        (p.TrangThai &&
          p.TrangThai !== 'Approved' &&
          p.TrangThai !== 'DaDuyet' &&
          p.TrangThai !== 'DangBan');
      return !isOutOfStock && !isInactive;
    });
  }, [effectiveBuyNowItem, cart?.Items, effectiveSelectedItemIds]);

  // Phân nhóm sản phẩm theo từng Shop để hiển thị và áp dụng mã giảm giá riêng của từng shop
  const shopGroups = useMemo(() => {
    const map = {};
    itemsToBuy.forEach((item) => {
      const p = item.SanPham;
      const shopId = p?.CuaHangId || p?.CuaHang?.CuaHangId || 0;
      const shopName = p?.TenCuaHang || p?.CuaHang?.TenCuaHang || (shopId > 0 ? `Gian Hàng #${shopId}` : 'Gian Hàng Chưa Gắn Shop');
      const shopProvince = p?.TinhThanh || p?.TinhThanhCuaHang || p?.CuaHang?.TinhThanh || '';
      const shopDistrict = p?.QuanHuyen || p?.CuaHang?.QuanHuyen || '';
      const shopAddress = p?.DiaChiCuaHang || p?.CuaHang?.DiaChi || '';
      if (!map[shopId]) {
        map[shopId] = {
          shopId,
          shopName,
          shopProvince,
          shopDistrict,
          shopAddress,
          items: [],
          shopTotal: 0,
        };
      }
      const price = item.BienThe
        ? (item.BienThe.GiaKhuyenMai || item.BienThe.Gia || 0)
        : (p ? (p.GiaKhuyenMai || p.Gia || 0) : 0);
      map[shopId].items.push(item);
      map[shopId].shopTotal += price * item.SoLuong;
    });
    return Object.values(map);
  }, [itemsToBuy]);

  // Xác định Tỉnh / Thành phố nhận hàng của Người mua
  const currentAddr = addresses.find((a) => a.DiaChiId === selectedAddressId);
  const buyerProvince = useMemo(() => {
    if (currentAddr) {
      if (currentAddr.TinhThanh) return currentAddr.TinhThanh;
      if (currentAddr.DiaChiChiTiet) {
        const matched = VIETNAM_PROVINCES.find((p) => currentAddr.DiaChiChiTiet.toLowerCase().includes(p.name.toLowerCase()));
        if (matched) return matched.name;
        const parts = currentAddr.DiaChiChiTiet.split(',');
        if (parts.length > 0) return parts[parts.length - 1].trim();
      }
    }
    return selectedProvinceName || 'Hà Nội';
  }, [currentAddr, selectedProvinceName]);

  // Tính phí vận chuyển theo từng Shop dựa trên địa chỉ kho của shop và địa chỉ nhận của người mua:
  // - Nội tỉnh (cùng tỉnh/thành): 18.000đ
  // - Liên tỉnh (khác tỉnh/thành): 32.000đ
  // - Đơn hàng từ shop >= 250.000đ: MIỄN PHÍ VẬN CHUYỂN (0đ)
  const shopShippingFees = useMemo(() => {
    const normalize = (str) =>
      (str || '')
        .toLowerCase()
        .replace('tp.', '')
        .replace('thành phố', '')
        .replace('tỉnh', '')
        .trim();

    const fees = {};
    const minFree = Number(freeshipMin) || 250000;
    const freeK = minFree >= 1000 ? `${(minFree / 1000).toLocaleString()}k` : `${minFree.toLocaleString()}đ`;
    shopGroups.forEach((group) => {
      if (group.shopTotal >= minFree) {
        fees[group.shopId] = {
          fee: 0,
          isFree: true,
          label: `0đ (Freeship đơn ≥ ${freeK})`,
          reason: `Miễn phí vận chuyển (Đơn shop ≥ ${Number(minFree).toLocaleString()}đ)`,
          isSameProvince: false,
        };
        return;
      }

      const sProv = normalize(group.shopProvince);
      const bProv = normalize(buyerProvince);

      let fee = 22000;
      let isSame = false;
      let label = '22.000đ';
      let reason = 'Vận chuyển tiêu chuẩn';

      if (sProv && bProv) {
        if (sProv === bProv || sProv.includes(bProv) || bProv.includes(sProv)) {
          fee = 18000;
          isSame = true;
          label = '18.000đ (Nội tỉnh)';
          reason = `Nội tỉnh (${group.shopProvince || buyerProvince})`;
        } else {
          fee = 32000;
          isSame = false;
          label = '32.000đ (Liên tỉnh)';
          reason = `Liên tỉnh (${group.shopProvince} → ${buyerProvince})`;
        }
      } else if (group.shopProvince) {
        reason = `Kho: ${group.shopProvince}`;
      }

      fees[group.shopId] = {
        fee,
        isFree: false,
        label,
        reason,
        isSameProvince: isSame,
      };
    });
    return fees;
  }, [shopGroups, buyerProvince]);

  // Tự động kiểm tra và cập nhật lại mã giảm giá của từng shop nếu giỏ hàng thay đổi
  useEffect(() => {
    setAppliedShopVouchers((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [sIdStr, data] of Object.entries(prev)) {
        const sId = Number(sIdStr);
        const group = shopGroups.find((g) => g.shopId === sId);
        if (!group) {
          delete next[sId];
          changed = true;
          continue;
        }
        const min = Number(data.voucher.DonHangToiThieu || 0);
        if (group.shopTotal < min) {
          delete next[sId];
          changed = true;
          continue;
        }
        // Tính lại mức giảm của shop
        let disc = 0;
        const loai = (data.voucher.LoaiGiamGia || '').toLowerCase();
        const val = Number(data.voucher.GiaTriGiam || 0);
        if (loai === 'phantram' || loai === '%') {
          disc = group.shopTotal * (val / 100);
          if (data.voucher.GiamToiDa && Number(data.voucher.GiamToiDa) > 0 && disc > Number(data.voucher.GiamToiDa)) {
            disc = Number(data.voucher.GiamToiDa);
          }
        } else {
          disc = val;
        }
        disc = Math.min(disc, group.shopTotal);
        if (disc !== data.discountAmount) {
          next[sId] = { ...data, discountAmount: disc };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [shopGroups]);

  // Tổng tiền giảm của tất cả các Shop
  const totalShopDiscount = useMemo(() => {
    return Object.values(appliedShopVouchers).reduce(
      (acc, curr) => acc + (curr.discountAmount || 0),
      0
    );
  }, [appliedShopVouchers]);

  const rawItemTotal = itemsToBuy.reduce((acc, curr) => {
    const p = curr.SanPham;
    const price = curr.BienThe ? (curr.BienThe.GiaKhuyenMai || curr.BienThe.Gia || 0) : (p ? (p.GiaKhuyenMai || p.Gia || 0) : 0);
    return acc + price * curr.SoLuong;
  }, 0);

  // Tiền hàng thực tế sau khi trừ các mã giảm giá của Shop (dùng để xét điều kiện voucher Toàn Sàn)
  const tienHangSauShop = useMemo(() => {
    return Math.max(0, rawItemTotal - totalShopDiscount);
  }, [rawItemTotal, totalShopDiscount]);

  // Phí vận chuyển tổng hợp từ tất cả các shop trong đơn hàng
  const baseShippingFee = useMemo(() => {
    return Object.values(shopShippingFees).reduce((acc, curr) => acc + (curr.fee || 0), 0);
  }, [shopShippingFees]);

  // Tự động kiểm tra và cập nhật lại mức giảm giá của Voucher Toàn Sàn nếu giỏ hàng hoặc phí ship thay đổi
  useEffect(() => {
    if (!appliedPlatformVoucher) return;
    const min = Number(appliedPlatformVoucher.DonHangToiThieu || 0);
    if (tienHangSauShop < min) {
      setAppliedPlatformVoucher(null);
      setPlatformDiscountAmount(0);
      showToast(
        `Đơn hàng còn ${tienHangSauShop.toLocaleString('vi-VN')}đ sau mã Shop, không còn đủ điều kiện áp dụng mã sàn ${appliedPlatformVoucher.MaCode} (Tối thiểu ${min.toLocaleString('vi-VN')}đ).`,
        'warning'
      );
      return;
    }

    const loai = (appliedPlatformVoucher.LoaiGiamGia || '').toLowerCase();
    const val = Number(appliedPlatformVoucher.GiaTriGiam || 0);
    if (loai === 'freeship' || appliedPlatformVoucher.IsFreeship) {
      const disc = val > 0 ? Math.min(baseShippingFee, val) : baseShippingFee;
      setPlatformDiscountAmount(disc);
    } else if (loai === 'phantram' || loai === '%') {
      let disc = tienHangSauShop * (val / 100);
      const maxDisc = Number(appliedPlatformVoucher.GiamToiDa || 0);
      if (maxDisc > 0 && disc > maxDisc) {
        disc = maxDisc;
      }
      disc = Math.min(disc, tienHangSauShop);
      setPlatformDiscountAmount(disc);
    } else {
      setPlatformDiscountAmount(Math.min(val, tienHangSauShop));
    }
  }, [appliedPlatformVoucher, rawItemTotal, tienHangSauShop, totalShopDiscount, baseShippingFee]);

  const isPlatformFreeship = appliedPlatformVoucher?.IsFreeship || appliedPlatformVoucher?.LoaiGiamGia === 'Freeship';
  const effectiveShippingFee = isPlatformFreeship ? Math.max(0, baseShippingFee - platformDiscountAmount) : baseShippingFee;
  const totalItemDiscount = totalShopDiscount + (isPlatformFreeship ? 0 : platformDiscountAmount);
  const discountAmount = totalShopDiscount + platformDiscountAmount;
  const finalTotal = Math.max(0, rawItemTotal + effectiveShippingFee - totalItemDiscount);

  useEffect(() => {
    async function loadAddresses() {
      if (!user || !user.NguoiDungId) {
        setAddresses([]);
        return;
      }
      try {
        const data = await customerApi.getAddresses(user.NguoiDungId);
        setAddresses(data || []);
        const defaultAddr = (data || []).find((a) => a.LaMacDinh === 1) || (data || [])[0];
        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.DiaChiId);
        } else {
          setShowNewAddressForm(true);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadAddresses();
  }, [user]);

  useEffect(() => {
    async function loadVouchers() {
      try {
        const res = await customerApi.getVouchers(user?.NguoiDungId);
        const list = Array.isArray(res) ? res : (res?.data || []);
        setSystemVouchers(list);
      } catch (err) {
        console.error('Lỗi tải mã giảm giá:', err);
      }
    }
    loadVouchers();
  }, [user]);

  // Tải danh sách phương thức thanh toán đang kích hoạt từ Admin (SQL Server thật)
  useEffect(() => {
    async function loadActivePayments() {
      setLoadingPaymentConfigs(true);
      try {
        const res = await customerApi.getActivePaymentConfigs();
        const list = Array.isArray(res) ? res : (res?.data || []);
        setActivePaymentConfigs(list);
      } catch (err) {
        console.error('Lỗi tải cấu hình thanh toán:', err);
      } finally {
        setLoadingPaymentConfigs(false);
      }
    }
    loadActivePayments();
  }, []);

  // Tìm phương thức Chuyển khoản VietQR đang được Admin cấu hình và kích hoạt
  const activeTransferMethod = useMemo(() => {
    return activePaymentConfigs.find(
      (c) => c.LoaiPhuongThuc === 'ChuyenKhoan' && (c.TrangThai === 1 || c.TrangThai === true)
    );
  }, [activePaymentConfigs]);

  // Kiểm tra hạn mức công nợ âm của từng Shop trong đơn hàng:
  // Nếu có bất kỳ Shop nào nợ sàn > 200.000đ thì tạm khóa COD và ép chuyển sang VietQR
  useEffect(() => {
    const shopIds = shopGroups.map((g) => g.shopId).filter(Boolean);
    if (shopIds.length === 0) return;

    let isMounted = true;
    setCodEligibility((prev) => ({ ...prev, loading: true }));

    customerApi
      .checkCodEligibility(shopIds)
      .then((res) => {
        if (!isMounted) return;
        const data = res?.data || res;
        const canUseCod = data?.canUseCod !== false;
        const lockedShops = data?.lockedShops || [];
        setCodEligibility({
          canUseCod,
          lockedShops,
          message: data?.message || null,
          loading: false,
        });

        if (!canUseCod) {
          setPaymentMethod('ChuyenKhoan');
        }
      })
      .catch((err) => {
        console.error('Lỗi kiểm tra tính khả dụng COD:', err);
        if (isMounted) {
          setCodEligibility((prev) => ({ ...prev, loading: false }));
        }
      });

    return () => {
      isMounted = false;
    };
  }, [shopGroups]);

  // Nếu Admin chưa cấu hình tài khoản ngân hàng nào thì tự động chuyển về COD (nếu COD không bị khóa)
  useEffect(() => {
    if (!loadingPaymentConfigs && !activeTransferMethod && paymentMethod === 'ChuyenKhoan' && codEligibility.canUseCod) {
      setPaymentMethod('COD');
    }
  }, [loadingPaymentConfigs, activeTransferMethod, paymentMethod, codEligibility.canUseCod]);

  // Áp dụng trực tiếp mã của shop ngay dưới sản phẩm của shop đó
  const handleApplyShopVoucher = (shopId, voucher) => {
    if (voucher.DaSuDung || voucher.daSuDung) {
      showToast('Mã này bạn đã sử dụng', 'error');
      return;
    }
    const group = shopGroups.find((g) => g.shopId === shopId);
    if (!group) {
      showToast('Không tìm thấy gian hàng tương ứng trong đơn hàng', 'error');
      return;
    }
    const minOrder = Number(voucher.DonHangToiThieu || 0);
    if (group.shopTotal < minOrder) {
      showToast(
        `Mã của "${group.shopName}" yêu cầu tổng tiền mua truyện của shop này đạt tối thiểu ${minOrder.toLocaleString()}đ (hiện có: ${group.shopTotal.toLocaleString()}đ)`,
        'error'
      );
      return;
    }

    let disc = 0;
    const loai = (voucher.LoaiGiamGia || '').toLowerCase();
    const val = Number(voucher.GiaTriGiam || 0);
    if (loai === 'phantram' || loai === '%') {
      disc = group.shopTotal * (val / 100);
      if (voucher.GiamToiDa && Number(voucher.GiamToiDa) > 0 && disc > Number(voucher.GiamToiDa)) {
        disc = Number(voucher.GiamToiDa);
      }
    } else {
      disc = val;
    }
    disc = Math.min(disc, group.shopTotal);

    setAppliedShopVouchers((prev) => ({
      ...prev,
      [shopId]: { voucher, discountAmount: disc },
    }));
    showToast(
      `Áp dụng mã Shop "${group.shopName}" (${voucher.MaCode}): giảm ${disc.toLocaleString()}đ tiền truyện của shop!`,
      'success'
    );
  };

  const handleRemoveShopVoucher = (shopId) => {
    const group = shopGroups.find((g) => g.shopId === shopId);
    setAppliedShopVouchers((prev) => {
      const next = { ...prev };
      delete next[shopId];
      return next;
    });
    showToast(`Đã gỡ mã giảm giá của gian hàng "${group?.shopName || 'Shop'}"`, 'info');
  };

  // Danh sách CHỈ gồm các Voucher của Sàn (CuaHangId null hoặc <= 0)
  const platformVouchers = useMemo(() => {
    return systemVouchers.filter((v) => {
      const isShop = Boolean(
        (v.CuaHangId && Number(v.CuaHangId) > 0) ||
        v.IsShopVoucher === true ||
        v.IsShopVoucher === 1
      );
      return !isShop;
    });
  }, [systemVouchers]);

  // Kiểm tra điều kiện và tạo lý do giải thích chi tiết nếu mã Sàn chưa đủ điều kiện
  const checkPlatformVoucherEligibility = (v) => {
    if (v.DaSuDung || v.daSuDung) {
      return {
        isEligible: false,
        reason: 'Mã này bạn đã sử dụng',
      };
    }

    const min = Number(v.DonHangToiThieu ?? v.min ?? 0);
    const now = new Date();

    if (v.NgayBatDau) {
      const start = new Date(v.NgayBatDau);
      if (!isNaN(start) && now < start) {
        return {
          isEligible: false,
          reason: `Mã chưa đến ngày áp dụng (bắt đầu từ ${new Date(v.NgayBatDau).toLocaleDateString('vi-VN')})`,
        };
      }
    }

    if (v.NgayKetThuc) {
      const end = new Date(v.NgayKetThuc);
      if (!isNaN(end) && now > end) {
        return {
          isEligible: false,
          reason: 'Mã đã hết hạn sử dụng',
        };
      }
    }

    if (v.SoLuotSuDung && v.SoLuotDaSuDung >= v.SoLuotSuDung) {
      return {
        isEligible: false,
        reason: 'Mã đã hết lượt sử dụng trên hệ thống',
      };
    }

    const isFreeship = (v.LoaiGiamGia || '').toLowerCase() === 'freeship' || v.IsFreeship;

    if (tienHangSauShop < min) {
      const diff = min - tienHangSauShop;
      const reason = totalShopDiscount > 0
        ? `Cần thêm ${diff.toLocaleString('vi-VN')}đ tiền hàng sau mã Shop (Tối thiểu ${min.toLocaleString('vi-VN')}đ)`
        : `Cần mua thêm ${diff.toLocaleString('vi-VN')}đ tiền hàng (Đơn tối thiểu ${min.toLocaleString('vi-VN')}đ)`;
      return {
        isEligible: false,
        reason,
        diff,
      };
    }

    if (isFreeship && baseShippingFee <= 0) {
      return {
        isEligible: false,
        reason: 'Đơn hàng hiện tại đã được miễn phí vận chuyển',
      };
    }

    return {
      isEligible: true,
      reason: '',
    };
  };

  const handleSelectPlatformVoucher = (v) => {
    if (v.DaSuDung || v.daSuDung) {
      showToast('Mã này bạn đã sử dụng', 'error');
      return;
    }

    const { isEligible, reason } = checkPlatformVoucherEligibility(v);
    if (!isEligible) {
      showToast(reason || 'Đơn hàng chưa đủ điều kiện áp dụng mã này', 'error');
      return;
    }

    const loai = (v.LoaiGiamGia || '').toLowerCase();
    const val = Number(v.GiaTriGiam || 0);
    let disc = 0;

    if (loai === 'freeship' || v.IsFreeship) {
      disc = val > 0 ? Math.min(baseShippingFee, val) : baseShippingFee;
    } else if (loai === 'phantram' || loai === '%') {
      disc = tienHangSauShop * (val / 100);
      const maxDisc = Number(v.GiamToiDa || 0);
      if (maxDisc > 0 && disc > maxDisc) {
        disc = maxDisc;
      }
      disc = Math.min(disc, tienHangSauShop);
    } else {
      disc = Math.min(val, tienHangSauShop);
    }

    setAppliedPlatformVoucher(v);
    setPlatformDiscountAmount(disc);
    showToast(`Đã áp dụng mã Toàn Sàn (${v.MaCode}): giảm ${disc.toLocaleString('vi-VN')}đ!`, 'success');
    setShowVoucherModal(false);
  };

  const handleRemovePlatformVoucher = () => {
    const code = appliedPlatformVoucher?.MaCode;
    setAppliedPlatformVoucher(null);
    setPlatformDiscountAmount(0);
    showToast(`Đã gỡ mã toàn sàn (${code})`, 'info');
  };

  const handleApplyManualPlatformCode = async () => {
    const code = modalInputCode.trim().toUpperCase();
    if (!code) {
      showToast('Vui lòng nhập mã voucher sàn', 'warning');
      return;
    }

    // 1. Kiểm tra trong platformVouchers đã tải về
    const foundVoucher = platformVouchers.find(
      (v) => (v.MaCode || '').toUpperCase() === code
    );

    if (foundVoucher) {
      if (foundVoucher.DaSuDung || foundVoucher.daSuDung) {
        showToast('Mã này bạn đã sử dụng', 'error');
        return;
      }
      handleSelectPlatformVoucher(foundVoucher);
      setModalInputCode('');
      return;
    }

    // 2. Kiểm tra xem có phải mã của shop không để thông báo rõ ràng
    const foundShopVoucher = systemVouchers.find(
      (v) => (v.MaCode || '').toUpperCase() === code && ((v.CuaHangId && Number(v.CuaHangId) > 0) || v.IsShopVoucher)
    );
    if (foundShopVoucher) {
      if (foundShopVoucher.DaSuDung || foundShopVoucher.daSuDung) {
        showToast('Mã này bạn đã sử dụng', 'error');
        return;
      }
      showToast(
        `Mã "${code}" là mã riêng của gian hàng "${foundShopVoucher.TenCuaHang || 'Shop'}". Vui lòng áp dụng ở phần sản phẩm của Shop tương ứng.`,
        'error'
      );
      return;
    }

    // 3. Nếu chưa có trong danh sách nạp sẵn, gọi API server xác thực
    try {
      const res = await customerApi.applyVoucher({
        code,
        userId: user?.NguoiDungId,
        cartTotal: tienHangSauShop,
        shippingFee: baseShippingFee,
      });

      if (res.isShopVoucher || (res.voucher?.CuaHangId && Number(res.voucher.CuaHangId) > 0)) {
        showToast(
          `Mã "${code}" là mã của gian hàng "${res.tenCuaHang || 'Shop'}". Vui lòng áp dụng ở mục gian hàng tương ứng.`,
          'error'
        );
        return;
      }

      setAppliedPlatformVoucher(res.voucher);
      setPlatformDiscountAmount(res.discountAmount || 0);
      showToast(res.message || `Đã áp dụng mã Toàn Sàn Bookora (${code}) thành công!`, 'success');
      setModalInputCode('');
      setShowVoucherModal(false);
    } catch (err) {
      showToast(err.message || `Mã "${code}" không hợp lệ hoặc chưa đủ điều kiện`, 'error');
    }
  };

  const handleApplyVoucherCode = async (codeToApply) => {
    const targetCode = (codeToApply || voucherCode).trim().toUpperCase();
    if (!targetCode) return;

    // 1. Kiểm tra nếu là mã Sàn trong platformVouchers
    const foundPlatformVoucher = platformVouchers.find(
      (v) => (v.MaCode || '').toUpperCase() === targetCode
    );
    if (foundPlatformVoucher) {
      if (foundPlatformVoucher.DaSuDung || foundPlatformVoucher.daSuDung) {
        showToast('Mã này bạn đã sử dụng', 'error');
        return;
      }
      handleSelectPlatformVoucher(foundPlatformVoucher);
      setVoucherCode('');
      return;
    }

    // 2. Kiểm tra nếu là mã của Shop
    const foundShopVoucher = systemVouchers.find(
      (v) => (v.MaCode || '').toUpperCase() === targetCode && ((v.CuaHangId && Number(v.CuaHangId) > 0) || v.IsShopVoucher)
    );
    if (foundShopVoucher) {
      if (foundShopVoucher.DaSuDung || foundShopVoucher.daSuDung) {
        showToast('Mã này bạn đã sử dụng', 'error');
        return;
      }
      const sId = Number(foundShopVoucher.CuaHangId);
      const group = shopGroups.find((g) => g.shopId === sId);
      if (!group) {
        showToast(`Mã "${targetCode}" là mã của gian hàng "${foundShopVoucher.TenCuaHang || 'Shop'}". Đơn hàng không có sản phẩm của shop này.`, 'error');
        return;
      }
      handleApplyShopVoucher(sId, { ...foundShopVoucher, CuaHangId: sId });
      setVoucherCode('');
      return;
    }

    try {
      const cartItemsPayload = itemsToBuy.map(item => ({
        SanPhamId: item.SanPhamId,
        CuaHangId: item.SanPham?.CuaHangId || item.SanPham?.CuaHang?.CuaHangId || 0,
        Price: item.BienThe
          ? (item.BienThe.GiaKhuyenMai || item.BienThe.Gia || 0)
          : (item.SanPham?.GiaKhuyenMai || item.SanPham?.Gia || 0),
        Quantity: item.SoLuong || 1,
      }));

      const res = await customerApi.applyVoucher({
        code: targetCode,
        userId: user?.NguoiDungId,
        cartTotal: tienHangSauShop,
        shippingFee: baseShippingFee,
        items: cartItemsPayload,
      });

      const isShopVoucherResult = Boolean(
        res.isShopVoucher ||
        res.voucher?.IsShopVoucher ||
        (res.voucher?.CuaHangId && Number(res.voucher.CuaHangId) > 0) ||
        targetCode === 'SHOP'
      );

      if (isShopVoucherResult) {
        const sId = (res.shopId && Number(res.shopId) > 0)
          ? Number(res.shopId)
          : (res.voucher?.CuaHangId && Number(res.voucher.CuaHangId) > 0 ? Number(res.voucher.CuaHangId) : 0);
        if (sId <= 0) {
          showToast('Không xác định được gian hàng phát hành mã giảm giá này!', 'error');
          return;
        }
        const group = shopGroups.find((g) => g.shopId === sId);
        if (!group) {
          showToast(
            `Mã giảm giá này do gian hàng "${res.tenCuaHang || 'Shop'}" phát hành và CHỈ áp dụng cho sản phẩm của shop này. Đơn hàng hiện tại không có truyện của shop.`,
            'error'
          );
          return;
        }
        setAppliedShopVouchers((prev) => ({
          ...prev,
          [sId]: { voucher: res.voucher, discountAmount: res.discountAmount || 0 },
        }));
        showToast(res.message || `Đã áp dụng mã Shop "${group.shopName || res.tenCuaHang}"!`, 'success');
      } else {
        setAppliedPlatformVoucher(res.voucher);
        setPlatformDiscountAmount(res.discountAmount || 0);
        showToast(res.message || 'Đã áp dụng mã Toàn Sàn Bookora thành công!', 'success');
      }
      setVoucherCode('');
      setShowVoucherModal(false);
    } catch (err) {
      showToast(err.message || 'Mã giảm giá không hợp lệ', 'error');
    }
  };

  const handleCreateNewAddress = async (e) => {
    e.preventDefault();
    if (!user || !user.NguoiDungId) {
      showToast('Vui lòng đăng nhập hoặc đăng ký tài khoản để lưu địa chỉ', 'error');
      return;
    }
    if (!TenNguoiNhan.trim() || !SoDienThoai.trim() || !DiaChiChiTiet.trim()) {
      showToast('Vui lòng điền đủ họ tên, SĐT và số nhà cụ thể', 'error');
      return;
    }
    try {
      const newAddr = await customerApi.addAddress({
        userId: user.NguoiDungId,
        TenNguoiNhan: TenNguoiNhan.trim(),
        SoDienThoai: SoDienThoai.trim(),
        TinhThanh: selectedProvinceName,
        QuanHuyen: selectedDistrictName,
        PhuongXa: selectedWardName,
        DiaChiChiTiet: DiaChiChiTiet.trim(),
        LaMacDinh: 1,
      });
      setAddresses([newAddr, ...addresses]);
      setSelectedAddressId(newAddr.DiaChiId);
      setShowNewAddressForm(false);
      showToast('Đã lưu địa chỉ nhận hàng thành công');
    } catch (err) {
      showToast(err.message || 'Lỗi thêm địa chỉ', 'error');
    }
  };

  const handlePlaceOrder = async () => {
    if (!user || !user.NguoiDungId) {
      showToast('Khách vãng lai cần đăng nhập hoặc đăng ký tài khoản để đặt hàng!', 'error');
      navigate('/login?redirect=/checkout');
      return;
    }

    if (itemsToBuy.length === 0) {
      showToast('Không có sản phẩm nào để đặt hàng', 'error');
      return;
    }

    const currentAddr = addresses.find((a) => a.DiaChiId === selectedAddressId);
    if (!currentAddr && !DiaChiChiTiet.trim()) {
      showToast('Vui lòng chọn hoặc thêm địa chỉ nhận hàng', 'error');
      return;
    }

    if (!codEligibility.canUseCod && paymentMethod === 'COD') {
      showToast(
        codEligibility.message || 'Gian hàng trong đơn hiện tạm khóa hình thức COD do vượt hạn mức công nợ. Vui lòng thanh toán qua Chuyển khoản VietQR.',
        'error'
      );
      setPaymentMethod('ChuyenKhoan');
      return;
    }

    setSubmitting(true);
    try {
      const fullAddressStr = currentAddr
        ? `${currentAddr.DiaChiChiTiet}, ${currentAddr.PhuongXa}, ${currentAddr.QuanHuyen}, ${currentAddr.TinhThanh}`
        : `${DiaChiChiTiet.trim()}, ${selectedWardName}, ${selectedDistrictName}, ${selectedProvinceName}`;

      const shopVouchersPayload = Object.entries(appliedShopVouchers).map(([sId, val]) => ({
        shopId: Number(sId),
        voucherId: val.voucher.MaGiamGiaId,
      }));
      const firstShopVoucher = Object.values(appliedShopVouchers)[0]?.voucher;

      const payload = {
        userId: user.NguoiDungId,
        email: user.Email || user.email || '',
        diaChiId: selectedAddressId,
        tinhThanh: buyerProvince,
        tenNguoiNhan: currentAddr ? currentAddr.TenNguoiNhan : TenNguoiNhan.trim(),
        soDienThoaiNhan: currentAddr ? currentAddr.SoDienThoai : SoDienThoai.trim(),
        diaChiGiaoHang: fullAddressStr,
        phuongThucThanhToan: paymentMethod,
        ghiChu,
        maGiamGiaId: firstShopVoucher?.MaGiamGiaId || appliedPlatformVoucher?.MaGiamGiaId || null,
        shopVoucherId: firstShopVoucher?.MaGiamGiaId || null,
        shopVouchers: shopVouchersPayload,
        platformVoucherId: appliedPlatformVoucher?.MaGiamGiaId || null,
        soTienGiam: discountAmount,
        // Nếu là mua ngay thì gửi DirectItems và không xóa giỏ hàng
        itemIds: effectiveBuyNowItem ? [] : itemsToBuy.map((i) => i.ChiTietGioHangId),
        directItems: effectiveBuyNowItem && effectiveBuyNowItem.product ? [{
          sanPhamId: effectiveBuyNowItem.product.SanPhamId,
          soLuong: effectiveBuyNowItem.quantity || 1,
          bienTheId: effectiveBuyNowItem.bienTheId || effectiveBuyNowItem.product.BienTheId || null
        }] : null,
      };

      // Lưu lại số tiền thanh toán thực tế của đơn hàng trước khi fetchCart làm rỗng giỏ hàng
      const currentFinalTotal = Math.max(1000, Math.round(Number(finalTotal || 0)));

      const res = await customerApi.createOrder(payload);
      await fetchCart();

      if (paymentMethod === 'ChuyenKhoan') {
        const orderId = res?.DonHangId || res?.donHangId || (res?.Orders && res.Orders[0]?.DonHangId) || (res?.Orders && res.Orders[0]?.donHangId) || 1;
        const serverTotal = Number(res?.TongTien ?? res?.tongTien ?? 0);
        const resolvedAmount = serverTotal > 0 ? Math.round(serverTotal) : currentFinalTotal;
        const orderIds = res?.Orders ? res.Orders.map(o => o.DonHangId || o.donHangId).filter(Boolean) : [orderId];

        setCreatedOrderData({
          ...res,
          DonHangId: orderId,
          OrderIds: orderIds,
          TongTien: resolvedAmount,
        });
        setShowQrModal(true);
      } else {
        showToast('Đặt hàng thành công! Đơn hàng đang được người bán chuẩn bị.');
        if (onOrderSuccess) onOrderSuccess(res.DonHangId || (res?.Orders && res.Orders[0]?.DonHangId));
      }
    } catch (err) {
      showToast(err.message || 'Lỗi khi đặt hàng', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const [notifyingTransfer, setNotifyingTransfer] = useState(false);
  const handleCompleteTransfer = async () => {
    if (!createdOrderData?.DonHangId) {
      setShowQrModal(false);
      return;
    }
    setNotifyingTransfer(true);
    try {
      if (createdOrderData.OrderIds && createdOrderData.OrderIds.length > 1) {
        await customerApi.confirmPaymentBulk(createdOrderData.OrderIds);
      } else {
        await customerApi.confirmPayment(createdOrderData.DonHangId);
      }
      showToast('Xác nhận thanh toán thành công! Người bán đã có thể tiếp nhận và chuẩn bị hàng.', 'success');
    } catch (err) {
      console.warn('Lỗi xác nhận thanh toán:', err);
      try {
        await customerApi.notifyTransfer(createdOrderData.DonHangId);
      } catch (e) {}
      showToast('Đã ghi nhận thanh toán đơn hàng.', 'success');
    } finally {
      setNotifyingTransfer(false);
      setShowQrModal(false);
      if (onOrderSuccess) onOrderSuccess(createdOrderData.DonHangId);
    }
  };

  const handleCloseQrModal = () => {
    setShowQrModal(false);
    showToast('Đơn hàng đã được tạo. Bạn có thể thanh toán sau trong mục Lịch sử đơn mua.', 'info');
    if (onOrderSuccess) onOrderSuccess(createdOrderData?.DonHangId);
  };

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedBank(true);
    setTimeout(() => setCopiedBank(false), 2000);
  };

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto my-12 p-8 sm:p-12 bg-white rounded-3xl border border-slate-200 shadow-sm text-center space-y-6">
        <div className="w-20 h-20 bg-orange-50 text-[#ef7a34] rounded-3xl flex items-center justify-center mx-auto shadow-inner ring-8 ring-orange-50/50">
          <Lock className="w-10 h-10" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900">
            Vui lòng đăng nhập để đặt hàng
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            Để bảo vệ quyền lợi người mua, bảo hiểm đổi trả và theo dõi trạng thái đơn hàng thời gian thực, Bookora yêu cầu bạn đăng nhập hoặc đăng ký tài khoản trước khi thanh toán.
          </p>
        </div>

        <div className="p-4 bg-orange-50/70 border border-orange-200 rounded-2xl text-xs text-orange-950 text-left space-y-1.5">
          <p className="font-bold flex items-center gap-1.5 text-orange-800">
            <CheckCircle className="w-4 h-4 text-[#ef7a34]" /> Sản phẩm trong đơn của bạn đang được giữ nguyên
          </p>
          <p className="text-slate-600 pl-5.5">
            Toàn bộ các tác phẩm bạn đã chọn mua sẽ được tự động bảo lưu và chuyển thẳng vào màn hình thanh toán ngay sau khi bạn đăng nhập hoặc tạo tài khoản thành công.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/login?redirect=/checkout')}
            className="w-full sm:w-auto px-7 py-3.5 bg-[#ef7a34] hover:bg-[#d96520] text-white rounded-2xl text-sm font-bold shadow-lg shadow-orange-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <LogIn className="w-4 h-4" />
            <span>Đăng Nhập Ngay</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/register?redirect=/checkout')}
            className="w-full sm:w-auto px-7 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tạo Tài Khoản Mới</span>
          </button>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="w-full sm:w-auto px-5 py-3.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-2xl text-sm font-medium transition-all cursor-pointer"
            >
              Quay lại giỏ hàng
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:text-orange-600 transition-colors shadow-2xs"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 font-display">
            Xác Nhận & Thanh Toán Đơn Hàng
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Kiểm tra thông tin giao hàng, áp dụng voucher và lựa chọn hình thức thanh toán
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Forms */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Address Section (U033) */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-orange-500" />
                Địa Chỉ Nhận Hàng
              </h2>
              <button
                type="button"
                onClick={() => setShowNewAddressForm(!showNewAddressForm)}
                className="text-xs text-orange-600 font-bold hover:underline"
              >
                {showNewAddressForm ? 'Chọn từ sổ địa chỉ có sẵn' : '+ Thêm địa chỉ mới'}
              </button>
            </div>

            {showNewAddressForm ? (
              <form onSubmit={handleCreateNewAddress} noValidate className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Họ và tên người nhận *
                    </label>
                    <input
                      type="text"
                      value={TenNguoiNhan}
                      onChange={(e) => setTenNguoiNhan(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Số điện thoại nhận hàng *
                    </label>
                    <input
                      type="tel"
                      value={SoDienThoai}
                      onChange={(e) => setSoDienThoai(e.target.value)}
                      placeholder="0912345678"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {/* 3-Level Cascading Dropdowns: Tỉnh/Thành -> Quận/Huyện -> Phường/Xã */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Tỉnh / Thành phố *
                    </label>
                    <select
                      value={selectedProvinceName}
                      onChange={handleProvinceChange}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 font-medium"
                    >
                      {VIETNAM_PROVINCES.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Quận / Huyện *
                    </label>
                    <select
                      value={selectedDistrictName}
                      onChange={handleDistrictChange}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 font-medium"
                    >
                      {availableDistricts.map((d) => (
                        <option key={d.name} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Phường / Xã *
                    </label>
                    <select
                      value={selectedWardName}
                      onChange={(e) => setSelectedWardName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 font-medium"
                    >
                      {availableWards.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Địa chỉ chi tiết (Số nhà, tên ngõ, tòa nhà) *
                  </label>
                  <input
                    type="text"
                    value={DiaChiChiTiet}
                    onChange={(e) => setDiaChiChiTiet(e.target.value)}
                    placeholder="Ví dụ: Số 26 Ngõ 102 Khuất Duy Tiến"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-orange-500 focus:outline-none"
                    required
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewAddressForm(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-md transition-all"
                  >
                    Lưu & Chọn Địa Chỉ Này
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-2.5">
                {addresses.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    Bạn chưa có địa chỉ nào được lưu. Hãy bấm "+ Thêm địa chỉ mới".
                  </div>
                ) : (
                  addresses.map((addr) => (
                    <label
                      key={addr.DiaChiId}
                      className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                        selectedAddressId === addr.DiaChiId
                          ? 'bg-orange-50/70 border-orange-400 ring-2 ring-orange-400/20'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                      }`}
                    >
                      <input
                        type="radio"
                        name="selectedAddress"
                        checked={selectedAddressId === addr.DiaChiId}
                        onChange={() => setSelectedAddressId(addr.DiaChiId)}
                        className="mt-1 text-orange-500 accent-orange-500"
                      />
                      <div className="text-xs space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-800">{addr.TenNguoiNhan}</span>
                          <span className="text-slate-500 font-semibold">({addr.SoDienThoai})</span>
                          {addr.LaMacDinh === 1 && (
                            <span className="bg-orange-100 text-orange-700 px-2 py-0.2 rounded-full text-[10px] font-bold">
                              Mặc định
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600">
                          {addr.DiaChiChiTiet}, {addr.PhuongXa}, {addr.QuanHuyen}, {addr.TinhThanh}
                        </p>
                      </div>
                    </label>
                  ))
                )}
              </div>
            )}
          </div>

          {/* 2. Danh Sách Sản Phẩm Theo Gian Hàng (U036) & Mã Giảm Giá Của Từng Shop */}
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-orange-500" />
                <span>Danh Sách Truyện Đặt Mua ({itemsToBuy.length} món từ {shopGroups.length} gian hàng)</span>
              </h2>
              {effectiveBuyNowItem && (
                <span className="text-[10px] bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full font-bold">
                  Mua Ngay Trực Tiếp
                </span>
              )}
            </div>

            {shopGroups.map((group) => {
              const shopVouchers = systemVouchers.filter((v) => {
                const isShop = Boolean(
                  (v.CuaHangId && Number(v.CuaHangId) > 0) ||
                  v.IsShopVoucher === true ||
                  v.IsShopVoucher === 1
                );
                if (!isShop) return false;
                const vShopId = Number(v.CuaHangId);
                return vShopId > 0 && vShopId === group.shopId;
              });
              const appliedForShop = appliedShopVouchers[group.shopId];

              return (
                <div
                  key={group.shopId}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4 transition-all"
                >
                  {/* Tiêu đề Gian Hàng */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-slate-100 gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center font-bold">
                        <Store className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-slate-900">
                            {group.shopName}
                          </span>
                          <span className="text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.2 rounded-full">
                            Gian hàng đối tác
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {group.items.length} tác phẩm • Tiền truyện: {group.shopTotal.toLocaleString()}đ
                        </span>
                      </div>
                    </div>

                    {/* Vận chuyển & Kho gửi hàng */}
                    {shopShippingFees[group.shopId] && (
                      <div className="flex items-center gap-2 text-xs self-start sm:self-auto bg-slate-50 border border-slate-200/70 px-3 py-1.5 rounded-xl">
                        <Truck className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                        <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2">
                          <span className="text-[11px] text-slate-500">
                            Kho gửi: <strong className="text-slate-700 font-semibold">{group.shopProvince || 'Chưa thiết lập'}</strong>
                          </span>
                          <span className="hidden sm:inline text-slate-300">•</span>
                          <span className={shopShippingFees[group.shopId].isFree ? 'font-bold text-emerald-600' : 'font-bold text-slate-800'}>
                            Phí ship: {shopShippingFees[group.shopId].label}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Danh sách các sản phẩm của Shop này */}
                  <div className="divide-y divide-slate-100">
                    {group.items.map((item) => {
                      const p = item.SanPham;
                      if (!p) return null;
                      const price = item.BienThe ? (item.BienThe.GiaKhuyenMai || item.BienThe.Gia || 0) : (p.GiaKhuyenMai || p.Gia || 0);
                      const img = item.BienThe?.HinhAnh || p.HinhAnhChinh || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=100&auto=format&fit=crop&q=80';
                      const variantText = item.BienThe?.TenPhanLoai || [item.BienThe?.GiaTri1, item.BienThe?.GiaTri2].filter(Boolean).join(' - ');
                      return (
                        <div key={item.ChiTietGioHangId} className="py-3 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={img}
                              alt=""
                              className="w-12 h-16 object-cover rounded-xl border border-slate-200 flex-shrink-0"
                            />
                            <div>
                              <h4 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-1">
                                {p.TenSanPham}
                              </h4>
                              {variantText && (
                                <span className="inline-block text-[11px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium mt-0.5">
                                  Phân loại: {variantText}
                                </span>
                              )}
                              <span className="text-xs text-slate-400 block mt-0.5">
                                {price.toLocaleString()}đ x {item.SoLuong} cuốn
                              </span>
                            </div>
                          </div>
                          <span className="text-xs sm:text-sm font-black text-slate-800">
                            {(price * item.SoLuong).toLocaleString()}đ
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* KHU VỰC HIỆN MÃ GIẢM GIÁ CỦA SHOP (DẠNG HÀNG COMPACT GỌN GÀNG, THU GỌN MÃ CHƯA ĐỦ ĐIỀU KIỆN) */}
                  <div className="mt-2 pt-2.5 border-t border-slate-100 bg-gradient-to-br from-amber-50/50 to-orange-50/30 -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 p-3 sm:p-4 rounded-b-3xl space-y-2.5">
                    {/* Header khu vực voucher shop */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-amber-200/50">
                      <div className="flex items-center gap-2">
                        <Tag className="w-4 h-4 text-orange-500 shrink-0" />
                        <div className="flex items-center gap-1.5 flex-wrap text-xs">
                          <span className="font-bold text-slate-800">Mã ưu đãi của Shop:</span>
                          <span className="font-extrabold text-orange-700 flex items-center gap-1">
                            <Store className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                            {group.shopName}
                          </span>
                          <span className="text-[10px] text-slate-500 bg-white/80 border border-amber-200/80 px-1.5 py-0.2 rounded font-medium">
                            Tiền hàng: {group.shopTotal.toLocaleString('vi-VN')}đ
                          </span>
                        </div>
                      </div>

                      {appliedForShop ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-lg flex items-center gap-1">
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            Đang giảm: -{appliedForShop.discountAmount.toLocaleString('vi-VN')}đ ({appliedForShop.voucher.MaCode})
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveShopVoucher(group.shopId)}
                            className="text-[11px] text-rose-600 hover:text-rose-700 font-bold hover:underline cursor-pointer px-1 py-0.5"
                          >
                            Gỡ bỏ
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          Chưa chọn mã
                        </span>
                      )}
                    </div>

                    {/* Danh sách các mã giảm giá của shop */}
                    {shopVouchers.length === 0 ? (
                      <div className="py-2 px-3 bg-white/70 rounded-xl border border-dashed border-amber-200/60 text-center text-xs text-slate-400">
                        Gian hàng này hiện chưa phát hành mã giảm giá nào
                      </div>
                    ) : (() => {
                      const isExpanded = !!expandedShopVouchers[group.shopId];

                      // Phân loại: Mã đủ điều kiện / đang dùng & Mã chưa đủ điều kiện
                      const eligibleVouchers = [];
                      const ineligibleVouchers = [];

                      shopVouchers.forEach((v) => {
                        const minOrder = Number(v.DonHangToiThieu ?? 0);
                        const isEligible = group.shopTotal >= minOrder;
                        const isUsed = Boolean(v.DaSuDung || v.daSuDung);
                        if (isEligible && !isUsed) {
                          eligibleVouchers.push(v);
                        } else {
                          ineligibleVouchers.push(v);
                        }
                      });

                      // Sắp xếp mã đủ điều kiện: mã đang dùng lên đầu, sau đó đến mã đã lưu, rồi đến mức giảm cao nhất
                      eligibleVouchers.sort((a, b) => {
                        const codeA = a.MaCode || a.code;
                        const codeB = b.MaCode || b.code;
                        const isAppliedA = appliedForShop?.voucher?.MaCode === codeA ? 1 : 0;
                        const isAppliedB = appliedForShop?.voucher?.MaCode === codeB ? 1 : 0;
                        if (isAppliedA !== isAppliedB) return isAppliedB - isAppliedA;

                        const aSaved = savedVoucherCodes.includes(codeA) ? 1 : 0;
                        const bSaved = savedVoucherCodes.includes(codeB) ? 1 : 0;
                        if (aSaved !== bSaved) return bSaved - aSaved;

                        return Number(b.GiaTriGiam || 0) - Number(a.GiaTriGiam || 0);
                      });

                      // Sắp xếp mã chưa đủ điều kiện: mã cần mua thêm ít nhất lên đầu
                      ineligibleVouchers.sort((a, b) => {
                        const minA = Number(a.DonHangToiThieu ?? 0);
                        const minB = Number(b.DonHangToiThieu ?? 0);
                        return minA - minB;
                      });

                      // Danh sách hiển thị
                      const visibleIneligible = isExpanded
                        ? ineligibleVouchers
                        : eligibleVouchers.length > 0
                        ? []
                        : ineligibleVouchers.slice(0, 1);
                      const hiddenCount = ineligibleVouchers.length - visibleIneligible.length;

                      const renderVoucherRow = (v) => {
                        const code = v.MaCode || v.code;
                        const isSaved = savedVoucherCodes.includes(code);
                        const minOrder = Number(v.DonHangToiThieu ?? 0);
                        const isEligible = group.shopTotal >= minOrder;
                        const isApplied = appliedForShop?.voucher?.MaCode === code;
                        const isUsed = Boolean(v.DaSuDung || v.daSuDung);
                        const neededMore = Math.max(0, minOrder - group.shopTotal);

                        let previewDiscount = 0;
                        const loai = (v.LoaiGiamGia || '').toLowerCase();
                        const val = Number(v.GiaTriGiam || 0);
                        if (loai === 'phantram' || loai === '%') {
                          previewDiscount = group.shopTotal * (val / 100);
                          if (v.GiamToiDa && Number(v.GiamToiDa) > 0 && previewDiscount > Number(v.GiamToiDa)) {
                            previewDiscount = Number(v.GiamToiDa);
                          }
                        } else {
                          previewDiscount = val;
                        }
                        previewDiscount = Math.min(previewDiscount, group.shopTotal);

                        const discountText = (loai === 'phantram' || loai === '%')
                          ? `Giảm ${val}%`
                          : `Giảm ${(val >= 1000 ? `${(val / 1000).toLocaleString('vi-VN')}k` : `${val}đ`)}`;
                        const capText = v.GiamToiDa && Number(v.GiamToiDa) > 0
                          ? ` (tối đa ${(Number(v.GiamToiDa) / 1000).toLocaleString('vi-VN')}k)`
                          : '';

                        return (
                          <div
                            key={v.MaGiamGiaId || code}
                            className={`px-3 py-2 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-all ${
                              isApplied
                                ? 'bg-emerald-50/95 border-emerald-400 ring-1 ring-emerald-400/30 shadow-2xs'
                                : isEligible
                                ? isSaved
                                  ? 'bg-amber-50/80 border-amber-300 hover:border-amber-400'
                                  : 'bg-white border-orange-200 hover:border-orange-300 shadow-2xs'
                                : 'bg-slate-50/80 border-slate-200 opacity-60'
                            }`}
                          >
                            {/* Thông tin mã: Code + Mức giảm + Điều kiện ngắn gọn */}
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <span className="font-mono font-black text-xs text-orange-700 bg-orange-100/90 px-2 py-0.5 rounded-md border border-orange-200 shrink-0">
                                {code}
                              </span>
                              {isSaved && (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded shrink-0">
                                  ⭐ Đã lưu
                                </span>
                              )}
                              <span className="font-extrabold text-xs text-slate-800 shrink-0">
                                {discountText}{capText}
                              </span>

                              <span className="text-[11px] text-slate-400 hidden sm:inline">•</span>

                              <span className="text-[11px] text-slate-500 shrink-0">
                                Đơn từ {minOrder > 0 ? `${(minOrder / 1000).toLocaleString('vi-VN')}k` : '0đ'}
                              </span>

                              {isUsed ? (
                                <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200 shrink-0">
                                  Đã dùng
                                </span>
                              ) : !isEligible ? (
                                <span className="text-[11px] text-rose-600 font-semibold shrink-0">
                                  (Mua thêm {neededMore >= 1000 ? `${(neededMore / 1000).toLocaleString('vi-VN')}k` : `${neededMore}đ`})
                                </span>
                              ) : (
                                <span className="text-[11px] text-emerald-700 font-bold shrink-0 hidden md:inline">
                                  (Giảm {previewDiscount.toLocaleString('vi-VN')}đ)
                                </span>
                              )}
                            </div>

                            {/* Cột thao tác Áp dụng / Đang dùng */}
                            <div className="shrink-0 flex items-center justify-end">
                              {isApplied ? (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveShopVoucher(group.shopId)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1"
                                  title="Nhấn để bỏ áp dụng mã này"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Đang dùng</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!isEligible || isUsed}
                                  onClick={() => handleApplyShopVoucher(group.shopId, v)}
                                  className="px-3 py-1 bg-orange-500 hover:bg-orange-600 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95"
                                >
                                  {isUsed ? 'Đã dùng' : isEligible ? 'Áp dụng' : 'Chưa đủ'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      };

                      return (
                        <div className="space-y-1.5">
                          {/* Các mã đủ điều kiện */}
                          {eligibleVouchers.map(renderVoucherRow)}

                          {/* Các mã chưa đủ điều kiện hiển thị */}
                          {visibleIneligible.map(renderVoucherRow)}

                          {/* Nút Xem thêm / Thu gọn các mã chưa đủ điều kiện */}
                          {hiddenCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => toggleExpandShopVouchers(group.shopId)}
                              className="w-full py-1.5 px-3 text-center text-xs font-semibold text-slate-500 hover:text-orange-600 hover:bg-orange-50/50 rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer border border-dashed border-amber-300/80 bg-white/60 mt-1"
                            >
                              <span>Xem thêm {hiddenCount} mã khác của shop (chưa đủ điều kiện)</span>
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          ) : isExpanded && ineligibleVouchers.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => toggleExpandShopVouchers(group.shopId)}
                              className="w-full py-1.5 px-3 text-center text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors flex items-center justify-center gap-1 cursor-pointer mt-1"
                            >
                              <span>Thu gọn bớt mã</span>
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3. Payment Method (U034) */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-extrabold text-slate-900 pb-3 border-b border-slate-100 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-orange-500" />
              Phương Thức Thanh Toán
            </h2>

            <div className="space-y-2.5">
              {!codEligibility.canUseCod ? (
                <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50/90 text-amber-900 space-y-2 shadow-xs">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-extrabold text-xs uppercase tracking-wider text-amber-900">
                      Giới hạn phương thức thanh toán
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200 text-amber-900">
                      Đã Ẩn COD
                    </span>
                  </div>
                  <p className="text-xs text-amber-900 font-medium leading-relaxed">
                    Đơn hàng có sản phẩm từ gian hàng{' '}
                    <span className="font-bold underline text-amber-950">
                      {codEligibility.lockedShops.map((s) => s.shopName).join(', ')}
                    </span>{' '}
                    hiện chỉ hỗ trợ thanh toán trực tuyến (tạm khóa hình thức nhận hàng COD do vượt hạn mức công nợ).
                  </p>
                  <p className="text-[11px] text-amber-800 font-semibold bg-white/80 p-2.5 rounded-xl border border-amber-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Quý khách vui lòng chọn thanh toán qua <strong>Chuyển khoản VietQR</strong> bên dưới để hoàn tất đặt hàng.</span>
                  </p>
                </div>
              ) : (
                <label
                  className={`flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    paymentMethod === 'COD'
                      ? 'bg-orange-50/70 border-orange-400 ring-2 ring-orange-400/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'COD'}
                    onChange={() => setPaymentMethod('COD')}
                    className="accent-orange-500"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-800 block">Thanh toán khi nhận hàng (COD)</span>
                    <span className="text-slate-500">Khách được kiểm tra hàng trước khi thanh toán cho shipper</span>
                  </div>
                </label>
              )}

              {activeTransferMethod ? (
                <label
                  className={`flex items-center gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    paymentMethod === 'ChuyenKhoan'
                      ? 'bg-orange-50/70 border-orange-400 ring-2 ring-orange-400/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'ChuyenKhoan'}
                    onChange={() => setPaymentMethod('ChuyenKhoan')}
                    className="accent-orange-500"
                  />
                  <div className="text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-800">
                        {activeTransferMethod.TenPhuongThuc || 'Chuyển khoản Ngân hàng (Mã VietQR 24/7)'}
                      </span>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.2 rounded">
                        Khuyên dùng
                      </span>
                    </div>
                    <span className="text-slate-500">
                      STK: {activeTransferMethod.SoTaiKhoan} ({activeTransferMethod.NganHangHoacVi}) • Quét mã QR tự động điền tiền và nội dung
                    </span>
                  </div>
                </label>
              ) : (
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 opacity-70 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <span className="font-bold text-slate-500 block">Chuyển khoản Ngân hàng (VietQR)</span>
                    <span className="text-amber-700 font-medium">
                      Sàn chưa cấu hình tài khoản nhận thanh toán trực tuyến (Vui lòng chọn COD)
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Ghi chú cho đơn hàng</label>
              <textarea
                value={ghiChu}
                onChange={(e) => setGhiChu(e.target.value)}
                placeholder="Ví dụ: Giao giờ hành chính, gọi trước khi giao, bọc bóng khí cẩn thận..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs h-18 resize-none focus:ring-2 focus:ring-orange-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Voucher & Summary */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-24 max-h-[calc(100vh-6rem)] lg:overflow-y-auto no-scrollbar">
          {/* Voucher Box (Hỗ trợ 2 mã đồng thời: 1 Voucher Shop + 1 Voucher Toàn Sàn) */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-orange-500" /> Mã Giảm Giá Bookora
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModalInputCode('');
                  setShowVoucherModal(true);
                }}
                className="text-xs font-bold text-orange-600 hover:text-orange-700 hover:underline flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {appliedPlatformVoucher ? 'Đổi mã' : 'Chọn mã'} ({platformVouchers.length})
                </span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                placeholder="Nhập mã giảm giá..."
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs uppercase font-bold focus:ring-2 focus:ring-orange-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleApplyVoucherCode()}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                Áp dụng
              </button>
            </div>

            {/* Danh sách các mã voucher đang được áp dụng */}
            <div className="space-y-2">
              {/* Các mã Voucher của Shop */}
              {Object.entries(appliedShopVouchers).map(([sId, data]) => {
                const group = shopGroups.find((g) => g.shopId === Number(sId));
                return (
                  <div
                    key={sId}
                    className="p-3 bg-amber-50/90 rounded-xl border border-amber-200 text-xs flex items-center justify-between text-amber-900 animate-in fade-in"
                  >
                    <div>
                      <span className="font-bold block flex items-center gap-1">
                        🏪 Voucher Shop: {group?.shopName || 'Shop'} ({data.voucher.MaCode})
                      </span>
                      <span className="text-[11px] text-amber-800">
                        Giảm {data.discountAmount.toLocaleString()}đ (áp dụng cho truyện của shop này)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveShopVoucher(Number(sId))}
                      className="text-amber-800 hover:text-red-600 text-xs font-bold px-2 py-1 hover:bg-amber-100 rounded-lg cursor-pointer"
                    >
                      Gỡ bỏ
                    </button>
                  </div>
                );
              })}

              {/* Mã Voucher Toàn Sàn */}
              {appliedPlatformVoucher && (
                <div className="p-3 bg-emerald-50/90 rounded-xl border border-emerald-200 text-xs flex items-center justify-between text-emerald-900 animate-in fade-in">
                  <div>
                    <span className="font-bold block flex items-center gap-1">
                      🎟️ Voucher Toàn Sàn: Bookora ({appliedPlatformVoucher.MaCode})
                    </span>
                    <span className="text-[11px] text-emerald-800">
                      {isPlatformFreeship
                        ? `Miễn phí vận chuyển ${platformDiscountAmount.toLocaleString()}đ`
                        : `Giảm ${platformDiscountAmount.toLocaleString()}đ toàn đơn hàng`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedPlatformVoucher(null);
                      setPlatformDiscountAmount(0);
                    }}
                    className="text-emerald-800 hover:text-red-600 text-xs font-bold px-2 py-1 hover:bg-emerald-100 rounded-lg cursor-pointer"
                  >
                    Gỡ bỏ
                  </button>
                </div>
              )}

              {Object.keys(appliedShopVouchers).length === 0 && !appliedPlatformVoucher && (
                <p className="text-[11px] text-slate-400 italic">
                  💡 Bạn có thể áp dụng đồng thời: Mã của từng Shop (ngay dưới sản phẩm của shop) + 1 Voucher Toàn Sàn / Freeship.
                </p>
              )}
            </div>
          </div>

          {/* Price Breakdown */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100 uppercase tracking-wider">
              Chi Tiết Thanh Toán
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Tổng tiền hàng ({itemsToBuy.length} món):</span>
                <span className="font-bold text-slate-800">{rawItemTotal.toLocaleString()}đ</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>
                  Phí vận chuyển{' '}
                  {shopGroups.length === 1 && shopShippingFees[shopGroups[0]?.shopId] && (
                    <span className="text-[11px] text-slate-400 font-normal">
                      ({shopShippingFees[shopGroups[0].shopId].reason})
                    </span>
                  )}:
                </span>
                <span className={effectiveShippingFee === 0 ? 'font-bold text-emerald-600' : 'font-bold text-slate-800'}>
                  {effectiveShippingFee === 0 ? 'Miễn phí' : `${effectiveShippingFee.toLocaleString()}đ`}
                </span>
              </div>

              {shopGroups.length > 1 && (
                <div className="pl-2.5 py-1 space-y-1 text-[11px] text-slate-500 border-l-2 border-orange-200 bg-orange-50/40 rounded-r-lg">
                  {shopGroups.map((g) => {
                    const feeInfo = shopShippingFees[g.shopId];
                    return (
                      <div key={g.shopId} className="flex justify-between pr-2">
                        <span>• {g.shopName} ({feeInfo?.reason || 'Tiêu chuẩn'}):</span>
                        <span className="font-semibold text-slate-700">
                          {feeInfo?.isFree ? '0đ' : `${(feeInfo?.fee || 0).toLocaleString()}đ`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Từng Shop Discount */}
              {Object.entries(appliedShopVouchers).map(([sId, data]) => {
                const group = shopGroups.find((g) => g.shopId === Number(sId));
                return (
                  <div key={sId} className="flex justify-between text-amber-600 font-bold">
                    <span>Mã giảm giá Shop ({group?.shopName || 'Shop'}):</span>
                    <span>-{data.discountAmount.toLocaleString()}đ</span>
                  </div>
                );
              })}

              {platformDiscountAmount > 0 && (
                <div className="flex justify-between text-rose-600 font-bold">
                  <span>{isPlatformFreeship ? 'Ưu đãi Freeship Toàn Sàn:' : 'Mã giảm giá Toàn Sàn Bookora:'}</span>
                  <span>-{platformDiscountAmount.toLocaleString()}đ</span>
                </div>
              )}

              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-extrabold pt-1 border-t border-slate-100">
                  <span>Tổng tiền tiết kiệm:</span>
                  <span>-{discountAmount.toLocaleString()}đ</span>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-baseline justify-between">
              <span className="text-xs font-bold text-slate-800">Tổng thanh toán:</span>
              <span className="text-2xl font-black text-orange-600 font-display">
                {finalTotal.toLocaleString()}đ
              </span>
            </div>

            <button
              type="button"
              disabled={submitting || itemsToBuy.length === 0}
              onClick={handlePlaceOrder}
              className="w-full py-3.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-50 text-white rounded-2xl font-bold text-xs sm:text-sm shadow-xl shadow-orange-500/25 flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              {submitting ? 'Đang tạo đơn hàng...' : 'Đặt Hàng Ngay'}
            </button>
          </div>
        </div>
      </div>

      {/* VOUCHER SELECTION MODAL / DRAWER (CHỈ LIỆT KÊ VOUCHER TOÀN SÀN) */}
      {showVoucherModal && (
        <div
          onClick={() => setShowVoucherModal(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl relative flex flex-col max-h-[90vh] animate-in zoom-in-95"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-600">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                    Voucher Toàn Sàn Bookora
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Áp dụng cho toàn bộ đơn hàng (sau khi đã trừ mã giảm giá của Shop)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVoucherModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
                title="Đóng modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Input nhập tay mã Voucher Sàn */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Ticket className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={modalInputCode}
                  onChange={(e) => setModalInputCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyManualPlatformCode();
                    }
                  }}
                  placeholder="Nhập mã Voucher của Sàn (Ví dụ: BOOKORA50)..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs uppercase font-mono font-bold text-slate-800 focus:ring-2 focus:ring-orange-500 focus:outline-none placeholder:normal-case placeholder:font-normal placeholder:text-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyManualPlatformCode}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0"
              >
                Áp dụng
              </button>
            </div>

            {/* Thông tin tiền hàng sau mã Shop */}
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Tiền hàng sau mã Shop:</span>
                <strong className="text-slate-900 font-extrabold">{tienHangSauShop.toLocaleString('vi-VN')}đ</strong>
                {totalShopDiscount > 0 && (
                  <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    (Đã trừ {totalShopDiscount.toLocaleString('vi-VN')}đ mã Shop)
                  </span>
                )}
              </div>
              {appliedPlatformVoucher && (
                <div className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 text-[11px] font-bold">
                  <span>Đang dùng: {appliedPlatformVoucher.MaCode}</span>
                  <button
                    type="button"
                    onClick={handleRemovePlatformVoucher}
                    className="text-red-500 hover:text-red-700 font-black ml-1 cursor-pointer"
                    title="Bỏ dùng mã sàn này"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>

            {/* Danh sách Voucher Toàn Sàn */}
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1 no-scrollbar flex-1">
              {platformVouchers.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Ticket className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs text-slate-500 font-medium">Hiện không có mã giảm giá toàn sàn nào còn hiệu lực</p>
                  <p className="text-[11px] text-slate-400">Bạn vẫn có thể nhập trực tiếp mã ưu đãi nếu có ở ô bên trên</p>
                </div>
              ) : (
                [...platformVouchers]
                  .sort((a, b) => {
                    const codeA = a.MaCode || a.code;
                    const codeB = b.MaCode || b.code;
                    const isAppliedA = appliedPlatformVoucher?.MaCode === codeA ? 1 : 0;
                    const isAppliedB = appliedPlatformVoucher?.MaCode === codeB ? 1 : 0;
                    if (isAppliedA !== isAppliedB) return isAppliedB - isAppliedA;

                    const eligA = checkPlatformVoucherEligibility(a).isEligible ? 1 : 0;
                    const eligB = checkPlatformVoucherEligibility(b).isEligible ? 1 : 0;
                    if (eligA !== eligB) return eligB - eligA;

                    const aSaved = savedVoucherCodes.includes(codeA) ? 1 : 0;
                    const bSaved = savedVoucherCodes.includes(codeB) ? 1 : 0;
                    return bSaved - aSaved;
                  })
                  .map((v) => {
                    const code = v.MaCode || v.code;
                    const isSaved = savedVoucherCodes.includes(code);
                    const min = Number(v.DonHangToiThieu ?? v.min ?? 0);
                    const isFreeship = (v.LoaiGiamGia || '').toLowerCase() === 'freeship' || v.IsFreeship;
                    const isApplied = appliedPlatformVoucher?.MaCode === code;
                    const { isEligible, reason } = checkPlatformVoucherEligibility(v);

                    const desc = v.MoTa || v.desc || (
                      v.LoaiGiamGia === 'PhanTram'
                        ? `Giảm ${v.GiamGia || v.GiaTriGiam}%`
                        : `Giảm ${(v.GiamGia || v.GiaTriGiam)?.toLocaleString('vi-VN')}đ`
                    );

                    return (
                      <div
                        key={v.MaGiamGiaId || code}
                        className={`p-3.5 rounded-2xl border flex flex-col gap-2 transition-all ${
                          isApplied
                            ? 'bg-emerald-50/80 border-emerald-400 ring-2 ring-emerald-400/20 shadow-xs'
                            : isEligible
                            ? isSaved
                              ? 'bg-amber-50/50 border-amber-300 hover:border-amber-400 hover:bg-amber-50 shadow-2xs'
                              : 'bg-orange-50/40 border-orange-200 hover:border-orange-300 hover:bg-orange-50/70 shadow-2xs'
                            : 'bg-slate-50/80 border-slate-200 opacity-75'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-black text-xs text-orange-600 bg-white px-2 py-0.5 rounded-md border border-orange-200 shadow-2xs">
                                {code}
                              </span>
                              {isFreeship ? (
                                <span className="text-[10px] font-bold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200 flex items-center gap-0.5">
                                  🚚 Freeship Toàn Sàn
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-0.5">
                                  🎟️ Toàn Sàn Bookora
                                </span>
                              )}
                              {isSaved && (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded">
                                  ⭐ Đã lưu
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-bold text-slate-800 leading-snug">{desc}</p>

                            <p className="text-[10px] text-slate-500">
                              Đơn tối thiểu: <span className="font-semibold text-slate-700">{min > 0 ? `${min.toLocaleString('vi-VN')}đ` : '0đ'}</span>
                              {v.GiamToiDa && Number(v.GiamToiDa) > 0 && (
                                <span> • Tối đa: <span className="font-semibold text-slate-700">{Number(v.GiamToiDa).toLocaleString('vi-VN')}đ</span></span>
                              )}
                            </p>

                            {/* Lý do chưa đủ điều kiện hoặc nhãn đủ điều kiện */}
                            {!isEligible ? (
                              <p className="text-[11px] text-rose-600 font-semibold flex items-center gap-1 mt-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{reason}</span>
                              </p>
                            ) : (
                              <p className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1 mt-0.5">
                                <span>✓ Thỏa mãn điều kiện áp dụng</span>
                              </p>
                            )}
                          </div>

                          {/* Action Button */}
                          <div className="shrink-0 pt-0.5">
                            {isApplied ? (
                              <div className="flex flex-col items-end gap-1">
                                <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold border border-emerald-200 block text-center shadow-2xs">
                                  ✓ Đang dùng
                                </span>
                                <button
                                  type="button"
                                  onClick={handleRemovePlatformVoucher}
                                  className="text-[11px] text-red-600 hover:text-red-700 font-semibold hover:underline cursor-pointer"
                                >
                                  Bỏ chọn
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!isEligible || v.DaSuDung || v.daSuDung}
                                onClick={() => handleSelectPlatformVoucher(v)}
                                className="px-4 py-1.5 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer hover:scale-105 active:scale-95"
                              >
                                {v.DaSuDung || v.daSuDung ? 'Đã sử dụng' : isEligible ? 'Áp dụng' : 'Chưa đủ ĐK'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Có thể dùng chung 1 Voucher Sàn + 1 Voucher của từng Shop
              </span>
              <button
                type="button"
                onClick={() => setShowVoucherModal(false)}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIETQR PAYMENT MODAL (Tự động hiển thị khi chọn Chuyển khoản với dữ liệu ngân hàng thật từ Admin) */}
      {showQrModal && createdOrderData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl sm:max-w-2xl w-full shadow-2xl border border-slate-100 flex flex-col max-h-[92vh] overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-3.5 sm:p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Thanh Toán Đơn Hàng
                    </h3>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 rounded-full text-[10px] font-bold border border-amber-200">
                      <Sparkles className="w-3 h-3 text-amber-600" />
                      <span>Sandbox Demo</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {createdOrderData.OrderIds && createdOrderData.OrderIds.length > 1
                      ? `Đang thanh toán cho ${createdOrderData.OrderIds.length} đơn hàng: #${createdOrderData.OrderIds.join(', #')}`
                      : `Mã đơn hàng: #${createdOrderData?.DonHangId || createdOrderData?.donHangId}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseQrModal}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Đóng / Thanh toán sau"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body: Two-column grid on desktop/tablet, stacked on mobile */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              {activeTransferMethod && activeTransferMethod.SoTaiKhoan ? (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-5 items-center">
                  {/* Left Column: QR Code + Amount */}
                  <div className="sm:col-span-5 flex flex-col items-center text-center">
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl shadow-xs inline-block">
                      <img
                        src={`https://img.vietqr.io/image/${activeTransferMethod.BankBin || '970422'}-${activeTransferMethod.SoTaiKhoan}-compact2.png?amount=${Math.max(1000, Math.round(Number(createdOrderData?.TongTien ?? createdOrderData?.tongTien ?? finalTotal ?? 0)))}&addInfo=${encodeURIComponent(
                          createdOrderData.OrderIds && createdOrderData.OrderIds.length > 1
                            ? `BOOKORA DH${createdOrderData.OrderIds.join('_')}`
                            : `BOOKORA DH${createdOrderData?.DonHangId || createdOrderData?.donHangId}`
                        )}&accountName=${encodeURIComponent(activeTransferMethod.TenChuTaiKhoan || 'BOOKORA')}`}
                        alt="VietQR Payment"
                        className="w-40 h-40 sm:w-44 sm:h-44 object-contain mx-auto"
                      />
                    </div>
                    <div className="mt-2.5 space-y-0.5">
                      <span className="text-[11px] font-semibold text-slate-500 block uppercase tracking-wider">
                        Số tiền cần thanh toán
                      </span>
                      <strong className="text-xl sm:text-2xl font-black text-orange-600 block">
                        {Math.max(1000, Math.round(Number(createdOrderData?.TongTien ?? createdOrderData?.tongTien ?? finalTotal ?? 0))).toLocaleString()}đ
                      </strong>
                      <span className="text-[10px] text-slate-400 block">
                        Mở App Ngân hàng hoặc Ví để quét mã QR
                      </span>
                    </div>
                  </div>

                  {/* Right Column: Bank details + Guidance */}
                  <div className="sm:col-span-7 space-y-2.5 text-xs">
                    <div className="p-3 bg-slate-50 border border-slate-200/90 rounded-xl space-y-2">
                      <div className="flex justify-between items-center pb-1.5 border-b border-slate-200/70">
                        <span className="text-slate-500">Ngân hàng:</span>
                        <strong className="text-slate-800 font-bold">
                          {activeTransferMethod.NganHangHoacVi || activeTransferMethod.TenPhuongThuc}
                        </strong>
                      </div>
                      {activeTransferMethod.TenChuTaiKhoan && (
                        <div className="flex justify-between items-center pb-1.5 border-b border-slate-200/70">
                          <span className="text-slate-500">Chủ tài khoản:</span>
                          <strong className="text-slate-800 font-bold uppercase">
                            {activeTransferMethod.TenChuTaiKhoan}
                          </strong>
                        </div>
                      )}
                      <div className="flex justify-between items-center pb-1.5 border-b border-slate-200/70">
                        <span className="text-slate-500">Số tài khoản:</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold font-mono text-slate-900 text-sm">
                            {activeTransferMethod.SoTaiKhoan}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(activeTransferMethod.SoTaiKhoan)}
                            className="p-1 hover:bg-slate-200 rounded text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                            title="Sao chép số tài khoản"
                          >
                            {copiedBank ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between items-center pt-0.5">
                        <span className="text-slate-500 font-medium">Nội dung CK:</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-orange-700 bg-orange-100/90 border border-orange-200/80 px-2 py-0.5 rounded text-xs">
                            {createdOrderData.OrderIds && createdOrderData.OrderIds.length > 1
                              ? `BOOKORA DH${createdOrderData.OrderIds.join('_')}`
                              : `BOOKORA DH${createdOrderData?.DonHangId || createdOrderData?.donHangId}`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(
                                createdOrderData.OrderIds && createdOrderData.OrderIds.length > 1
                                  ? `BOOKORA DH${createdOrderData.OrderIds.join('_')}`
                                  : `BOOKORA DH${createdOrderData?.DonHangId || createdOrderData?.donHangId}`
                              )
                            }
                            className="p-1 hover:bg-orange-200 rounded text-orange-700 transition-colors cursor-pointer"
                            title="Sao chép nội dung chuyển khoản"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Compact notices */}
                    <div className="p-2.5 bg-blue-50/80 border border-blue-200/70 rounded-xl text-[11px] text-blue-900 flex items-start gap-2">
                      <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">Hạn thanh toán: 48 giờ.</span> Đơn sẽ tự động hủy nếu quá hạn để hoàn lại số lượng tồn kho.
                      </div>
                    </div>

                    <div className="p-2 bg-amber-50 border border-amber-200/70 rounded-xl text-[11px] text-amber-900 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>💡 <strong>Sandbox:</strong> Bấm nút bên dưới để mô phỏng duyệt thanh toán ngay.</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 text-center">
                  Sàn chưa cấu hình tài khoản ngân hàng nhận tiền trực tuyến. Vui lòng liên hệ hỗ trợ hoặc chọn hình thức COD.
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="p-3.5 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCloseQrModal}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Thanh toán sau (Lịch sử đơn)
              </button>
              <button
                type="button"
                disabled={notifyingTransfer}
                onClick={handleCompleteTransfer}
                className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                {notifyingTransfer ? (
                  <span>Đang xử lý mô phỏng...</span>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Xác nhận đã thanh toán (Sandbox)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
