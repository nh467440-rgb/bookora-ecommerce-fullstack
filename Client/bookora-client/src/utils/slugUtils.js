/**
 * Tiện ích xử lý URL Slug chuẩn SEO cho Bookora
 */

/**
 * Chuyển đổi chuỗi tiếng Việt thành slug thân thiện với URL (không dấu, cách nhau bởi dấu gạch ngang)
 * Ví dụ: "Thám Tử Lừng Danh Conan - Tập 100" -> "tham-tu-lung-danh-conan-tap-100"
 */
export function toSlug(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD') // Tách tổ hợp ký tự có dấu
    .replace(/[\u0300-\u036f]/g, '') // Loại bỏ dấu thanh
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '') // Bỏ ký tự đặc biệt
    .replace(/[\s_]+/g, '-') // Thay khoảng trắng và gạch dưới thành dấu gạch nối
    .replace(/-+/g, '-') // Gộp nhiều dấu gạch nối liên tiếp
    .replace(/^-+|-+$/g, ''); // Bỏ gạch nối ở đầu và cuối
}

/**
 * Tạo đường dẫn URL chi tiết sản phẩm theo tên (slug)
 * @param {Object|string|number} product Đối tượng sản phẩm hoặc tên sản phẩm
 * @param {string} [fallbackName] Tên sản phẩm dự phòng
 * @returns {string} Đường dẫn dạng `/product/ten-san-pham`
 */
export function getProductPath(product, fallbackName) {
  if (!product) return '/products';

  if (typeof product === 'object') {
    const name = product.TenSanPham || product.tenSanPham || product.title || product.Name || fallbackName;
    if (name) {
      const slug = toSlug(name);
      if (slug) return `/product/${slug}`;
    }
    const id = product.SanPhamId || product.sanPhamId || product.id;
    return id ? `/product/${id}` : '/products';
  }

  if (typeof product === 'string') {
    // Nếu là chuỗi số thì trả về /product/id, nếu là tên thì tạo slug
    if (/^\d+$/.test(product.trim())) {
      return `/product/${product.trim()}`;
    }
    const slug = toSlug(product);
    return slug ? `/product/${slug}` : '/products';
  }

  if (fallbackName) {
    const slug = toSlug(fallbackName);
    if (slug) return `/product/${slug}`;
  }

  return `/product/${product}`;
}
