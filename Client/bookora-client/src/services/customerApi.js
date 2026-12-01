import api from './api.js';

export const customerApi = {
  getBanners: () => api.get('/banners'),
  getCategories: () => api.get('/categories'),
  getProducts: (params) => api.get('/products', params),
  getProductDetail: (idOrSlug) => {
    if (typeof idOrSlug === 'number' || /^\d+$/.test(String(idOrSlug).trim())) {
      return api.get(`/products/${idOrSlug}`);
    }
    return api.get(`/products/by-slug/${encodeURIComponent(idOrSlug)}`);
  },
  getRelatedShops: (keyword) => api.get('/products/related-shops', { keyword }),
  searchSuggest: (keyword, shopId) => api.get('/products/search-suggest', { keyword, shopId }),
  getSeriesVolumes: (id) => api.get(`/series/${id}/volumes`),
  getSeriesDetail: (id) => api.get(`/series/${id}`),
  getSeriesByName: (name) => api.get('/series/by-name', { name }),
  toggleFollowSeries: (seriesId, userId) => api.post(`/series/${seriesId}/follow`, { userId }),
  checkSeriesFollow: (seriesId, userId) => api.get(`/series/${seriesId}/is-following`, { userId }),

  // Cart
  getCart: (userId) => api.get('/cart', { userId }),
  addToCart: (data) => api.post('/cart', data),
  updateCartItem: (id, soLuong) => api.put(`/cart/${id}`, { soLuong }),
  removeCartItem: (id) => api.delete(`/cart/${id}`),

  // Wishlist
  getWishlist: (userId) => api.get('/wishlist', { userId }),
  toggleWishlist: (data) => api.post('/wishlist', data),

  // Addresses
  getAddresses: (userId) => api.get('/addresses', { userId }),
  addAddress: (data) => api.post('/addresses', data),
  updateAddress: (id, data) => api.put(`/addresses/${id}`, data),
  deleteAddress: (id) => api.delete(`/addresses/${id}`),
  setDefaultAddress: (id, userId) => api.put(`/addresses/${id}`, { userId, laMacDinh: 1 }),

  // Vouchers
  getVouchers: (userId) => api.get('/vouchers', userId ? { userId } : {}),
  applyVoucher: (data) => api.post('/vouchers/apply', data),

  // Orders
  createOrder: (data) => api.post('/orders', data),
  getOrders: (params) => api.get('/orders', params),
  getOrderDetail: (id) => api.get(`/orders/${id}`),
  cancelOrder: (id, data) => api.post(`/orders/${id}/cancel`, data),
  confirmReceived: (id) => api.post(`/orders/${id}/confirm-received`),
  notifyTransfer: (id) => api.put(`/orders/${id}/notify-transfer`),
  confirmPayment: (id) => api.post(`/orders/${id}/confirm-payment`),
  confirmPaymentBulk: (orderIds) => api.post('/orders/confirm-payment-bulk', { orderIds }),
  checkCodEligibility: (shopIds) => api.post('/orders/check-cod-eligibility', { shopIds }),

  // Payment Configs (Public active configs for Checkout)
  getActivePaymentConfigs: () => api.get('/admin/payment-configs/active'),

  // Reviews, Complaints, Returns, Report Product
  submitReview: (data) => api.post('/reviews', data),
  reportProduct: (id, data) => api.post(`/products/${id}/report`, data),
  submitComplaint: (data) => api.post('/complaints', data),
  getMyComplaints: (userId) => api.get('/complaints/my', { userId }),
  submitReturn: (data) => api.post('/returns', data),
  updateReturnBankInfo: (id, data) => api.put(`/returns/${id}/bank-info`, data),

  // Notifications
  getNotifications: (userId) => api.get('/notifications', { userId }),
  markNotificationRead: (id) => api.put(`/notifications/${id}/read`, {}),

  // AI Assistant
  askAiAssistant: (data) => api.post('/ai/chat', data),

  // Hộp thư Liên Hệ & CSKH
  submitContact: (data) => api.post('/contact', data),
};
