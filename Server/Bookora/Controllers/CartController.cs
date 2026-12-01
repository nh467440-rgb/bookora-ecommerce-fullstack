using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/cart")]
    [Route("api/giohang")]
    public class CartController : ControllerBase
    {
        private readonly AppDbContext _context;

        public CartController(AppDbContext context)
        {
            _context = context;
        }

        // ==============================================================
        // 1. GET: api/cart?userId={userId} (U024: Xem giỏ hàng)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetCart([FromQuery] int userId = 1)
        {
            try
            {
                var userExists = await _context.NguoiDungs.AnyAsync(u => u.NguoiDungId == userId);
                if (!userExists)
                {
                    return Ok(ApiResponse<object>.Ok(new { GioHangId = 0, NguoiDungId = userId, Items = new List<object>() }, "Giỏ hàng trống"));
                }

                // Tìm hoặc tạo giỏ hàng cho user
                var cart = await _context.GioHangs.FirstOrDefaultAsync(g => g.NguoiDungId == userId);
                if (cart == null)
                {
                    cart = new GioHang
                    {
                        NguoiDungId = userId,
                        NgayTao = DateTime.Now
                    };
                    _context.GioHangs.Add(cart);
                    await _context.SaveChangesAsync();
                }

                // Lấy các chi tiết giỏ hàng
                var rawItems = await _context.ChiTietGioHangs
                    .Where(c => c.GioHangId == cart.GioHangId)
                    .OrderByDescending(c => c.NgayThem)
                    .ToListAsync();

                var sanPhamIds = rawItems.Select(i => i.SanPhamId).Distinct().ToList();
                var bienTheIds = rawItems.Where(i => i.BienTheId.HasValue).Select(i => i.BienTheId!.Value).Distinct().ToList();

                var sanPhams = await _context.SanPhams
                    .Include(s => s.CuaHang)
                    .Where(s => sanPhamIds.Contains(s.SanPhamId))
                    .ToListAsync();

                var variants = bienTheIds.Count > 0
                    ? await _context.BienTheSanPhams.Where(b => bienTheIds.Contains(b.BienTheId)).ToListAsync()
                    : new List<BienTheSanPham>();

                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => sanPhamIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .ThenBy(h => h.ThuTuHienThi)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                var items = rawItems.Select(item =>
                {
                    var sp = sanPhams.FirstOrDefault(s => s.SanPhamId == item.SanPhamId);
                    var bt = item.BienTheId.HasValue ? variants.FirstOrDefault(b => b.BienTheId == item.BienTheId.Value) : null;

                    var displayPrice = bt != null ? bt.Gia : (sp?.Gia ?? 0);
                    var displayDiscountPrice = bt != null ? bt.GiaKhuyenMai : sp?.GiaKhuyenMai;
                    var displayStock = bt != null ? bt.SoLuongTon : (sp?.SoLuongTon ?? 0);
                    var defaultImg = mainImages.ContainsKey(item.SanPhamId)
                        ? mainImages[item.SanPhamId]
                        : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80";
                    var displayImg = bt != null && !string.IsNullOrWhiteSpace(bt.HinhAnh) ? bt.HinhAnh : defaultImg;

                    return new
                    {
                        item.ChiTietGioHangId,
                        item.GioHangId,
                        item.SanPhamId,
                        item.BienTheId,
                        item.SoLuong,
                        item.NgayThem,
                        BienThe = bt != null ? new
                        {
                            bt.BienTheId,
                            bt.TenNhom1,
                            bt.GiaTri1,
                            bt.TenNhom2,
                            bt.GiaTri2,
                            bt.Gia,
                            bt.GiaKhuyenMai,
                            bt.SoLuongTon,
                            bt.HinhAnh,
                            TenBienThe = (string.IsNullOrWhiteSpace(bt.TenNhom1) ? "Phân loại" : bt.TenNhom1) + ": " + bt.GiaTri1 + (!string.IsNullOrWhiteSpace(bt.GiaTri2) ? $" - {bt.GiaTri2}" : "")
                        } : null,
                        SanPham = sp != null ? new
                        {
                            sp.SanPhamId,
                            sp.TenSanPham,
                            Gia = displayPrice,
                            GiaKhuyenMai = displayDiscountPrice,
                            SoLuongTon = displayStock,
                            sp.TrangThaiHoatDong,
                            sp.TrangThai,
                            sp.PhienBan,
                            sp.TinhTrang,
                            sp.SoTap,
                            sp.CuaHangId,
                            TenCuaHang = sp.CuaHang?.TenCuaHang ?? (sp.CuaHangId > 0 ? $"Gian Hàng #{sp.CuaHangId}" : "Gian Hàng Đối Tác"),
                            TinhThanh = sp.CuaHang?.TinhThanh,
                            QuanHuyen = sp.CuaHang?.QuanHuyen,
                            DiaChiCuaHang = sp.CuaHang?.DiaChi,
                            CuaHang = sp.CuaHang != null ? new
                            {
                                sp.CuaHang.CuaHangId,
                                sp.CuaHang.TenCuaHang,
                                sp.CuaHang.TinhThanh,
                                sp.CuaHang.QuanHuyen,
                                sp.CuaHang.PhuongXa,
                                sp.CuaHang.DiaChi
                            } : null,
                            HinhAnhChinh = displayImg
                        } : null
                    };
                }).Where(i => i.SanPham != null).ToList();

                var cartResponse = new
                {
                    cart.GioHangId,
                    cart.NguoiDungId,
                    Items = items
                };

                return Ok(ApiResponse<object>.Ok(cartResponse, "Lấy thông tin giỏ hàng thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. POST: api/cart (U023: Thêm truyện vào giỏ hàng)
        // ==============================================================
        [HttpPost]
        public async Task<IActionResult> AddToCart([FromBody] AddToCartDto model)
        {
            try
            {
                if (model.SoLuong <= 0) model.SoLuong = 1;

                var product = await _context.SanPhams
                    .Include(p => p.CuaHang)
                    .FirstOrDefaultAsync(p => p.SanPhamId == model.SanPhamId);

                if (product == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy truyện cần thêm vào giỏ"));
                }

                bool isProductActive = product.TrangThaiHoatDong && (product.TrangThai == "Approved" || product.TrangThai == "DaDuyet" || product.TrangThai == "DangBan");
                bool isShopActive = product.CuaHang != null && product.CuaHang.TrangThai;

                if (!isProductActive || !isShopActive)
                {
                    return BadRequest(ApiResponse<object>.Fail("Tác phẩm này hiện đang tạm ngừng kinh doanh hoặc gian hàng đang tạm ngưng hoạt động."));
                }

                BienTheSanPham? variant = null;
                int availableStock = product.SoLuongTon;

                if (model.BienTheId.HasValue && model.BienTheId.Value > 0)
                {
                    variant = await _context.BienTheSanPhams
                        .FirstOrDefaultAsync(b => b.BienTheId == model.BienTheId.Value && b.SanPhamId == model.SanPhamId);
                    if (variant == null || !variant.TrangThai)
                    {
                        return BadRequest(ApiResponse<object>.Fail("Phân loại truyện đã chọn không còn khả dụng"));
                    }
                    availableStock = variant.SoLuongTon;
                }

                if (availableStock <= 0)
                {
                    return BadRequest(ApiResponse<object>.Fail("Phân loại truyện này hiện đã tạm hết hàng"));
                }

                // Tìm hoặc tạo giỏ hàng
                var cart = await _context.GioHangs.FirstOrDefaultAsync(g => g.NguoiDungId == model.UserId);
                if (cart == null)
                {
                    cart = new GioHang
                    {
                        NguoiDungId = model.UserId,
                        NgayTao = DateTime.Now
                    };
                    _context.GioHangs.Add(cart);
                    await _context.SaveChangesAsync();
                }

                // Kiểm tra xem sản phẩm / biến thể đã có trong giỏ chưa
                var cartItem = await _context.ChiTietGioHangs
                    .FirstOrDefaultAsync(c => c.GioHangId == cart.GioHangId 
                                           && c.SanPhamId == model.SanPhamId 
                                           && c.BienTheId == model.BienTheId);

                if (cartItem != null)
                {
                    cartItem.SoLuong += model.SoLuong;
                    if (cartItem.SoLuong > availableStock)
                    {
                        cartItem.SoLuong = availableStock;
                    }
                    cartItem.NgayCapNhat = DateTime.Now;
                }
                else
                {
                    cartItem = new ChiTietGioHang
                    {
                        GioHangId = cart.GioHangId,
                        SanPhamId = model.SanPhamId,
                        BienTheId = model.BienTheId,
                        SoLuong = Math.Min(model.SoLuong, availableStock),
                        NgayThem = DateTime.Now
                    };
                    _context.ChiTietGioHangs.Add(cartItem);
                }

                await _context.SaveChangesAsync();
                return Ok(ApiResponse<object>.Ok(cartItem, "Đã thêm truyện vào giỏ hàng!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. PUT: api/cart/{id} (U025: Cập nhật số lượng giỏ hàng)
        // ==============================================================
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateCartItem(int id, [FromBody] UpdateCartItemDto model)
        {
            try
            {
                var cartItem = await _context.ChiTietGioHangs.FindAsync(id);
                if (cartItem == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy mục giỏ hàng này"));
                }

                if (model.SoLuong <= 0)
                {
                    _context.ChiTietGioHangs.Remove(cartItem);
                    await _context.SaveChangesAsync();
                    return Ok(ApiResponse<object>.Ok(null, "Đã xóa truyện khỏi giỏ"));
                }

                int availableStock = 999;
                if (cartItem.BienTheId.HasValue && cartItem.BienTheId.Value > 0)
                {
                    var variant = await _context.BienTheSanPhams.FindAsync(cartItem.BienTheId.Value);
                    if (variant != null)
                    {
                        availableStock = variant.SoLuongTon;
                    }
                }
                else
                {
                    var product = await _context.SanPhams.FindAsync(cartItem.SanPhamId);
                    if (product != null)
                    {
                        availableStock = product.SoLuongTon;
                    }
                }

                if (model.SoLuong > availableStock)
                {
                    cartItem.SoLuong = availableStock;
                }
                else
                {
                    cartItem.SoLuong = model.SoLuong;
                }

                cartItem.NgayCapNhat = DateTime.Now;
                await _context.SaveChangesAsync();

                return Ok(ApiResponse<object>.Ok(cartItem, "Đã cập nhật số lượng"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 4. DELETE: api/cart/{id} (U026: Xóa truyện khỏi giỏ hàng)
        // ==============================================================
        [HttpDelete("{id}")]
        public async Task<IActionResult> RemoveCartItem(int id)
        {
            try
            {
                var cartItem = await _context.ChiTietGioHangs.FindAsync(id);
                if (cartItem != null)
                {
                    _context.ChiTietGioHangs.Remove(cartItem);
                    await _context.SaveChangesAsync();
                }

                return Ok(ApiResponse<object>.Ok(null, "Đã xóa truyện khỏi giỏ hàng"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class AddToCartDto
    {
        public int UserId { get; set; } = 1;
        public int SanPhamId { get; set; }
        public int? BienTheId { get; set; }
        public int SoLuong { get; set; } = 1;
    }

    public class UpdateCartItemDto
    {
        public int SoLuong { get; set; }
    }
}
