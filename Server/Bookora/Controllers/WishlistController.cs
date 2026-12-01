using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/wishlist")]
    [Route("api/yeuthich")]
    public class WishlistController : ControllerBase
    {
        private readonly AppDbContext _context;

        public WishlistController(AppDbContext context)
        {
            _context = context;
        }

        // ==============================================================
        // 1. GET: api/wishlist?userId={userId} (U029: Xem danh sách yêu thích)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetWishlist([FromQuery] int userId = 1)
        {
            try
            {
                var list = await _context.YeuThichs
                    .Where(y => y.NguoiDungId == userId)
                    .OrderByDescending(y => y.NgayThem)
                    .ToListAsync();

                var spIds = list.Select(y => y.SanPhamId).ToList();

                var sanPhams = await _context.SanPhams
                    .Include(s => s.CuaHang)
                    .Where(s => spIds.Contains(s.SanPhamId))
                    .ToListAsync();

                var rawImages = await _context.HinhAnhSanPhams
                    .Where(h => spIds.Contains(h.SanPhamId))
                    .ToListAsync();

                var mainImages = rawImages
                    .OrderBy(h => h.LaAnhChinh ? 0 : 1)
                    .GroupBy(h => h.SanPhamId)
                    .ToDictionary(g => g.Key, g => g.First().DuongDanAnh);

                var result = list.Select(y =>
                {
                    var sp = sanPhams.FirstOrDefault(s => s.SanPhamId == y.SanPhamId);
                    return new
                    {
                        y.YeuThichId,
                        y.NguoiDungId,
                        y.SanPhamId,
                        y.NgayThem,
                        SanPham = sp != null ? new
                        {
                            sp.SanPhamId,
                            sp.TenSanPham,
                            sp.Gia,
                            sp.GiaKhuyenMai,
                            sp.SoLuongTon,
                            sp.SoLuongDaBan,
                            TenCuaHang = sp.CuaHang?.TenCuaHang ?? "Bookora Mall",
                            HinhAnhChinh = mainImages.ContainsKey(sp.SanPhamId)
                                ? mainImages[sp.SanPhamId]
                                : "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=80"
                        } : null
                    };
                }).Where(y => y.SanPham != null).ToList();

                return Ok(ApiResponse<object>.Ok(result, "Lấy danh sách yêu thích thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. POST: api/wishlist (U028, U030: Toggle thêm/xóa yêu thích)
        // ==============================================================
        [HttpPost]
        public async Task<IActionResult> ToggleWishlist([FromBody] ToggleWishlistDto model)
        {
            try
            {
                var existing = await _context.YeuThichs
                    .FirstOrDefaultAsync(y => y.NguoiDungId == model.UserId && y.SanPhamId == model.SanPhamId);

                if (existing != null)
                {
                    _context.YeuThichs.Remove(existing);
                    await _context.SaveChangesAsync();
                    return Ok(ApiResponse<object>.Ok(new { isFavorite = false }, "Đã xóa khỏi danh sách yêu thích"));
                }
                else
                {
                    var newItem = new YeuThich
                    {
                        NguoiDungId = model.UserId,
                        SanPhamId = model.SanPhamId,
                        NgayThem = DateTime.Now
                    };
                    _context.YeuThichs.Add(newItem);
                    await _context.SaveChangesAsync();
                    return Ok(ApiResponse<object>.Ok(new { isFavorite = true }, "Đã thêm vào danh sách yêu thích"));
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 3. DELETE: api/wishlist/{sanPhamId}?userId={userId} (U030: Xóa)
        // ==============================================================
        [HttpDelete("{sanPhamId}")]
        public async Task<IActionResult> RemoveWishlist(int sanPhamId, [FromQuery] int userId = 1)
        {
            try
            {
                var item = await _context.YeuThichs
                    .FirstOrDefaultAsync(y => y.NguoiDungId == userId && y.SanPhamId == sanPhamId);

                if (item != null)
                {
                    _context.YeuThichs.Remove(item);
                    await _context.SaveChangesAsync();
                }

                return Ok(ApiResponse<object>.Ok(null, "Đã xóa khỏi danh sách yêu thích"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class ToggleWishlistDto
    {
        public int UserId { get; set; } = 1;
        public int SanPhamId { get; set; }
    }
}
