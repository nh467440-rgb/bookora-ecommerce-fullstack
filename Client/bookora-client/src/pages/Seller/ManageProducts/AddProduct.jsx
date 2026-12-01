import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../../contexts/AuthContext.jsx';
import { useToast } from '../../../contexts/ToastContext.jsx';
import { useConfirm } from '../../../contexts/ModalContext.jsx';
import sellerApi from '../../../services/sellerApi.js';
import { 
  ArrowLeft, 
  Upload, 
  Trash2, 
  BookOpen, 
  Check, 
  AlertCircle,
  AlertTriangle,
  Loader2, 
  Plus, 
  Image as ImageIcon, 
  Layers, 
  Sparkles, 
  Info, 
  Calendar, 
  Weight, 
  Maximize2, 
  FileText,
  Package,
  Truck,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Tag,
  Box,
  CheckCircle2,
  Clock,
  X,
  Store,
  Sliders,
  Eye,
  EyeOff
} from 'lucide-react';

export default function AddProduct({
  initialProduct,
  productId,
  onBack,
  onSuccess,
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const fileInputRef = useRef(null);

  // Trích xuất ID tác phẩm cần sửa: từ prop productId, initialProduct hoặc trực tiếp từ URL pathname
  const pathMatch = typeof window !== 'undefined' ? window.location.pathname.match(/\/seller\/products\/(\d+)\/edit/) : null;
  const targetEditId = productId || initialProduct?.SanPhamId || initialProduct?.sanPhamId || (pathMatch ? Number(pathMatch[1]) : null);

  const [fetchedProduct, setFetchedProduct] = useState(null);
  const [loadingProduct, setLoadingProduct] = useState(Boolean(targetEditId));
  const activeProduct = fetchedProduct || initialProduct;

  // Xác định trạng thái chỉnh sửa & khóa an toàn các trường định danh
  const isEditMode = Boolean(targetEditId || activeProduct);
  const hasOrders = Boolean(activeProduct?.HasOrders || activeProduct?.hasOrders || (activeProduct?.SoLuongDaBan || 0) > 0);
  const isPublished = Boolean(activeProduct && (activeProduct.TrangThai === 'DangBan' || activeProduct.TrangThai === 'Approved' || activeProduct.TrangThai === 'DaDuyet' || hasOrders));
  const isIdentityLocked = isEditMode && (isPublished || hasOrders);

  useEffect(() => {
    if (targetEditId) {
      let isMounted = true;
      setLoadingProduct(true);
      sellerApi.getProductDetail(targetEditId)
        .then(res => {
          const prod = res?.data || res?.Data || res;
          if (prod && isMounted) {
            setFetchedProduct(prod);
          } else if (isMounted) {
            showToast('Không tìm thấy thông tin tác phẩm hoặc bạn không có quyền chỉnh sửa.', 'error');
            if (onBack) onBack();
          }
        })
        .catch(err => {
          console.warn('[AddProduct] Lỗi nạp dữ liệu truyện cần sửa:', err);
          if (isMounted) {
            showToast(err?.response?.data?.message || err?.message || 'Bạn không có quyền chỉnh sửa tác phẩm này hoặc tác phẩm không tồn tại.', 'error');
            if (onBack) onBack();
          }
        })
        .finally(() => {
          if (isMounted) setLoadingProduct(false);
        });
      return () => { isMounted = false; };
    } else {
      setLoadingProduct(false);
    }
  }, [targetEditId, onBack]);

  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Bulk editor state
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkDiscountPrice, setBulkDiscountPrice] = useState('');
  const [bulkStock, setBulkStock] = useState('');
  const [bulkSku, setBulkSku] = useState('');

  // Hiển thị tùy chọn nâng cao (Mã SKU, Mã ISBN, Ghi chú tình trạng)
  const [showAdvancedVariants, setShowAdvancedVariants] = useState(false);

  // Form State đầy đủ theo đúng mô hình Marketplace
  const [formData, setFormData] = useState({
    // 1. Thông Tin Xuất Bản & Bộ Truyện (Series)
    tenSanPham: '',
    tacGia: '',
    nhaXuatBan: 'NXB Kim Đồng',
    hinhThuc: 'Bìa mềm (Phổ thông)',
    soTrang: 192,
    namXuatBan: new Date().getFullYear(),
    ngonNgu: 'Tiếng Việt (Bản dịch chính thức)',
    isbn: '',
    doTuoi: '13+ (Thiếu niên)',
    danhMucId: '',
    soTap: 1,

    // 2. Thông tin bán hàng của Shop (Marketplace)
    phienBan: 'Bản thường',
    gia: 65000,
    giaKhuyenMai: null,
    soLuongTon: 50,
    nguongCanhBao: 10,
    tinhTrang: 'Mới 100% nguyên seal',
    ghiChuTinhTrang: '',

    // 3. Thông tin vận chuyển đóng gói
    khoiLuong: 250, // gram
    chieuDai: 20,   // cm
    chieuRong: 14,  // cm
    chieuCao: 3,    // cm
    kichThuoc: '20 x 14 x 3 cm',

    // 4. Giới thiệu & Trạng thái phát hành
    moTa: '',
    trangThai: 'DangBan',
    trangThaiHoatDong: true
  });

  // Gallery hình ảnh
  const [images, setImages] = useState([
    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80',
  ]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Phân loại theo từng khối Tình trạng -> Biến thể con riêng
  const [useVariants, setUseVariants] = useState(!targetEditId);
  const [conditionBlocks, setConditionBlocks] = useState(() => {
    if (targetEditId) return [];
    return [
      {
        id: 'cond_default_1',
        tinhTrang: 'Mới 100% nguyên seal',
        ghiChu: '',
        bulkPrice: '',
        bulkDiscountPrice: '',
        bulkStock: '',
        inputVolume: '',
        items: [
          {
            id: 'item_1_1',
            bienTheId: null,
            tenBienThe: 'Tập 1',
            gia: 65000,
            giaKhuyenMai: null,
            soLuongTon: 20,
            sku: 'SKU-001',
            isbn: '',
            ghiChuTinhTrang: '',
            trangThai: true
          },
          {
            id: 'item_1_2',
            bienTheId: null,
            tenBienThe: 'Tập 2',
            gia: 65000,
            giaKhuyenMai: null,
            soLuongTon: 20,
            sku: 'SKU-002',
            isbn: '',
            ghiChuTinhTrang: '',
            trangThai: true
          }
        ]
      }
    ];
  });

  // Tải danh mục thực tế từ API Quản Trị Viên (Admin Categories)
  useEffect(() => {
    async function fetchCategories() {
      setCategoriesLoading(true);
      try {
        const catList = await sellerApi.getCategories();
        const list = Array.isArray(catList) ? catList : (catList?.data || catList?.items || []);
        setCategories(list);
        if (!activeProduct && list.length > 0) {
          setFormData(prev => ({ ...prev, danhMucId: list[0].DanhMucId || list[0].danhMucId }));
        }
      } catch (err) {
        console.warn('Lỗi tải danh mục từ máy chủ:', err);
        setCategories([]);
      } finally {
        setCategoriesLoading(false);
      }
    }
    fetchCategories();
  }, [activeProduct]);

  // Tự động đồng bộ kích thước gói hàng Dài x Rộng x Cao cm
  useEffect(() => {
    const d = Number(formData.chieuDai) || 20;
    const r = Number(formData.chieuRong) || 14;
    const c = Number(formData.chieuCao) || 3;
    setFormData(prev => ({
      ...prev,
      kichThuoc: `${d} x ${r} x ${c} cm`
    }));
  }, [formData.chieuDai, formData.chieuRong, formData.chieuCao]);

  // Điền dữ liệu nếu đang ở chế độ Chỉnh Sửa
  useEffect(() => {
    if (activeProduct) {
      let initD = activeProduct.ChieuDai || 20;
      let initR = activeProduct.ChieuRong || 14;
      let initC = activeProduct.ChieuCao || 3;
      if (activeProduct.KichThuoc && (!activeProduct.ChieuDai || !activeProduct.ChieuRong)) {
        const parts = activeProduct.KichThuoc.replace(/cm/gi, '').split(/x|\*/i);
        if (parts.length >= 3) {
          initD = Number(parts[0].trim()) || initD;
          initR = Number(parts[1].trim()) || initR;
          initC = Number(parts[2].trim()) || initC;
        }
      }

      setFormData({
        tenSanPham: activeProduct.TenSanPham || activeProduct.tenSanPham || '',
        tacGia: activeProduct.TacGia || activeProduct.tacGia || '',
        nhaXuatBan: activeProduct.NhaXuatBan || activeProduct.nhaXuatBan || 'NXB Kim Đồng',
        isbn: activeProduct.ISBN || activeProduct.isbn || '',
        danhMucId: activeProduct.DanhMucId || activeProduct.danhMucId || '',
        soTap: activeProduct.SoTap ?? activeProduct.soTap ?? 1,
        gia: activeProduct.Gia ?? activeProduct.gia ?? 65000,
        giaKhuyenMai: activeProduct.GiaKhuyenMai || activeProduct.giaKhuyenMai || null,
        soLuongTon: activeProduct.SoLuongTon ?? activeProduct.soLuongTon ?? 0,
        nguongCanhBao: activeProduct.NguongCanhBao ?? activeProduct.nguongCanhBao ?? 10,
        tinhTrang: activeProduct.TinhTrang || activeProduct.tinhTrang || 'Mới 100% nguyên seal',
        ghiChuTinhTrang: activeProduct.GhiChuTinhTrang || activeProduct.ghiChuTinhTrang || '',
        phienBan: activeProduct.PhienBan || activeProduct.phienBan || 'Bản thường',
        doTuoi: activeProduct.DoTuoi || activeProduct.doTuoi || '13+ (Thiếu niên)',
        hinhThuc: activeProduct.HinhThuc || activeProduct.hinhThuc || 'Bìa mềm (Phổ thông)',
        ngonNgu: activeProduct.NgonNgu || activeProduct.ngonNgu || 'Tiếng Việt (Bản dịch chính thức)',
        soTrang: activeProduct.SoTrang || activeProduct.soTrang || 192,
        namXuatBan: activeProduct.NamXuatBan || activeProduct.namXuatBan || new Date().getFullYear(),
        khoiLuong: activeProduct.KhoiLuong || activeProduct.khoiLuong || 250,
        chieuDai: initD,
        chieuRong: initR,
        chieuCao: initC,
        kichThuoc: activeProduct.KichThuoc || `${initD} x ${initR} x ${initC} cm`,
        moTa: activeProduct.MoTa || activeProduct.moTa || '',
        trangThai: activeProduct.TrangThai || 'DangBan',
        trangThaiHoatDong: activeProduct.TrangThaiHoatDong !== false
      });

      // Khôi phục bộ sưu tập hình ảnh đầy đủ
      const allImgs = (Array.isArray(activeProduct.HinhAnhs) && activeProduct.HinhAnhs.length > 0)
        ? activeProduct.HinhAnhs
        : (Array.isArray(activeProduct.hinhAnhs) && activeProduct.hinhAnhs.length > 0)
        ? activeProduct.hinhAnhs
        : (activeProduct.HinhAnhChinh || activeProduct.hinhAnhChinh || activeProduct.DuongDanAnh)
        ? [activeProduct.HinhAnhChinh || activeProduct.hinhAnhChinh || activeProduct.DuongDanAnh]
        : [];
      if (allImgs.length > 0) {
        setImages(allImgs);
      }

      // Khôi phục danh sách biến thể nếu sản phẩm có biến thể
      const rawVars = activeProduct.BienTheSanPhams || activeProduct.bienTheSanPhams || activeProduct.BienThes || activeProduct.bienThes || [];
      if (rawVars.length > 0) {
        setUseVariants(true);
        const map = new Map();
        rawVars.forEach(v => {
          const g1 = (v.GiaTri1 || v.giaTri1 || 'Mới 100% nguyên seal').trim();
          if (!map.has(g1)) map.set(g1, []);
          map.get(g1).push(v);
        });

        const restored = [];
        let bIdx = 0;
        for (const [tinhTrang, items] of map.entries()) {
          const isOld = tinhTrang.toLowerCase().includes('cũ');
          restored.push({
            id: `cond_restored_${bIdx}_${items[0]?.BienTheId || items[0]?.bienTheId || bIdx}`,
            tinhTrang,
            ghiChu: items[0]?.GhiChuTinhTrang || items[0]?.ghiChuTinhTrang || (isOld ? (activeProduct.GhiChuTinhTrang || '') : ''),
            bulkPrice: '',
            bulkDiscountPrice: '',
            bulkStock: '',
            inputVolume: '',
            items: items.map((it, iIdx) => ({
              id: `item_restored_${bIdx}_${iIdx}_${it.BienTheId || it.bienTheId || iIdx}`,
              bienTheId: it.BienTheId || it.bienTheId || null,
              tenBienThe: it.GiaTri2 || it.giaTri2 || it.TenBienThe || it.tenBienThe || `Tập ${iIdx + 1}`,
              gia: it.Gia ?? it.gia ?? activeProduct.Gia ?? 65000,
              giaKhuyenMai: it.GiaKhuyenMai ?? it.giaKhuyenMai ?? null,
              soLuongTon: it.SoLuongTon ?? it.soLuongTon ?? 0,
              sku: it.SKU || it.sku || it.Sku || '',
              isbn: it.ISBN || it.isbn || '',
              ghiChuTinhTrang: it.GhiChuTinhTrang || it.ghiChuTinhTrang || '',
              trangThai: it.TrangThai !== false,
              hasOrders: Boolean(it.HasOrders || it.hasOrders)
            }))
          });
          bIdx++;
        }
        setConditionBlocks(restored);
      } else {
        // Sản phẩm đơn giản (không có biến thể)
        setUseVariants(false);
        setConditionBlocks([]);
      }
    }
  }, [activeProduct]);

  // Tự động tính giá min và tổng tồn kho cho sản phẩm cha dựa trên các biến thể ĐANG BẬT BÁN
  useEffect(() => {
    if (loadingProduct) return;
    if (useVariants && conditionBlocks.length > 0) {
      const activeItems = [];
      conditionBlocks.forEach(b => {
        b.items.forEach(it => {
          if (it.trangThai !== false && it.tenBienThe?.trim()) {
            activeItems.push(it);
          }
        });
      });

      if (activeItems.length > 0) {
        const prices = activeItems.map(it => Number(it.gia) || 0).filter(p => p > 0);
        const minP = prices.length > 0 ? Math.min(...prices) : formData.gia;
        const sumStock = activeItems.reduce((sum, it) => sum + (Number(it.soLuongTon) || 0), 0);
        setFormData(f => ({
          ...f,
          gia: minP > 0 ? minP : f.gia,
          soLuongTon: sumStock
        }));
      }
    }
  }, [conditionBlocks, useVariants, loadingProduct]);

  // Thêm 1 khối tình trạng mới
  const handleAddConditionBlock = (presetName) => {
    const newIdx = conditionBlocks.length + 1;
    const isFirstBlockOld = conditionBlocks.length > 0 && conditionBlocks[0].tinhTrang.toLowerCase().includes('cũ');
    const defaultName = presetName || (isFirstBlockOld ? 'Mới 100% nguyên seal' : 'Sách cũ sưu tầm 95%');

    const newBlock = {
      id: `cond_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      tinhTrang: defaultName,
      ghiChu: '',
      bulkPrice: '',
      bulkDiscountPrice: '',
      bulkStock: '',
      inputVolume: '',
      items: [
        {
          id: `item_${Date.now()}_1`,
          bienTheId: null,
          tenBienThe: 'Tập 1',
          gia: formData.gia || 65000,
          giaKhuyenMai: null,
          soLuongTon: 10,
          sku: `SKU-${String(newIdx).padStart(2, '0')}-01`,
          isbn: '',
          ghiChuTinhTrang: '',
          trangThai: true
        }
      ]
    };

    setConditionBlocks(prev => [...prev, newBlock]);
  };

  // Xóa 1 khối tình trạng
  const handleRemoveConditionBlock = async (blockId) => {
    if (conditionBlocks.length <= 1) {
      setErrorMsg('Phải có tối thiểu 1 nhóm tình trạng để bán.');
      return;
    }
    const targetBlock = conditionBlocks.find(b => b.id === blockId);
    const hasOrderedItem = targetBlock?.items.some(i => i.hasOrders || (i.bienTheId && hasOrders));
    if (hasOrderedItem) {
      const ok = await confirm({
        title: 'Nhóm tình trạng có tập đã phát sinh đơn hàng',
        message: `Nhóm tình trạng "${targetBlock.tinhTrang}" có tập truyện đã phát sinh đơn hàng trong quá khứ. Để bảo toàn lịch sử giao dịch và đối soát, hệ thống sẽ chuyển sang "Tắt bán" toàn bộ các tập trong nhóm này thay vì xóa vĩnh viễn khỏi CSDL. Bạn có đồng ý tắt bán không?`,
        type: 'warning',
        confirmText: 'Tắt bán toàn bộ nhóm'
      });
      if (ok) {
        setConditionBlocks(prev => prev.map(b => {
          if (b.id !== blockId) return b;
          return {
            ...b,
            items: b.items.map(it => ({ ...it, trangThai: false }))
          };
        }));
      }
      return;
    }
    setConditionBlocks(prev => prev.filter(b => b.id !== blockId));
  };

  // Cập nhật trường của 1 khối tình trạng (tinhTrang, ghiChu, v.v.)
  const handleUpdateConditionBlock = (blockId, field, val) => {
    setConditionBlocks(prev => prev.map(b => {
      if (b.id === blockId) {
        return { ...b, [field]: val };
      }
      return b;
    }));
  };

  // Thêm tập/biến thể con vào khối
  const handleAddItemToBlock = (blockId, volumeName) => {
    setConditionBlocks(prev => prev.map((b, bIdx) => {
      if (b.id !== blockId) return b;

      const rawVal = volumeName !== undefined ? volumeName : b.inputVolume;
      const cleanVal = (rawVal || '').trim();
      if (!cleanVal) return b;

      // Không thêm trùng tên trong cùng khối
      if (b.items.some(it => it.tenBienThe?.toLowerCase() === cleanVal.toLowerCase())) {
        return { ...b, inputVolume: '' };
      }

      const itemIdx = b.items.length + 1;
      const cleanVol = cleanVal.replace(/[^a-zA-Z0-9]/g, '');
      const firstItem = b.items[0];

      const newItem = {
        id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        bienTheId: null,
        tenBienThe: cleanVal,
        gia: firstItem?.gia || formData.gia || 65000,
        giaKhuyenMai: firstItem?.giaKhuyenMai || null,
        soLuongTon: firstItem?.soLuongTon ?? 20,
        sku: `SKU-${String(bIdx + 1).padStart(2, '0')}-${String(itemIdx).padStart(2, '0')}${cleanVol ? '-' + cleanVol : ''}`,
        isbn: '',
        ghiChuTinhTrang: '',
        trangThai: true
      };

      return {
        ...b,
        items: [...b.items, newItem],
        inputVolume: ''
      };
    }));
  };

  // Xóa 1 tập khỏi khối
  const handleRemoveItemFromBlock = async (blockId, itemId) => {
    const targetBlock = conditionBlocks.find(b => b.id === blockId);
    const targetItem = targetBlock?.items.find(i => i.id === itemId);

    if (targetItem?.hasOrders || (targetItem?.bienTheId && hasOrders)) {
      const ok = await confirm({
        title: 'Tập truyện đã phát sinh đơn hàng',
        message: `Tập "${targetItem.tenBienThe || 'này'}" đã từng phát sinh giao dịch trong đơn hàng. Để bảo toàn lịch sử đơn hàng và đối soát, hệ thống sẽ chuyển sang trạng thái "Tắt bán" (Ẩn) thay vì xóa bỏ. Bạn có đồng ý tắt bán tập này không?`,
        type: 'warning',
        confirmText: 'Tắt bán tập này'
      });
      if (ok) {
        handleUpdateItem(blockId, itemId, 'trangThai', false);
      }
      return;
    }

    setConditionBlocks(prev => prev.map(b => {
      if (b.id !== blockId) return b;
      if (b.items.length <= 1) {
        return {
          ...b,
          items: b.items.map(it => it.id === itemId ? { ...it, tenBienThe: '', soLuongTon: 0 } : it)
        };
      }
      return {
        ...b,
        items: b.items.filter(it => it.id !== itemId)
      };
    }));
  };

  // Cập nhật giá trị 1 ô của tập
  const handleUpdateItem = (blockId, itemId, field, val) => {
    setConditionBlocks(prev => prev.map(b => {
      if (b.id !== blockId) return b;
      return {
        ...b,
        items: b.items.map(it => {
          if (it.id === itemId) {
            return { ...it, [field]: val };
          }
          return it;
        })
      };
    }));
  };

  // Áp dụng hàng loạt cho 1 khối có xác nhận để tránh ghi đè nhầm giá các tập đặc biệt
  const handleApplyBulkToBlock = async (blockId) => {
    const targetBlock = conditionBlocks.find(b => b.id === blockId);
    if (!targetBlock) return;

    const p = targetBlock.bulkPrice !== '' ? Number(targetBlock.bulkPrice) : null;
    const dp = targetBlock.bulkDiscountPrice !== '' ? Number(targetBlock.bulkDiscountPrice) : null;
    const s = targetBlock.bulkStock !== '' ? Number(targetBlock.bulkStock) : null;

    if (p === null && dp === null && s === null) {
      setErrorMsg('Vui lòng nhập Giá bán chung hoặc Tồn kho chung trước khi bấm Áp dụng.');
      return;
    }

    const confirmMsg = `Bạn có chắc chắn muốn áp dụng đồng loạt mức giá / tồn kho này cho toàn bộ ${targetBlock.items.length} tập thuộc nhóm "${targetBlock.tinhTrang}" không?`;
    const isOk = await confirm({
      title: 'Áp dụng đồng loạt giá và tồn kho',
      message: confirmMsg,
      type: 'warning',
      confirmText: 'Áp dụng',
    });
    if (!isOk) return;

    setConditionBlocks(prev => prev.map(b => {
      if (b.id !== blockId) return b;

      const updated = b.items.map(it => {
        const itemCopy = { ...it };
        if (p !== null && p >= 0) itemCopy.gia = p;
        if (dp !== null) itemCopy.giaKhuyenMai = dp > 0 ? dp : null;
        if (s !== null && s >= 0) itemCopy.soLuongTon = s;
        return itemCopy;
      });

      return {
        ...b,
        items: updated,
        bulkPrice: '',
        bulkDiscountPrice: '',
        bulkStock: ''
      };
    }));
  };

  // Thống kê tóm tắt 1 dòng dưới chân bảng
  const matrixSummary = useMemo(() => {
    const activeItems = [];
    conditionBlocks.forEach(b => {
      b.items.forEach(it => {
        if (it.trangThai !== false && it.tenBienThe?.trim()) {
          activeItems.push(it);
        }
      });
    });

    const activeCount = activeItems.length;
    const totalStock = activeItems.reduce((sum, it) => sum + (Number(it.soLuongTon) || 0), 0);
    const prices = activeItems.map(it => Number(it.gia) || 0).filter(p => p > 0);

    let priceRange = '0đ';
    if (prices.length > 0) {
      const minP = Math.min(...prices);
      const maxP = Math.max(...prices);
      const fmt = (num) => new Intl.NumberFormat('vi-VN').format(num) + 'đ';
      priceRange = minP === maxP ? fmt(minP) : `${fmt(minP)} - ${fmt(maxP)}`;
    }

    return { activeCount, totalStock, priceRange };
  }, [conditionBlocks]);

  // Xử lý nén ảnh đơn giản
  const compressImage = (file) => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxDim = 1200;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => {
            resolve(new File([blob], file.name.replace(/\.[^/.]+$/, "") + ".webp", { type: 'image/webp' }));
          }, 'image/webp', 0.82);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  };

  // Upload ảnh bìa / gallery
  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files || files.length === 0) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const validFiles = [];
    for (const f of files) {
      const ext = f.name.split('.').pop()?.toLowerCase();
      const isValidExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
      const isValidMime = allowedTypes.includes(f.type.toLowerCase()) || isValidExt;
      if (!isValidMime) {
        setErrorMsg(`Tệp "${f.name}" không đúng định dạng. Chỉ chấp nhận ảnh JPG, PNG, WEBP.`);
        return;
      }
      if (f.size > 5 * 1024 * 1024) {
        setErrorMsg(`Tệp "${f.name}" (${(f.size / (1024 * 1024)).toFixed(1)}MB) vượt quá giới hạn 5MB cho mỗi ảnh.`);
        return;
      }
      validFiles.push(f);
    }

    if (images.length + validFiles.length > 8) {
      setErrorMsg(`Mỗi sản phẩm chỉ được có tối đa 8 hình ảnh (hiện có ${images.length} ảnh).`);
      return;
    }

    setIsUploading(true);
    setErrorMsg('');

    try {
      const processedFiles = await Promise.all(validFiles.map(f => compressImage(f)));
      const urls = await sellerApi.uploadImages(processedFiles);

      if (urls && urls.length > 0) {
        setImages(prev => {
          const cleanPrev = prev.filter(img => !img.includes('unsplash.com'));
          return [...cleanPrev, ...urls].slice(0, 8);
        });
      }
    } catch (err) {
      console.error('Lỗi khi tải ảnh lên:', err);
      setErrorMsg(err.message || 'Không thể tải ảnh lên máy chủ. Bạn có thể dán link URL ảnh.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    const isHttp = /^https?:\/\/.+/i.test(trimmed);
    const isDataUri = /^data:image\/(jpeg|png|webp|gif);base64,/i.test(trimmed);
    const isLocalUpload = /^\/uploads\/.+/i.test(trimmed);
    if (!isHttp && !isDataUri && !isLocalUpload) {
      setErrorMsg('Đường dẫn ảnh không hợp lệ. Vui lòng nhập link ảnh trực tuyến (bắt đầu bằng https://) hoặc tải ảnh từ máy tính.');
      return;
    }
    if (images.includes(trimmed)) {
      setErrorMsg('Ảnh này đã có trong danh sách');
      return;
    }
    if (images.length >= 8) {
      setErrorMsg('Mỗi sản phẩm chỉ được có tối đa 8 hình ảnh.');
      return;
    }
    setImages(prev => [...prev, trimmed]);
    setNewImageUrl('');
  };

  const handleSetMainImage = (index) => {
    if (index === 0) return;
    const targetImg = images[index];
    const remaining = images.filter((_, idx) => idx !== index);
    setImages([targetImg, ...remaining]);
  };

  const handleRemoveImage = (indexToRemove) => {
    if (images.length === 1) {
      setErrorMsg('Tác phẩm phải có tối thiểu 1 ảnh bìa');
      return;
    }
    setImages(images.filter((_, idx) => idx !== indexToRemove));
  };

  // Xử lý gửi Form Đăng bán sản phẩm hoặc Lưu Bản Nháp
  const handleSubmit = async (e, isDraft = false) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!formData.tenSanPham.trim()) {
      setErrorMsg('Vui lòng nhập Tên tựa truyện đầy đủ');
      return;
    }

    if (!isDraft) {
      if (!formData.danhMucId) {
        setErrorMsg('Vui lòng chọn Thể loại truyện (Danh mục sàn)');
        return;
      }

      if (useVariants) {
        const activeItems = [];
        conditionBlocks.forEach(b => {
          b.items.forEach(it => {
            if (it.trangThai !== false && it.tenBienThe?.trim()) {
              activeItems.push({ ...it, blockName: b.tinhTrang });
            }
          });
        });

        if (activeItems.length === 0) {
          setErrorMsg('Vui lòng thêm và bật bán cho ít nhất 1 tập/biến thể.');
          return;
        }
        for (const it of activeItems) {
          if (!it.gia || Number(it.gia) < 1000) {
            setErrorMsg(`Giá sản phẩm [${it.blockName} - ${it.tenBienThe}] phải lớn hơn 1.000 VNĐ`);
            return;
          }
          if (it.soLuongTon === '' || it.soLuongTon === null || Number(it.soLuongTon) < 0) {
            setErrorMsg(`Số lượng tồn kho [${it.blockName} - ${it.tenBienThe}] phải là số nguyên không âm`);
            return;
          }
          if (it.giaKhuyenMai && Number(it.giaKhuyenMai) > 0) {
            const salePrice = Number(it.giaKhuyenMai);
            const basePrice = Number(it.gia);
            if (salePrice >= basePrice) {
              setErrorMsg(`Giá khuyến mãi [${it.blockName} - ${it.tenBienThe}] phải nhỏ hơn giá gốc!`);
              return;
            }
            if (salePrice < 1000) {
              setErrorMsg(`Giá khuyến mãi [${it.blockName} - ${it.tenBienThe}] không được nhỏ hơn 1.000 VNĐ!`);
              return;
            }
            const pct = Math.round(((basePrice - salePrice) / basePrice) * 100);
            if (pct > 90) {
              setErrorMsg(`Mức giảm giá [${it.blockName} - ${it.tenBienThe}] không được vượt quá 90% theo quy định thương mại điện tử!`);
              return;
            }
          }
        }
      } else {
        if (!formData.gia || Number(formData.gia) < 1000) {
          setErrorMsg('Giá sản phẩm phải lớn hơn 1.000 VNĐ');
          return;
        }
        if (formData.soLuongTon === '' || formData.soLuongTon === null || Number(formData.soLuongTon) < 0) {
          setErrorMsg('Số lượng tồn kho phải là số nguyên không âm');
          return;
        }
        if (formData.giaKhuyenMai && Number(formData.giaKhuyenMai) > 0) {
          const salePrice = Number(formData.giaKhuyenMai);
          const basePrice = Number(formData.gia);
          if (salePrice >= basePrice) {
            setErrorMsg('Giá khuyến mãi phải nhỏ hơn giá gốc!');
            return;
          }
          if (salePrice < 1000) {
            setErrorMsg('Giá khuyến mãi không được nhỏ hơn 1.000 VNĐ!');
            return;
          }
          const pct = Math.round(((basePrice - salePrice) / basePrice) * 100);
          if (pct > 90) {
            setErrorMsg('Mức giảm giá không được vượt quá 90% theo quy định thương mại điện tử!');
            return;
          }
        }
      }

      if (!formData.khoiLuong || Number(formData.khoiLuong) <= 0) {
        setErrorMsg('Khối lượng sản phẩm đóng gói phải là số dương (> 0 gram)');
        return;
      }
      if (!formData.chieuDai || Number(formData.chieuDai) <= 0 || !formData.chieuRong || Number(formData.chieuRong) <= 0 || !formData.chieuCao || Number(formData.chieuCao) <= 0) {
        setErrorMsg('Kích thước đóng gói (Dài, Rộng, Cao) phải lớn hơn 0 cm');
        return;
      }
    }

    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const fallbackCatId = categories.length > 0 ? (categories[0].DanhMucId || categories[0].danhMucId || 1) : 1;

      let bienThesPayload = null;
      let computedVariantsString = 'Bản thường';

      if (useVariants && conditionBlocks.length > 0) {
        bienThesPayload = [];
        let globalSku = 1;

        conditionBlocks.forEach((block, bIdx) => {
          const isOld = (block.tinhTrang || '').toLowerCase().includes('cũ');
          const defaultBlockNote = isOld ? (block.ghiChu || '').trim() : '';

          block.items.forEach((it, iIdx) => {
            if (!it.tenBienThe?.trim()) return;

            const itemNote = (it.ghiChuTinhTrang || '').trim() || defaultBlockNote;

            bienThesPayload.push({
              BienTheId: it.bienTheId || null,
              TenNhom1: 'Tình trạng',
              GiaTri1: block.tinhTrang.trim() || 'Mới 100%',
              TenNhom2: 'Tập truyện',
              GiaTri2: it.tenBienThe.trim(),
              SKU: it.sku?.trim() || `SKU-${String(globalSku).padStart(3, '0')}`,
              ISBN: it.isbn?.trim() || null,
              Gia: Number(it.gia) || Number(formData.gia),
              GiaKhuyenMai: it.giaKhuyenMai ? Number(it.giaKhuyenMai) : null,
              SoLuongTon: Number(it.soLuongTon) >= 0 ? Number(it.soLuongTon) : 0,
              HinhAnh: null,
              KhoiLuong: Number(formData.khoiLuong) || 250,
              GhiChuTinhTrang: itemNote || null,
              TrangThai: it.trangThai !== false
            });
            globalSku++;
          });
        });

        const uniqueVolNames = [...new Set(bienThesPayload.map(v => v.GiaTri2).filter(Boolean))];
        computedVariantsString = uniqueVolNames.length > 0 
          ? (uniqueVolNames.length <= 4 ? uniqueVolNames.join(', ') : `${uniqueVolNames.slice(0, 4).join(', ')} (+${uniqueVolNames.length - 4} tập)`)
          : 'Bản thường';
        if (computedVariantsString.length > 90) {
          computedVariantsString = computedVariantsString.slice(0, 87) + '...';
        }
      }

      // Lấy ghi chú tình trạng đại diện cho sản phẩm cha
      const firstOldBlockWithNote = conditionBlocks.find(b => (b.tinhTrang || '').toLowerCase().includes('cũ') && b.ghiChu?.trim());
      const representativeNote = firstOldBlockWithNote ? firstOldBlockWithNote.ghiChu.trim() : formData.ghiChuTinhTrang;

      const representativeTinhTrang = useVariants && conditionBlocks.length > 0 
        ? [...new Set(conditionBlocks.map(b => b.tinhTrang.trim()))].join(', ')
        : (formData.tinhTrang || 'Mới 100% nguyên seal');

      const payload = {
        TenSanPham: formData.tenSanPham.trim(),
        TacGia: formData.tacGia.trim() || 'Đang cập nhật',
        NhaXuatBan: formData.nhaXuatBan.trim() || 'NXB Kim Đồng',
        ISBN: formData.isbn.trim() || null,
        DanhMucId: Number(formData.danhMucId) || fallbackCatId,
        SoTap: Number(formData.soTap) || 1,
        MoTa: formData.moTa.trim() || '',

        // 2. Thông tin bán hàng của Shop
        Gia: Number(formData.gia),
        GiaKhuyenMai: formData.giaKhuyenMai ? Number(formData.giaKhuyenMai) : null,
        SoLuongTon: Number(formData.soLuongTon) >= 0 ? Number(formData.soLuongTon) : 50,
        TinhTrang: representativeTinhTrang.slice(0, 150),
        GhiChuTinhTrang: representativeNote ? representativeNote.slice(0, 300) : null,
        PhienBan: computedVariantsString.slice(0, 100),
        TenNhomPhanLoai1: useVariants ? 'Tình trạng' : null,
        TenNhomPhanLoai2: useVariants ? 'Tập truyện' : null,
        BienThes: bienThesPayload,
        NguongCanhBao: Number(formData.nguongCanhBao) >= 0 ? Number(formData.nguongCanhBao) : 10,

        // 3. Thông tin vận chuyển đóng gói
        KhoiLuong: Number(formData.khoiLuong) > 0 ? Number(formData.khoiLuong) : 250,
        ChieuDai: Number(formData.chieuDai) > 0 ? Number(formData.chieuDai) : 20,
        ChieuRong: Number(formData.chieuRong) > 0 ? Number(formData.chieuRong) : 14,
        ChieuCao: Number(formData.chieuCao) > 0 ? Number(formData.chieuCao) : 3,
        KichThuoc: formData.kichThuoc || `${formData.chieuDai || 20} x ${formData.chieuRong || 14} x ${formData.chieuCao || 3} cm`,

        // Xuất bản & định dạng
        DoTuoi: formData.doTuoi || '13+ (Thiếu niên)',
        HinhThuc: formData.hinhThuc || 'Bìa mềm (Phổ thông)',
        NgonNgu: formData.ngonNgu || 'Tiếng Việt (Bản dịch chính thức)',
        SoTrang: formData.soTrang ? Number(formData.soTrang) : 192,
        NamXuatBan: formData.namXuatBan ? Number(formData.namXuatBan) : new Date().getFullYear(),

        // Trạng thái: Lưu Nháp hoặc Đăng Bán Trực Tiếp (Bỏ Pending duyệt)
        TrangThai: isDraft ? 'Draft' : 'DangBan',
        TrangThaiHoatDong: !isDraft,

        // Hình ảnh
        DuongDanAnh: images[0] || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500',
        HinhAnhPhu: images.slice(1)
      };

      const prodId = targetEditId || activeProduct?.SanPhamId || activeProduct?.sanPhamId;
      if (prodId) {
        await sellerApi.updateProduct(prodId, payload);
        setSuccessMsg(isDraft ? 'Đã lưu thay đổi vào bản nháp thành công!' : 'Đã cập nhật thông tin tác phẩm thành công!');
      } else {
        await sellerApi.addProduct(payload);
        setSuccessMsg(isDraft ? 'Đã lưu bản nháp thành công! Bạn có thể tiếp tục hoàn thiện sau.' : 'Đăng tác phẩm lên sàn thành công! Tác phẩm đã được mở bán trực tiếp.');
      }

      setTimeout(() => {
        if (onSuccess) onSuccess();
      }, 1000);
    } catch (err) {
      console.error('Lỗi khi lưu sản phẩm:', err);
      setErrorMsg(err.message || 'Không thể lưu tác phẩm lên CSDL SQL Server. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingProduct) {
    return (
      <div className="max-w-[1440px] mx-auto p-12 bg-white rounded-2xl border border-slate-200 text-center flex flex-col items-center justify-center space-y-3 min-h-[400px]">
        <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
        <p className="text-sm font-bold text-slate-700">Đang nạp toàn bộ thông tin và biến thể tác phẩm...</p>
        <p className="text-xs text-slate-400">Vui lòng chờ trong giây lát</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto space-y-4 pb-32 animate-in fade-in duration-300">
      
      {/* HEADER BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2.5 hover:bg-slate-100 rounded-2xl transition-colors text-slate-500 hover:text-slate-800 cursor-pointer border border-slate-200"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <span>{targetEditId || activeProduct ? 'Chỉnh Sửa Thông Tin Tác Phẩm' : 'Đăng Bán Tác Phẩm Truyện Mới'}</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Hỗ trợ bán đa dạng tình trạng (Mới / Sưu tầm / Cũ) và nhiều tập truyện trong cùng một sản phẩm
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Mở Bán Trực Tiếp (Không cần duyệt)</span>
          </span>
        </div>
      </div>

      {/* THÔNG BÁO LỖI / THÀNH CÔNG */}
      {errorMsg && (
        <div className="p-4 bg-rose-50 border-2 border-rose-200 rounded-2xl flex items-center justify-between gap-3 text-rose-800 text-xs font-bold shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg('')} className="p-1 hover:bg-rose-100 rounded-lg cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-50 border-2 border-emerald-200 rounded-2xl flex items-center gap-2 text-emerald-800 text-xs font-bold shadow-xs animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* BANNER THÔNG BÁO QUYỀN CHỈNH SỬA MINH BẠCH KHI Ở CHẾ ĐỘ SỬA SẢN PHẨM */}
      {isEditMode && (
        <div className="bg-gradient-to-r from-amber-50/90 to-orange-50/80 border border-amber-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-xs font-bold text-slate-900">
                  Chế độ Chỉnh sửa tác phẩm (#{targetEditId || activeProduct?.SanPhamId})
                </h4>
                {hasOrders ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200">
                    Đã có {activeProduct?.SoLuongDaBan || 'nhiều'} cuốn được đặt mua
                  </span>
                ) : isPublished ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">
                    Đang niêm yết bán trên sàn
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Bản nháp
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-slate-600">
                <div className="p-2.5 bg-white/80 rounded-xl border border-amber-100">
                  <span className="font-bold text-emerald-700">✓ Cho phép chỉnh sửa tự do:</span> Giá bán, Giá khuyến mãi, Tồn kho từng tập/biến thể, Mô tả cốt truyện, Ghi chú tình trạng sách cũ, Thư viện ảnh, Thêm tập mới &amp; Bật/Tắt bán từng tập.
                </div>
                <div className="p-2.5 bg-white/80 rounded-xl border border-amber-100">
                  <span className="font-bold text-rose-700">🔒 Cố định an toàn:</span> {isIdentityLocked ? 'Tên tác phẩm, Hình thức và Thể loại được khóa cố định để bảo toàn tính minh bạch cho khách hàng và lịch sử đối soát đơn hàng.' : 'Không xóa cứng biến thể đã có đơn hàng; cước vận chuyển chỉ áp dụng cho đơn đặt mới.'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">

        {/* ============================================================== */}
        {/* HÀNG 1: MỤC 1 & MỤC 2 CHUNG DÒNG (2 CỘT SONG SONG) */}
        {/* ============================================================== */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">

          {/* MỤC 1: THÔNG TIN XUẤT BẢN & BỘ TRUYỆN (SERIES) */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3.5">
            <div className="border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-orange-500" />
                1. Thông Tin Xuất Bản &amp; Bộ Truyện (Series)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Thông tin xuất bản chi tiết hiển thị trực quan cho Người Mua trên sàn Bookora
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

              {/* 1. Tên tựa truyện đầy đủ * */}
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1">
                    {isIdentityLocked && <Lock className="w-3.5 h-3.5 text-amber-600" />}
                    <span>Tên tựa truyện đầy đủ</span>
                    <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10px] text-slate-400 font-mono">{(formData.tenSanPham || '').length}/250</span>
                </div>
                <input
                  type="text"
                  maxLength={250}
                  readOnly={isIdentityLocked}
                  placeholder="Ví dụ: Thám Tử Lừng Danh Conan"
                  value={formData.tenSanPham}
                  onChange={(e) => setFormData({ ...formData, tenSanPham: e.target.value })}
                  required
                  className={`w-full px-3 py-2 text-xs font-bold rounded-xl border focus:outline-hidden ${
                    isIdentityLocked
                      ? 'bg-slate-100/90 text-slate-600 border-slate-200 cursor-not-allowed select-none'
                      : 'bg-white text-slate-800 border-slate-200 focus:ring-2 focus:ring-orange-400'
                  }`}
                />
                {isIdentityLocked ? (
                  <p className="text-[11px] text-amber-700 mt-1 flex items-center gap-1 font-medium">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>Tên tác phẩm đã niêm yết trên sàn không thể thay đổi để bảo toàn tính minh bạch cho khách hàng và lịch sử đơn hàng.</span>
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-500 mt-1">
                    💡 Nhập tên bộ truyện chung; tập cụ thể hoặc bản đặc biệt/trọn bộ sẽ chọn ở mục 3 (Phân loại tình trạng &amp; tập truyện).
                  </p>
                )}
              </div>

              {/* 2. Thể loại truyện (Danh mục sàn) * */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  {isIdentityLocked && <Lock className="w-3 h-3 text-amber-600 inline mr-1" />}
                  <span>Thể loại truyện (Danh mục sàn)</span> <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.danhMucId}
                  onChange={(e) => setFormData({ ...formData, danhMucId: e.target.value })}
                  required
                  disabled={categoriesLoading || isIdentityLocked}
                  className={`w-full px-3 py-2 text-xs border rounded-xl focus:outline-hidden ${
                    isIdentityLocked
                      ? 'bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed'
                      : 'bg-white border-slate-200 focus:ring-2 focus:ring-orange-400'
                  }`}
                >
                  {categoriesLoading ? (
                    <option value="">Đang tải danh mục từ Ban quản trị...</option>
                  ) : categories.length > 0 ? (
                    <>
                      <option value="">-- Chọn thể loại danh mục --</option>
                      {categories.map((c) => (
                        <option key={c.DanhMucId || c.danhMucId} value={c.DanhMucId || c.danhMucId}>
                          {c.TenDanhMuc || c.tenDanhMuc}
                        </option>
                      ))}
                    </>
                  ) : (
                    <option value="" disabled>-- Chưa có danh mục nào từ sàn --</option>
                  )}
                </select>
                {isIdentityLocked && (
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Cố định theo thể loại đã phê duyệt ban đầu</span>
                )}
              </div>

              {/* 3. Tác giả / Họa sĩ sáng tác */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-800">Tác giả / Họa sĩ sáng tác</label>
                  <span className="text-[10px] text-slate-400 font-mono">{(formData.tacGia || '').length}/150</span>
                </div>
                <input
                  type="text"
                  maxLength={150}
                  placeholder="Gosho Aoyama"
                  value={formData.tacGia}
                  onChange={(e) => setFormData({ ...formData, tacGia: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                />
              </div>

              {/* 4. Nhà xuất bản */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-800">Nhà xuất bản</label>
                  <span className="text-[10px] text-slate-400 font-mono">{(formData.nhaXuatBan || '').length}/150</span>
                </div>
                <input
                  type="text"
                  maxLength={150}
                  placeholder="NXB Kim Đồng"
                  value={formData.nhaXuatBan}
                  onChange={(e) => setFormData({ ...formData, nhaXuatBan: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                />
              </div>

              {/* 5. Hình thức bìa sách */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  {isIdentityLocked && <Lock className="w-3 h-3 text-amber-600 inline mr-1" />}
                  <span>Hình thức bìa sách</span>
                </label>
                <select
                  value={formData.hinhThuc}
                  onChange={(e) => setFormData({ ...formData, hinhThuc: e.target.value })}
                  disabled={isIdentityLocked}
                  className={`w-full px-3 py-2 text-xs border rounded-xl focus:outline-hidden ${
                    isIdentityLocked
                      ? 'bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed'
                      : 'bg-white border-slate-200 focus:ring-2 focus:ring-orange-400'
                  }`}
                >
                  <option value="Bìa mềm (Phổ thông)">Bìa mềm (Phổ thông)</option>
                  <option value="Bìa rời / Có áo bìa (Dust Jacket)">Bìa rời / Có áo bìa (Dust Jacket)</option>
                  <option value="Bìa cứng (Hardcover)">Bìa cứng (Hardcover)</option>
                  <option value="Bản đặc biệt / Limited">Bản đặc biệt / Limited (Kèm quà)</option>
                  <option value="Boxset / Hộp sưu tầm">Boxset / Hộp sưu tầm</option>
                </select>
                {isIdentityLocked && (
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Không thể đổi bản chất sản phẩm (tập lẻ vs Boxset) khi đã niêm yết</span>
                )}
              </div>

              {/* 6. Ngôn ngữ tác phẩm */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">Ngôn ngữ tác phẩm</label>
                <select
                  value={formData.ngonNgu}
                  onChange={(e) => setFormData({ ...formData, ngonNgu: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                >
                  <option value="Tiếng Việt (Bản dịch chính thức)">Tiếng Việt (Bản dịch chính thức)</option>
                  <option value="Tiếng Nhật (Bản gốc Raw)">Tiếng Nhật (Bản gốc Raw)</option>
                  <option value="Tiếng Anh (English Edition)">Tiếng Anh (English Edition)</option>
                </select>
              </div>

              {/* 7. Mã ISBN */}
              <div className="sm:col-span-1">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-800">Mã ISBN</label>
                  <span className="text-[10px] text-slate-400 font-mono">{(formData.isbn || '').length}/30</span>
                </div>
                <input
                  type="text"
                  maxLength={30}
                  placeholder="978-604-..."
                  value={formData.isbn}
                  onChange={(e) => setFormData({ ...formData, isbn: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                />
              </div>

              {/* CỤM 3 TRƯỜNG NGẮN GỌN GÀNG: SỐ TRANG | NĂM XB | ĐỘ TUỔI */}
              <div className="sm:col-span-2 grid grid-cols-3 gap-2.5">
                {/* 8. Số trang */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Số trang</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="192"
                    value={formData.soTrang || ''}
                    onChange={(e) => setFormData({ ...formData, soTrang: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                  />
                </div>

                {/* 9. Năm XB */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Năm XB</label>
                  <input
                    type="number"
                    min="1990"
                    max="2035"
                    placeholder="2026"
                    value={formData.namXuatBan || ''}
                    onChange={(e) => setFormData({ ...formData, namXuatBan: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                  />
                </div>

                {/* 10. Độ tuổi */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Độ tuổi</label>
                  <select
                    value={formData.doTuoi}
                    onChange={(e) => setFormData({ ...formData, doTuoi: e.target.value })}
                    className="w-full px-2 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                  >
                    <option value="Mọi lứa tuổi">Mọi lứa tuổi</option>
                    <option value="13+ (Thiếu niên)">13+ (Thiếu niên)</option>
                    <option value="16+ (Thanh niên)">16+ (Thanh niên)</option>
                    <option value="18+ (Trưởng thành)">18+ (Trưởng thành)</option>
                  </select>
                </div>
              </div>

            </div>
          </div>

          {/* MỤC 2: HÌNH ẢNH BÌA & THƯ VIỆN ẢNH (GALLERY) */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3.5">
            <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-orange-500" />
                  2. Hình Ảnh Bìa &amp; Thư Viện Ảnh (Gallery)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Ảnh đầu tiên là ảnh bìa đại diện trên sàn Bookora (Tỷ lệ 3:4)</p>
              </div>
              <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">{images.length}/8 hình ảnh</span>
            </div>

            {/* Gallery Grid */}
            <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-4 gap-2.5">
              {images.map((imgUrl, index) => (
                <div
                  key={index}
                  className="group relative aspect-[3/4] rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shadow-2xs"
                >
                  <img
                    src={imgUrl}
                    alt={`Ảnh ${index + 1}`}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.target.src = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500';
                    }}
                  />

                  {index === 0 && (
                    <span className="absolute top-1.5 left-1.5 bg-orange-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full shadow-sm">
                      Ảnh Bìa
                    </span>
                  )}

                  <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 p-1.5">
                    {index !== 0 && (
                      <button
                        type="button"
                        onClick={() => handleSetMainImage(index)}
                        className="px-1.5 py-1 bg-white hover:bg-orange-50 text-slate-800 text-[10px] font-bold rounded-lg shadow-sm w-full transition-colors cursor-pointer"
                      >
                        Đặt làm bìa
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(index)}
                      className="p-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg shadow-sm transition-colors cursor-pointer"
                      title="Xóa ảnh này"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}

              {images.length < 8 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="aspect-[3/4] border-2 border-dashed border-slate-300 hover:border-orange-500 hover:bg-orange-50/30 rounded-2xl flex flex-col items-center justify-center p-2 text-center text-slate-500 hover:text-orange-600 transition-all cursor-pointer group disabled:opacity-50"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin text-orange-500 mb-1" />
                      <span className="text-[10px] font-bold">Đang nén...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-5 h-5 mb-1 text-slate-400 group-hover:text-orange-500 group-hover:-translate-y-0.5 transition-transform" />
                      <span className="text-[10px] font-bold">Tải ảnh lên</span>
                      <span className="text-[8px] text-slate-400 mt-0.5">JPG, PNG, WEBP</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              multiple
              accept="image/*"
              className="hidden"
            />

            {/* Dán link URL ảnh */}
            <div className="space-y-1.5 pt-1">
              <label className="block text-[11px] font-semibold text-slate-600">Hoặc dán link URL ảnh trực tiếp từ mạng (HTTPS)</label>
              <div className="flex gap-2">
                <input
                  type="url"
                  placeholder="Nhập đường dẫn ảnh HTTPS..."
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-3.5 py-1.5 bg-slate-100 hover:bg-orange-50 hover:text-orange-600 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer border border-slate-200"
                >
                  Thêm URL
                </button>
              </div>
            </div>
          </div>

        </div> {/* KẾT THÚC HÀNG 1: MỤC 1 & MỤC 2 */}

        {/* ============================================================== */}
        {/* HÀNG 2: MỤC 3: PHÂN LOẠI TÌNH TRẠNG, TẬP TRUYỆN & GIÁ/TỒN KHO (FULL WIDTH) */}
        {/* ============================================================== */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3.5">
          <div className="border-b border-slate-100 pb-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <Store className="w-4 h-4 text-orange-500" />
                3. Phân Loại Tình Trạng, Tập Truyện &amp; Bảng Giá / Tồn Kho
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Hỗ trợ bán đa dạng tình trạng (Mới / Sưu tầm / Cũ) và nhiều tập truyện trong cùng một sản phẩm
              </p>
            </div>

              <button
                type="button"
                onClick={() => {
                  const nextVal = !useVariants;
                  setUseVariants(nextVal);
                  if (nextVal && (!conditionBlocks || conditionBlocks.length === 0)) {
                    setConditionBlocks([
                      {
                        id: 'block-' + Date.now(),
                        tinhTrang: 'Mới 100% nguyên seal',
                        items: [
                          {
                            id: 'item-1',
                            tenBienThe: 'Bản Tiêu Chuẩn',
                            gia: Number(formData.gia) || 50000,
                            giaKhuyenMai: null,
                            soLuongTon: Number(formData.soLuongTon) || 10,
                            sku: '',
                            isbn: '',
                            ghiChuTinhTrang: '',
                            trangThai: true
                          }
                        ]
                      }
                    ]);
                  }
                }}
                className={`px-3 py-1 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto ${
                  useVariants
                    ? 'bg-orange-50 border-orange-300 text-orange-600'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>{useVariants ? 'Đang bật phân loại' : '+ Bật nhiều phân loại'}</span>
              </button>
            </div>

          {/* CHẾ ĐỘ PHÂN NHÓM THEO TÌNH TRẠNG -> CHỌN TẬP / BIẾN THỂ CON */}
          {useVariants ? (
            <div className="space-y-5 pt-1">
              
              {/* DANH SÁCH CÁC KHỐI TÌNH TRẠNG */}
              <div className="space-y-5">
                {conditionBlocks.map((block, bIdx) => {
                  const isOld = (block.tinhTrang || '').toLowerCase().includes('cũ');

                  return (
                    <div 
                      key={block.id}
                      className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden transition-all hover:border-orange-300"
                    >
                      {/* HEADER CỦA KHỐI TÌNH TRẠNG */}
                      <div className="p-4 bg-slate-50/80 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 flex-1 flex-wrap">
                          <span className="w-7 h-7 rounded-full bg-orange-500 text-white font-black text-xs flex items-center justify-center shadow-xs">
                            {bIdx + 1}
                          </span>

                          {/* Badge nhận diện Mới / Cũ */}
                          {isOld ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-800 text-[11px] font-bold rounded-lg border border-amber-200">
                              <BookOpen className="w-3.5 h-3.5 text-amber-600" />
                              <span>Sách đã qua sử dụng / Sách cũ</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-800 text-[11px] font-bold rounded-lg border border-emerald-200">
                              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Sách mới nguyên bản</span>
                            </span>
                          )}

                          {/* Input tên tình trạng */}
                          <div className="flex-1 min-w-[240px]">
                            <input
                              type="text"
                              value={block.tinhTrang}
                              onChange={(e) => handleUpdateConditionBlock(block.id, 'tinhTrang', e.target.value)}
                              placeholder="Nhập tên tình trạng (Ví dụ: Mới 100% nguyên seal, Sách cũ 95%)..."
                              className="w-full px-3 py-1.5 text-xs font-bold border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white"
                            />
                          </div>
                        </div>

                        {/* Nút xóa khối nếu có > 1 khối */}
                        {conditionBlocks.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveConditionBlock(block.id)}
                            className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-xl border border-rose-200 transition-colors cursor-pointer flex items-center gap-1 self-end sm:self-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa khối {bIdx + 1}</span>
                          </button>
                        )}
                      </div>

                      <div className="p-4 sm:p-5 space-y-4">
                        {/* GỢI Ý ĐẶT TÊN TÌNH TRẠNG CHO KHỐI NÀY */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="text-slate-500 font-bold">Gợi ý đặt tên tình trạng:</span>
                          {[
                            'Mới 100% nguyên seal',
                            'Sách cũ sưu tầm 95%',
                            'Sách cũ 90%',
                            'Sách cũ 85% (đọc tốt)',
                            'Bản sưu tầm đặc biệt'
                          ].map(sug => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => handleUpdateConditionBlock(block.id, 'tinhTrang', sug)}
                              className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                                block.tinhTrang === sug
                                  ? 'bg-orange-500 text-white border-orange-500 font-bold shadow-2xs'
                                  : 'bg-slate-50 hover:bg-orange-50 text-slate-700 border-slate-200'
                              }`}
                            >
                              {sug}
                            </button>
                          ))}
                        </div>

                        {/* Ô GHI CHÚ TÌNH TRẠNG (TỰ ĐỘNG HIỆN VỚI SÁCH CŨ, ẨN VỚI SÁCH MỚI) */}
                        {isOld && (
                          <div className="p-3.5 bg-amber-50/80 rounded-2xl border border-amber-200 space-y-1.5 animate-in fade-in">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                              <span>Ghi chú tình trạng sách cũ (áp dụng cho các tập trong khối này):</span>
                            </div>
                            <input
                              type="text"
                              value={block.ghiChu || ''}
                              onChange={(e) => handleUpdateConditionBlock(block.id, 'ghiChu', e.target.value)}
                              placeholder="Ví dụ: Quăn nhẹ góc bìa, ruột sạch không vết mực, ngả vàng nhẹ theo thời gian..."
                              className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-xl focus:ring-2 focus:ring-amber-500 text-slate-800 placeholder:text-amber-800/40"
                            />
                            <p className="text-[11px] text-amber-800">
                              💡 Thông tin này sẽ hiển thị thành thẻ thông báo màu vàng trực quan cho Người Mua khi họ bấm chọn tình trạng &ldquo;{block.tinhTrang}&rdquo;.
                            </p>
                          </div>
                        )}

                        {/* THANH THÊM TẬP / BIẾN THỂ CON TRONG KHỐI */}
                        <div className="bg-slate-50/60 p-3.5 rounded-xl space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <Tag className="w-3.5 h-3.5 text-orange-500" />
                              <span>Danh sách các tập / biến thể thuộc &quot;{block.tinhTrang}&quot;</span>
                            </span>

                            {/* Nút gạt tùy chọn nâng cao */}
                            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={showAdvancedVariants}
                                onChange={(e) => setShowAdvancedVariants(e.target.checked)}
                                className="w-3.5 h-3.5 accent-orange-500 rounded"
                              />
                              <span>Mở rộng (Mã SKU, Mã ISBN, Ghi chú riêng)</span>
                            </label>
                          </div>

                          {/* Chip thêm nhanh tập truyện */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="text-slate-400 font-medium">Bấm để thêm nhanh:</span>
                            {['Tập 1', 'Tập 2', 'Tập 3', 'Tập 4', 'Tập 5', 'Tập 6', 'Tập 7', 'Tập 8', 'Bản thường', 'Bản đặc biệt', 'Trọn bộ'].map(vName => {
                              const isAdded = block.items.some(it => it.tenBienThe?.toLowerCase() === vName.toLowerCase());
                              return (
                                <button
                                  key={vName}
                                  type="button"
                                  disabled={isAdded}
                                  onClick={() => handleAddItemToBlock(block.id, vName)}
                                  className={`px-2 py-0.5 rounded-lg border text-[11px] transition-all cursor-pointer ${
                                    isAdded
                                      ? 'bg-slate-100 text-slate-400 border-slate-200 opacity-60 cursor-not-allowed'
                                      : 'bg-white hover:bg-orange-50 hover:border-orange-300 text-slate-700 border-slate-200 font-medium'
                                  }`}
                                >
                                  + {vName}
                                </button>
                              );
                            })}
                          </div>

                          {/* Ô nhập tên tùy chỉnh */}
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={block.inputVolume || ''}
                              onChange={(e) => handleUpdateConditionBlock(block.id, 'inputVolume', e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddItemToBlock(block.id);
                                }
                              }}
                              placeholder="Hoặc tự gõ tên biến thể (ví dụ: Tập 9, Boxset 1-5, Bản giới hạn...) rồi bấm Thêm"
                              className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddItemToBlock(block.id)}
                              className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer"
                            >
                              + Thêm tập
                            </button>
                          </div>

                          {/* Áp dụng hàng loạt cho khối này (Đã mở rộng độ rộng các ô để không cắt placeholder) */}
                          {block.items.length > 1 && (
                            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200/60 text-[11px]">
                              <span className="font-bold text-slate-800 flex items-center gap-1">
                                <span>⚡ Áp dụng nhanh ({block.items.length} tập):</span>
                              </span>
                              <input
                                type="number"
                                step="1000"
                                min="1000"
                                placeholder="Giá bán chung (đ)"
                                value={block.bulkPrice || ''}
                                onChange={(e) => handleUpdateConditionBlock(block.id, 'bulkPrice', e.target.value)}
                                className="w-40 sm:w-44 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl font-mono font-bold text-orange-600 focus:ring-1 focus:ring-orange-400 placeholder:font-normal placeholder:text-slate-400"
                              />
                              <input
                                type="number"
                                step="1000"
                                placeholder="Giá KM chung (đ)"
                                value={block.bulkDiscountPrice || ''}
                                onChange={(e) => handleUpdateConditionBlock(block.id, 'bulkDiscountPrice', e.target.value)}
                                className="w-40 sm:w-44 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl font-mono focus:ring-1 focus:ring-orange-400 placeholder:text-slate-400"
                              />
                              <input
                                type="number"
                                min="0"
                                placeholder="Tồn kho chung"
                                value={block.bulkStock || ''}
                                onChange={(e) => handleUpdateConditionBlock(block.id, 'bulkStock', e.target.value)}
                                className="w-32 sm:w-36 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl font-mono focus:ring-1 focus:ring-orange-400 placeholder:text-slate-400"
                              />
                              <button
                                type="button"
                                onClick={() => handleApplyBulkToBlock(block.id)}
                                className="px-3.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                                title={`Áp dụng cho tất cả ${block.items.length} tập của nhóm "${block.tinhTrang}"`}
                              >
                                Áp dụng cho cả {block.items.length} tập
                              </button>
                            </div>
                          )}
                        </div>

                        {/* BẢNG CÁC TẬP THUỘC KHỐI NÀY */}
                        <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                          <table className="w-full text-xs text-left border-collapse">
                            <thead className="bg-slate-50 text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                              <tr>
                                <th className="p-3 border-r border-slate-200 min-w-[140px]">Tập / Biến thể con <span className="text-red-500">*</span></th>
                                <th className="p-3 border-r border-slate-200 min-w-[120px]">Giá bán (đ) <span className="text-red-500">*</span></th>
                                <th className="p-3 border-r border-slate-200 min-w-[120px]">Giá KM (đ)</th>
                                <th className="p-3 border-r border-slate-200 min-w-[90px]">Tồn kho <span className="text-red-500">*</span></th>
                                
                                {showAdvancedVariants && (
                                  <>
                                    <th className="p-3 border-r border-slate-200 min-w-[110px]">Mã SKU</th>
                                    <th className="p-3 border-r border-slate-200 min-w-[110px]">Mã ISBN</th>
                                    <th className="p-3 border-r border-slate-200 min-w-[160px]">Ghi chú riêng</th>
                                  </>
                                )}

                                <th className="p-3 border-r border-slate-200 text-center min-w-[80px]">Bật bán</th>
                                <th className="p-3 text-center w-12">Xóa</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {block.items.map((it) => {
                                const isDisabled = it.trangThai === false;

                                return (
                                  <tr
                                    key={it.id}
                                    className={`transition-colors ${isDisabled ? 'bg-slate-100/60 opacity-50' : 'hover:bg-orange-50/20'}`}
                                  >
                                    {/* TÊN TẬP / BIẾN THỂ CON */}
                                    <td className="p-2 border-r border-slate-200 font-bold text-slate-800">
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="text"
                                          maxLength={100}
                                          disabled={isDisabled}
                                          value={it.tenBienThe || ''}
                                          onChange={(e) => handleUpdateItem(block.id, it.id, 'tenBienThe', e.target.value)}
                                          placeholder="Ví dụ: Tập 1"
                                          className="w-full px-2.5 py-1.5 text-xs font-bold border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-400 bg-white disabled:bg-slate-100"
                                        />
                                        {it.hasOrders && (
                                          <span className="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-100 text-blue-700 border border-blue-200 select-none" title="Tập truyện này đã phát sinh đơn hàng">
                                            Có đơn
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    {/* GIÁ BÁN */}
                                    <td className="p-2 border-r border-slate-200">
                                      <input
                                        type="number"
                                        step="1000"
                                        min="1000"
                                        disabled={isDisabled}
                                        value={it.gia || ''}
                                        onChange={(e) => handleUpdateItem(block.id, it.id, 'gia', Number(e.target.value))}
                                        placeholder="65000"
                                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-orange-600 border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-400 bg-white disabled:bg-slate-100"
                                      />
                                    </td>

                                    {/* GIÁ KM (PLACEHOLDER MỜ 'Không có') */}
                                    <td className="p-2 border-r border-slate-200">
                                      <input
                                        type="number"
                                        step="1000"
                                        min="0"
                                        disabled={isDisabled}
                                        placeholder="Không có"
                                        value={it.giaKhuyenMai ?? ''}
                                        onChange={(e) => handleUpdateItem(block.id, it.id, 'giaKhuyenMai', e.target.value ? Number(e.target.value) : null)}
                                        className="w-full px-2.5 py-1.5 text-xs font-mono text-slate-700 border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-400 bg-white placeholder:text-slate-300 disabled:bg-slate-100"
                                      />
                                    </td>

                                    {/* TỒN KHO */}
                                    <td className="p-2 border-r border-slate-200">
                                      <input
                                        type="number"
                                        min="0"
                                        disabled={isDisabled}
                                        value={it.soLuongTon ?? ''}
                                        onChange={(e) => handleUpdateItem(block.id, it.id, 'soLuongTon', Number(e.target.value))}
                                        placeholder="20"
                                        className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-slate-800 border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-400 bg-white disabled:bg-slate-100"
                                      />
                                    </td>

                                    {/* CÁC CỘT TÙY CHỌN NÂNG CAO */}
                                    {showAdvancedVariants && (
                                      <>
                                        <td className="p-2 border-r border-slate-200">
                                          <input
                                            type="text"
                                            maxLength={50}
                                            disabled={isDisabled}
                                            value={it.sku || ''}
                                            onChange={(e) => handleUpdateItem(block.id, it.id, 'sku', e.target.value)}
                                            placeholder="SKU-001"
                                            className="w-full px-2 py-1.5 text-[11px] font-mono border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-400 bg-white disabled:bg-slate-100"
                                          />
                                        </td>
                                        <td className="p-2 border-r border-slate-200">
                                          <input
                                            type="text"
                                            maxLength={30}
                                            disabled={isDisabled}
                                            value={it.isbn || ''}
                                            onChange={(e) => handleUpdateItem(block.id, it.id, 'isbn', e.target.value)}
                                            placeholder="978-..."
                                            className="w-full px-2 py-1.5 text-[11px] font-mono border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-400 bg-white disabled:bg-slate-100"
                                          />
                                        </td>
                                        <td className="p-2 border-r border-slate-200">
                                          <input
                                            type="text"
                                            maxLength={500}
                                            disabled={isDisabled}
                                            value={it.ghiChuTinhTrang || ''}
                                            onChange={(e) => handleUpdateItem(block.id, it.id, 'ghiChuTinhTrang', e.target.value)}
                                            placeholder="Ghi chú riêng cho tập này..."
                                            className="w-full px-2 py-1.5 text-[11px] border border-slate-200 rounded-lg focus:ring-1 focus:ring-orange-400 bg-white disabled:bg-slate-100"
                                          />
                                        </td>
                                      </>
                                    )}

                                    {/* BẬT BÁN (TOGGLE SWITCH HIỆN ĐẠI) */}
                                    <td className="p-2 border-r border-slate-200 text-center">
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateItem(block.id, it.id, 'trangThai', it.trangThai === false ? true : false)}
                                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                                          it.trangThai !== false ? 'bg-orange-500' : 'bg-slate-300'
                                        }`}
                                        title={it.trangThai !== false ? 'Đang bật bán (Bấm để tắt)' : 'Đang tạm ẩn (Bấm để bật)'}
                                      >
                                        <span
                                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                            it.trangThai !== false ? 'translate-x-4' : 'translate-x-0'
                                          }`}
                                        />
                                      </button>
                                    </td>

                                    {/* XÓA TẬP NÀY */}
                                    <td className="p-2 text-center">
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveItemFromBlock(block.id, it.id)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                        title={it.hasOrders ? "Tập này đã có đơn hàng - Bấm để chuyển sang Tắt bán" : "Xóa tập này"}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                      </div>
                    </div>
                  );
                })}
              </div>

              {/* NÚT THÊM KHỐI TÌNH TRẠNG MỚI (BỎ DẤU + BỊ LẶP) */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleAddConditionBlock()}
                  className="w-full py-3.5 border-2 border-dashed border-orange-300 hover:border-orange-500 hover:bg-orange-50/50 bg-white rounded-2xl text-xs font-bold text-orange-600 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
                >
                  <Plus className="w-4 h-4 text-orange-600" />
                  <span>Thêm Nhóm Tình Trạng Khác (Ví dụ: Thêm Sách Cũ hoặc Sách Mới)</span>
                </button>
              </div>

              {/* THANH TÓM TẮT 1 DÒNG DUY NHẤT NGAY CHÂN BẢNG */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 rounded-2xl text-xs border border-slate-200">
                <div className="flex items-center gap-4 text-slate-700 flex-wrap">
                  <span>
                    Đang bán: <strong className="text-emerald-700 font-bold">{matrixSummary.activeCount}</strong> biến thể
                  </span>
                  <span>|</span>
                  <span>
                    Tổng tồn kho: <strong className="text-slate-900 font-bold">{matrixSummary.totalStock.toLocaleString('vi-VN')} cuốn</strong>
                  </span>
                  <span>|</span>
                  <span>
                    Khoảng giá: <strong className="text-orange-600 font-black">{matrixSummary.priceRange}</strong>
                  </span>
                </div>

                {/* Ngưỡng cảnh báo sắp hết hàng đặt gọn gàng */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500">Ngưỡng cảnh báo hết hàng:</span>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={formData.nguongCanhBao}
                    onChange={(e) => setFormData({ ...formData, nguongCanhBao: Number(e.target.value) })}
                    className="w-16 px-2 py-1 text-xs font-mono font-bold border border-slate-200 rounded-lg text-center bg-white"
                    title="Áp dụng chung làm ngưỡng cảnh báo cho từng biến thể"
                  />
                  <span className="text-[11px] text-slate-400">cuốn/loại</span>
                </div>
              </div>

            </div>
          ) : (
            /* TRƯỜNG HỢP KHÔNG DÙNG BIẾN THỂ: SẢN PHẨM ĐƠN GIẢN */
            <div className="space-y-4 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Giá Bán Niêm Yết (VNĐ) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="1000"
                    min="1000"
                    value={formData.gia}
                    onChange={(e) => setFormData({ ...formData, gia: Number(e.target.value) })}
                    required
                    className="w-full px-3.5 py-2.5 text-sm font-mono font-black text-orange-600 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Bằng chữ: <strong>{Number(formData.gia || 0).toLocaleString('vi-VN')} đồng</strong>
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Giá Khuyến Mãi (VNĐ)
                  </label>
                  <input
                    type="number"
                    step="1000"
                    min="0"
                    placeholder="Không có (giữ giá niêm yết)"
                    value={formData.giaKhuyenMai ?? ''}
                    onChange={(e) => setFormData({ ...formData, giaKhuyenMai: e.target.value ? Number(e.target.value) : null })}
                    className="w-full px-3.5 py-2.5 text-sm font-mono font-bold text-slate-800 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    {formData.giaKhuyenMai && formData.giaKhuyenMai > 0
                      ? `Giảm ${Math.round(((formData.gia - formData.giaKhuyenMai) / formData.gia) * 100)}% so với giá gốc`
                      : 'Bỏ trống nếu bán đúng giá niêm yết'}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Số lượng tồn kho (Cuốn) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.soLuongTon}
                    onChange={(e) => setFormData({ ...formData, soLuongTon: Number(e.target.value) })}
                    required
                    className="w-full px-3.5 py-2.5 text-sm font-mono font-bold text-slate-800 border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white"
                  />
                  <span className="text-[11px] text-slate-400 mt-1 block">
                    Tổng số sách sẵn sàng giao cho khách
                  </span>
                </div>
              </div>

              {/* Tình trạng & Ghi chú tình trạng sách cũ khi không dùng biến thể */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-slate-100">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">Tình trạng sách</label>
                    <span className="text-[10px] text-slate-400 font-mono">{(formData.tinhTrang || '').length}/200</span>
                  </div>
                  <input
                    type="text"
                    maxLength={200}
                    value={formData.tinhTrang}
                    onChange={(e) => setFormData({ ...formData, tinhTrang: e.target.value })}
                    placeholder="Ví dụ: Mới 100% nguyên seal hoặc Sách cũ 90%..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">Ghi chú chi tiết tình trạng sách cũ</label>
                    <span className="text-[10px] text-slate-400 font-mono">{(formData.ghiChuTinhTrang || '').length}/500</span>
                  </div>
                  <input
                    type="text"
                    maxLength={500}
                    value={formData.ghiChuTinhTrang}
                    onChange={(e) => setFormData({ ...formData, ghiChuTinhTrang: e.target.value })}
                    placeholder="Vết ố nhẹ mép sách, cấn góc, bookmark, quà tặng kèm..."
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white"
                  />
                </div>
              </div>
            </div>
          )}

        </div> {/* KẾT THÚC HÀNG 2: MỤC 3 (FULL WIDTH) */}

        {/* ============================================================== */}
        {/* HÀNG 3: MỤC 4 & MỤC 5 CHUNG DÒNG (2 CỘT SONG SONG) */}
        {/* ============================================================== */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">

          {/* MỤC 4: THÔNG TIN VẬN CHUYỂN ĐÓNG GÓI */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3.5">
            <div className="border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <Truck className="w-4 h-4 text-orange-500" />
                4. Thông Tin Vận Chuyển Đóng Gói
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Thông số khối lượng và kích thước đóng hộp dùng để tính cước phí vận chuyển khi giao hàng
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Khối lượng <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    max="50000"
                    step="10"
                    value={formData.khoiLuong}
                    onChange={(e) => setFormData({ ...formData, khoiLuong: Number(e.target.value) })}
                    className="w-full pl-3 pr-7 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                  />
                  <span className="text-xs text-slate-400 absolute right-2.5 top-2 font-bold">g</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Dài (cm) <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={formData.chieuDai}
                  onChange={(e) => setFormData({ ...formData, chieuDai: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Rộng (cm) <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={formData.chieuRong}
                  onChange={(e) => setFormData({ ...formData, chieuRong: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Cao (cm) <span className="text-red-500">*</span></label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={formData.chieuCao}
                  onChange={(e) => setFormData({ ...formData, chieuCao: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 bg-white focus:outline-hidden"
                />
              </div>
            </div>

            {/* HỘP LƯU Ý GIAO HÀNG & MINH BẠCH VẬN CHUYỂN */}
            <div className="p-3 bg-blue-50/80 rounded-xl border border-blue-200 flex items-start gap-2">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p className="text-[11px] text-blue-900 leading-relaxed">
                <strong>Lưu ý giao hàng:</strong> Thay đổi khối lượng &amp; kích thước đóng gói chỉ áp dụng để tính cước phí vận chuyển cho các đơn hàng đặt mới sau này; hoàn toàn không làm thay đổi cước phí hay quy cách của các đơn hàng đang chuẩn bị hoặc đang giao.
              </p>
            </div>

            <p className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-200/60 flex items-center gap-1.5">
              <span>📦</span>
              <span>Kích thước đóng gói tiêu chuẩn: <strong>{formData.chieuDai || 20} x {formData.chieuRong || 14} x {formData.chieuCao || 3} cm</strong> ({formData.khoiLuong || 250}g).</span>
            </p>
          </div>

          {/* MỤC 5: TÓM TẮT CỐT TRUYỆN & GIỚI THIỆU */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-2.5">
            <div className="border-b border-slate-100 pb-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <FileText className="w-4 h-4 text-orange-500" />
                  5. Giới Thiệu Cốt Truyện &amp; Quà Tặng Kèm
                </h3>
                <span className="text-[10px] text-slate-400 font-mono">{(formData.moTa || '').length}/4000</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">Tóm tắt nội dung hấp dẫn, quà tặng kèm (bookmark, postcard, poster) cho bạn đọc (cho phép sửa tự do)</p>
            </div>

            <textarea
              rows="6"
              maxLength={4000}
              placeholder="Nhập tóm tắt cốt truyện, thông điệp tác giả, quà tặng kèm theo tác phẩm..."
              value={formData.moTa}
              onChange={(e) => setFormData({ ...formData, moTa: e.target.value })}
              className="w-full p-3 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-orange-400 focus:outline-hidden leading-relaxed resize-none bg-white"
            />
          </div>

        </div> {/* KẾT THÚC HÀNG 3: MỤC 4 & MỤC 5 */}

        {/* ============================================================== */}
        {/* STICKY BOTTOM ACTION BAR: HỦY BỎ | LƯU BẢN NHÁP | ĐĂNG BÁN NGAY */}
        {/* ============================================================== */}
        <div className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md p-4 rounded-3xl border border-slate-200/90 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-3 -mx-2 sm:mx-0">
          <button
            type="button"
            onClick={onBack}
            className="w-full sm:w-auto px-5 py-2.5 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer text-center"
          >
            Hủy Bỏ
          </button>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            {/* NÚT LƯU BẢN NHÁP */}
            <button
              type="button"
              onClick={(e) => handleSubmit(e, true)}
              disabled={submitting || isUploading}
              className="w-full sm:w-auto px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-4 h-4 text-slate-500" />
              <span>Lưu Bản Nháp</span>
            </button>

            {/* NÚT ĐĂNG BÁN NGAY / LƯU THAY ĐỔI */}
            <button
              type="submit"
              disabled={submitting || isUploading}
              className="w-full sm:w-auto px-7 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-xs font-bold shadow-md shadow-orange-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{isEditMode ? 'Lưu Thay Đổi Sản Phẩm' : 'Đăng Bán Ngay Lên Sàn'}</span>
                </>
              )}
            </button>
          </div>
        </div>

      </form>
    </div>
  );
}
