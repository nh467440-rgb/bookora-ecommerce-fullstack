using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/categories")]
    [Route("api/danhmuc")]
    public class DanhMucController : ControllerBase
    {
        private readonly AppDbContext _context;

        public DanhMucController(AppDbContext context)
        {
            _context = context;
        }

        // ==============================================================
        // GET: api/categories (U011: Xem danh mục truyện)
        // ==============================================================
        [HttpGet]
        public async Task<IActionResult> GetCategories()
        {
            try
            {
                var categories = await _context.DanhMucs
                    .Where(d => d.TrangThai)
                    .OrderBy(d => d.DanhMucId)
                    .Select(d => new
                    {
                        d.DanhMucId,
                        d.TenDanhMuc,
                        d.MoTa,
                        d.AnhDanhMuc,
                        d.TrangThai,
                        d.NgayTao
                    })
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(categories, "Lấy danh sách danh mục thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // GET: api/categories/{id}
        // ==============================================================
        [HttpGet("{id}")]
        public async Task<IActionResult> GetCategoryById(int id)
        {
            try
            {
                var category = await _context.DanhMucs.FindAsync(id);
                if (category == null)
                {
                    return NotFound(ApiResponse<object>.Fail("Không tìm thấy danh mục này"));
                }

                return Ok(ApiResponse<object>.Ok(category, "Lấy thông tin danh mục thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }
}
