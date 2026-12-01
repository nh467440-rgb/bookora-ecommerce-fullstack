using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/banners")]
    [Route("api/banner")]
    public class BannerController : ControllerBase
    {
        private readonly AppDbContext _context;

        public BannerController(AppDbContext context)
        {
            _context = context;
        }

        // ==============================================================
        // GET: api/banners (U006: Lấy danh sách banner trang chủ)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetBanners()
        {
            try
            {
                var banners = await _context.Banners
                    .Where(b => b.TrangThai)
                    .OrderBy(b => b.ThuTuHienThi)
                    .Select(b => new
                    {
                        b.BannerId,
                        b.TieuDe,
                        b.HinhAnh,
                        b.DuongDanLienKet,
                        b.ThuTuHienThi,
                        b.TrangThai
                    })
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(banners, "Lấy danh sách banner thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }
}
