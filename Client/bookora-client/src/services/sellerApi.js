import api from './api.js';

// Dịch vụ kết nối API Kênh Người Bán (Seller Center) với Backend ASP.NET Core & SQL Server thật
export const sellerApi = {
  // 1. Quản lý thông tin gian hàng (CuaHang) - Backend tự giải mã từ JWT Token
  getShop: async () => {
    return await api.get('/seller/shop');
  },

  getPublicShopProfile: async (shopId) => {
    return await api.get(`/seller/public-shop/${shopId}`);
  },

  updateShop: async (data) => {
    return await api.put('/seller/shop', data);
  },

  registerShop: async (data) => {
    return await api.post('/seller/register-shop', data);
  },

  // 2. Thống kê Dashboard Kênh Người Bán - Backend tự giải mã từ JWT Token
  getDashboard: async () => {
    return await api.get('/seller/dashboard');
  },

  // 3. Quản lý tác phẩm / truyện tranh (SanPham) - Backend tự giải mã từ JWT Token
  getProducts: async (shopIdOrParams = {}, maybeParams = {}) => {
    // Hỗ trợ cả getProducts() và getProducts(shopId, params) cũ để tương thích ngược
    const params = typeof shopIdOrParams === 'object' && shopIdOrParams !== null ? shopIdOrParams : maybeParams;
    return await api.get('/seller/products', params);
  },

  getProductDetail: async (id) => {
    return await api.get(`/seller/products/${id}`);
  },

  addProduct: async (data) => {
    return await api.post('/seller/products', data);
  },

  updateProduct: async (id, data) => {
    return await api.put(`/seller/products/${id}`, data);
  },

  deleteProduct: async (id) => {
    return await api.delete(`/seller/products/${id}`);
  },

  // 4. Quản lý đơn hàng (DonHang & ChiTietDonHang) - Backend tự giải mã từ JWT Token
  getOrders: async () => {
    return await api.get('/seller/orders');
  },

  updateOrderStatus: async (orderId, newStatus) => {
    return await api.put(`/seller/orders/${orderId}/status`, { newStatus });
  },

  requestPayout: async (orderId, bankData = {}) => {
    return await api.post(`/seller/orders/${orderId}/request-payout`, bankData);
  },

  confirmReturnedStock: async (orderId) => {
    return await api.post(`/seller/orders/${orderId}/confirm-returned-stock`);
  },

  // 5. Quản lý mã giảm giá (MaGiamGia) - Backend tự giải mã từ JWT Token
  getVouchers: async () => {
    return await api.get('/seller/vouchers');
  },

  createVoucher: async (data) => {
    return await api.post('/seller/vouchers', data);
  },

  updateVoucher: async (id, data) => {
    return await api.put(`/seller/vouchers/${id}`, data);
  },

  toggleVoucher: async (id) => {
    return await api.put(`/seller/vouchers/${id}/toggle`, {});
  },

  deleteVoucher: async (id) => {
    return await api.delete(`/seller/vouchers/${id}`);
  },

  // 6. Danh mục thể loại truyện (DanhMuc)
  getCategories: async () => {
    return await api.get('/danhmuc');
  },

  // 7. Quản lý bộ truyện (BoTruyen / Series)
  getSeries: async (search) => {
    return await api.get('/series', { search });
  },

  createSeries: async (data) => {
    return await api.post('/series', data);
  },

  // 8. Cập nhật giá giảm nhanh (Quản lý giảm giá)
  updateProductDiscount: async (id, discountData) => {
    const payload = typeof discountData === 'object' && discountData !== null
      ? discountData
      : { giaKhuyenMai: discountData };
    return await api.put(`/seller/products/${id}/discount`, payload);
  },

  // 9. Lấy thông báo người bán từ SQL Server - Backend tự giải mã từ JWT Token
  getNotifications: async () => {
    return await api.get('/seller/notifications');
  },

  // 10. Quản lý Ví tiền & Quyết toán của Seller (Ví Tiền & Doanh Thu)
  getWallet: async () => {
    return await api.get('/seller/wallet');
  },

  getWalletTransactions: async (params = {}) => {
    return await api.get('/seller/wallet/transactions', params);
  },

  withdrawWallet: async (data) => {
    return await api.post('/seller/wallet/payout', data);
  },

  updateBankInfo: async (data) => {
    return await api.put('/seller/wallet/bank', data);
  },

  instantReleaseEscrow: async (orderId) => {
    return await api.post(`/seller/wallet/instant-release/${orderId}`);
  },

  recalculateWallet: async () => {
    return await api.post('/seller/wallet/recalculate');
  },

  depositWallet: async (data) => {
    return await api.post('/seller/wallet/deposit', data);
  },

  // 10.1. Quản lý Yêu cầu Đổi trả & Khiếu nại từ khách hàng (DoiTra)
  getReturns: async () => {
    return await api.get('/seller/returns');
  },

  respondReturn: async (id, data) => {
    return await api.put(`/seller/returns/${id}/respond`, data);
  },

  confirmReturnReceived: async (id, data) => {
    return await api.put(`/seller/returns/${id}/confirm-received`, data);
  },

  // 11. Tải ảnh lên máy chủ (Upload Controller - lưu vào wwwroot/uploads/products)
  // Gửi trực tiếp port Backend (7131 / 5154) để tránh bị proxy localhost:3000 bóp dung lượng file
  uploadImages: async (files) => {
    const formData = new FormData();
    const fileList = Array.isArray(files) ? files : [files];

    fileList.forEach((file) => {
      const fileName = file.name || 'image.jpg';
      // Đính kèm key 'files' và cả 'file' để tương thích 100% với Backend
      formData.append('files', file, fileName);
      formData.append('file', file, fileName);
    });

    const token = localStorage.getItem('accessToken');
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    // Danh sách endpoint ưu tiên gọi thẳng port Backend
    const endpoints = [
      'https://localhost:7131/api/upload/images',
      'http://localhost:5154/api/upload/images',
      '/api/upload/images'
    ];

    let lastError = null;

    for (const url of endpoints) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers, // KHÔNG set Content-Type để browser tự sinh boundary
          body: formData,
        });

        const text = await response.text();
        let res = null;
        try {
          res = JSON.parse(text);
        } catch {
          res = text;
        }

        if (response.ok) {
          const data = res?.Data || res?.data || res;
          let list = [];
          if (Array.isArray(data)) {
            list = data.map(item => item?.Url || item?.url || item);
          } else if (data?.Urls || data?.urls) {
            list = data.Urls || data.urls;
          } else if (data?.Url || data?.url) {
            list = [data.Url || data.url];
          }

          if (list.length > 0) return list;
        }

        const msg = (res && (res.Message || res.message)) || `HTTP ${response.status}`;
        lastError = new Error(msg);
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError || new Error('Không thể kết nối đến máy chủ upload ảnh');
  },

  uploadImage: async (file) => {
    const urls = await sellerApi.uploadImages([file]);
    return urls[0] || '';
  },
};

export default sellerApi;
