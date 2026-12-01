import api from './api.js';

// Helper chuẩn hóa response luôn có { success: true, data: ... } cho các trang Admin
const wrap = async (promise) => {
  try {
    const res = await promise;
    if (res && typeof res === 'object' && (res.success !== undefined || res.Success !== undefined)) {
      const isSuccess = res.success !== undefined ? res.success : res.Success;
      const data = res.data !== undefined ? res.data : (res.Data !== undefined ? res.Data : res);
      return { success: isSuccess, data, message: res.message || res.Message || '' };
    }
    return { success: true, data: res, message: '' };
  } catch (err) {
    return { success: false, data: null, message: err.message || 'Lỗi kết nối' };
  }
};

export const adminApi = {
  // 1. Dashboard & Thống kê toàn sàn
  getDashboard: () => wrap(api.get('/admin/dashboard')),
  getDashboardStats: () => wrap(api.get('/admin/dashboard/stats')),
  getDashboardReport: (params) => wrap(api.get('/admin/dashboard/export-report', params)),

  // 2. Quản lý người dùng
  getUsers: (params) => wrap(api.get('/admin/users', params)),
  createUser: (data) => wrap(api.post('/admin/users', data)),
  updateUser: (id, data) => wrap(api.put(`/admin/users/${id}`, data)),
  resetUserPassword: (id, newPassword) => wrap(api.put(`/admin/users/${id}/reset-password`, { newPassword })),
  toggleUserStatus: (id) => wrap(api.put(`/admin/users/${id}/toggle-lock`, {})),
  updateUserRole: (id, role) => wrap(api.put(`/admin/users/${id}/role`, { role })),

  // 3. Quản lý cửa hàng (Shops)
  getShops: (params) => wrap(api.get('/admin/shops', params)),
  approveShop: (id) => wrap(api.put(`/admin/shops/${id}/approve`, {})),
  rejectShop: (id, reason = '') => wrap(api.put(`/admin/shops/${id}/reject`, { reason })),
  toggleShopLock: (id) => wrap(api.put(`/admin/shops/${id}/toggle-lock`, {})),
  updateShop: (id, data) => wrap(api.put(`/admin/shops/${id}/update`, data)),

  // 4. Quản lý & Hậu kiểm sản phẩm / Truyện tranh
  getProducts: (params) => wrap(api.get('/admin/products', params)),
  getPendingProducts: () => wrap(api.get('/admin/products/pending')),
  approveProduct: (id) => wrap(api.put(`/admin/products/${id}/approve`, {})),
  rejectProduct: (id, reason = '') => wrap(api.put(`/admin/products/${id}/reject`, { reason, lyDoTuChoi: reason, lyDoViPham: reason })),
  lockProduct: (id, reason = '') => wrap(api.put(`/admin/products/${id}/lock`, { reason, lyDoTuChoi: reason, lyDoViPham: reason })),
  unlockProduct: (id) => wrap(api.put(`/admin/products/${id}/unlock`, {})),
  toggleProductVisibility: (id) => wrap(api.put(`/admin/products/${id}/toggle-visibility`, {})),
  dismissProductReport: (id) => wrap(api.put(`/admin/products/${id}/dismiss-report`, {})),
  updateProductStock: (id, data) => wrap(api.put(`/admin/products/${id}/update`, data)),

  // 5. Quản lý đơn hàng & Trả hàng toàn sàn
  getOrders: (params) => wrap(api.get('/admin/orders', params)),
  getOrderById: (id) => wrap(api.get(`/admin/orders/${id}`)),
  updateOrderStatus: (id, status) => wrap(api.put(`/admin/orders/${id}/status`, { status, newStatus: status })),
  confirmPayment: (id) => wrap(api.put(`/admin/orders/${id}/confirm-payment`)),
  confirmPayout: (id) => wrap(api.put(`/admin/orders/${id}/confirm-payout`)),
  getReturns: (params) => wrap(api.get('/admin/returns', params)),
  decideReturn: (id, decision, adminComment) => wrap(api.put(`/admin/returns/${id}/decision`, typeof decision === 'object' ? decision : { decision, adminComment })),
  confirmReturnReceived: (id, note) => wrap(api.put(`/admin/returns/${id}/confirm-received`, typeof note === 'object' ? note : { note })),

  // 6. Quản lý khiếu nại
  getComplaints: (params) => wrap(api.get('/admin/complaints', params)),
  replyComplaint: (id, data, status = 'DaXuLy') => wrap(api.put(`/admin/complaints/${id}/reply`, typeof data === 'string' ? { phanHoi: data, trangThai: status } : data)),

  // 7. Kiểm duyệt đánh giá (Reviews)
  getReviews: (params) => wrap(api.get('/admin/reviews', params)),
  getReportedReviews: (params) => wrap(api.get('/admin/reviews/reported', params)),
  updateReviewStatus: (id, status) => wrap(api.put(`/admin/reviews/${id}/status`, { status })),
  approveReview: (id) => wrap(api.put(`/admin/reviews/${id}/approve`, {})),
  hideReview: (id) => wrap(api.put(`/admin/reviews/${id}/hide`, {})),
  deleteReview: (id) => wrap(api.delete(`/admin/reviews/${id}`)),
  dismissReviewReport: (id) => wrap(api.put(`/admin/reviews/${id}/dismiss`, {})),

  // 7b. Kiểm duyệt bình luận (Comments)
  getComments: (params) => wrap(api.get('/admin/comments', params)),
  updateCommentStatus: (id, status) => wrap(api.put(`/admin/comments/${id}/status`, { status })),
  approveComment: (id) => wrap(api.put(`/admin/comments/${id}/approve`, {})),
  hideComment: (id) => wrap(api.put(`/admin/comments/${id}/hide`, {})),
  deleteComment: (id) => wrap(api.delete(`/admin/comments/${id}`)),
  dismissCommentReport: (id) => wrap(api.put(`/admin/comments/${id}/dismiss`, {})),

  // 8. Quản lý danh mục (Categories)
  getCategories: () => wrap(api.get('/admin/categories')),
  createCategory: (data) => wrap(api.post('/admin/categories', data)),
  addCategory: (data) => wrap(api.post('/admin/categories', data)),
  updateCategory: (id, data) => wrap(api.put(`/admin/categories/${id}`, data)),
  toggleCategoryVisibility: (id) => wrap(api.put(`/admin/categories/${id}/toggle-visibility`, {})),
  deleteCategory: (id) => wrap(api.delete(`/admin/categories/${id}`)),

  // 9. Quản lý Banners
  getBanners: () => wrap(api.get('/admin/banners')),
  addBanner: (data) => wrap(api.post('/admin/banners', data)),
  saveBanner: (data) => wrap(api.post('/admin/banners', data)),
  updateBanner: (id, data) => wrap(api.put(`/admin/banners/${id}`, data)),
  deleteBanner: (id) => wrap(api.delete(`/admin/banners/${id}`)),

  // 10. Quản lý Phí vận chuyển
  getShippingFees: () => wrap(api.get('/admin/shipping-fees')),
  saveShippingFee: (data) => wrap(api.post('/admin/shipping-fees', data)),
  deleteShippingFee: (id) => wrap(api.delete(`/admin/shipping-fees/${id}`)),

  // 11. Quản lý Voucher sàn & Duyệt voucher Shop
  getVouchers: () => wrap(api.get('/admin/vouchers')),
  createVoucher: (data) => wrap(api.post('/admin/vouchers', data)),
  saveVoucher: (data) => wrap(api.post('/admin/vouchers', data)),
  deleteVoucher: (id) => wrap(api.delete(`/admin/vouchers/${id}`)),
  approveVoucher: (id) => wrap(api.put(`/admin/vouchers/${id}/approve`)),
  toggleVoucher: (id) => wrap(api.put(`/admin/vouchers/${id}/toggle`)),

  // 12. Cấu hình hệ thống & Cổng thanh toán
  getConfig: () => wrap(api.get('/admin/config')),
  getSystemConfigs: () => wrap(api.get('/admin/config')),
  saveSystemConfig: (data) => wrap(api.post('/admin/config', data)),
  getPaymentConfigs: () => wrap(api.get('/admin/payment-configs')),
  savePaymentConfig: (data) => wrap(api.post('/admin/payment-configs', data)),
  deletePaymentConfig: (id) => wrap(api.delete(`/admin/payment-configs/${id}`)),
  runSqlQuery: (query) => wrap(api.post('/admin/sql-console', { query })),

  // 12b. Cấu hình phí hoa hồng sàn (Commission Rate) & Thống kê doanh thu
  getCommissionStats: () => wrap(api.get('/admin/commission/stats')),
  updateCommissionRate: (rate) =>
    wrap(api.post('/admin/commission/rate', typeof rate === 'object' ? rate : { rate })),

  // 12c. Nhật ký hoạt động hệ thống (System Audit Logs)
  getAuditLogs: (params) => wrap(api.get('/admin/audit-logs', params)),
  getAuditActions: () => wrap(api.get('/admin/audit-logs/actions')),

  // 12d. Quản lý duyệt rút tiền Seller (Seller Payout Approval)
  getPayouts: (params) => wrap(api.get('/admin/payouts', params)),
  approvePayout: (id, note) => wrap(api.put(`/admin/payouts/${id}/approve`, typeof note === 'object' ? note : { note })),
  rejectPayout: (id, reason) => wrap(api.put(`/admin/payouts/${id}/reject`, typeof reason === 'object' ? reason : { reason })),
  bulkApprovePayouts: (data) => wrap(api.post('/admin/payouts/bulk-approve', data)),
  approveDeposit: (id, note) => wrap(api.put(`/admin/payouts/${id}/approve-deposit`, typeof note === 'object' ? note : { note })),
  rejectDeposit: (id, reason) => wrap(api.put(`/admin/payouts/${id}/reject-deposit`, typeof reason === 'object' ? reason : { reason })),
  getShopsBalance: (params) => wrap(api.get('/admin/payouts/shops-balance', params)),

  // 13. Thông báo quản trị & Broadcast
  getAdminNotifications: (params) => wrap(api.get('/admin/notifications', params)),
  deleteAdminNotification: (id) => wrap(api.delete(`/admin/notifications/${id}`)),
  broadcastNotification: (data) => wrap(api.post('/admin/notifications/broadcast', data)),
  sendBroadcastNotification: (data) => wrap(api.post('/admin/notifications/broadcast', data)),

  // 14. Chatbot AI Quản trị (Cloudflare Workers AI LLaMA 3.1)
  sendChatMessage: (message, history = [], focusMode = 'all') =>
    wrap(api.post('/chatbot/message', { message, history, focusMode })),

  // 15. Quên mật khẩu / Xác thực mã PIN
  forgotPassword: (data) => {
    let payload = {};
    if (typeof data === 'string') {
      payload = { Email: data, email: data, step: 'send_pin' };
    } else if (data && typeof data === 'object') {
      const email = (data.Email || data.email || '').trim();
      const pinCode = (data.pinCode || data.PinCode || data.pin || '').trim();
      const newPassword = data.newPassword || data.MatKhauMoi;
      const step = data.step || (newPassword ? 'reset_password' : (pinCode ? 'verify_pin' : 'send_pin'));
      payload = {
        ...data,
        Email: email,
        email: email,
        step,
        pinCode,
        newPassword,
      };
    }
    return wrap(api.post('/auth/forgot-password', payload));
  },

  // 16. Đặt lại mật khẩu qua xác minh Google
  googleResetPassword: (data) => wrap(api.post('/auth/google-reset-password', data)),

  // 17. Quản lý Hộp Thư Liên Hệ & CSKH
  getAdminContacts: (params) => wrap(api.get('/admin/contacts', params)),
  replyContact: (id, data) => wrap(api.put(`/admin/contacts/${id}/reply`, data)),
  deleteContact: (id) => wrap(api.delete(`/admin/contacts/${id}`)),
};

export default adminApi;
