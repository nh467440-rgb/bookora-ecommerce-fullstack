using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/contact")]
    [Route("api/lienhe")]
    public class ContactController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly Bookora.Api.Services.EmailService _emailService;
        private readonly IConfiguration _configuration;
        private readonly IServiceScopeFactory _scopeFactory;

        public ContactController(
            AppDbContext context, 
            Bookora.Api.Services.EmailService emailService, 
            IConfiguration configuration,
            IServiceScopeFactory scopeFactory)
        {
            _context = context;
            _emailService = emailService;
            _configuration = configuration;
            _scopeFactory = scopeFactory;
        }

        // ==============================================================
        // POST: api/contact (Gửi phiếu yêu cầu liên hệ / hỗ trợ CSKH)
        // ==============================================================
        [HttpPost]
        public async Task<IActionResult> SubmitContact([FromBody] SubmitContactDto model)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(model.HoTen) || string.IsNullOrWhiteSpace(model.Email) || string.IsNullOrWhiteSpace(model.NoiDung))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng điền đầy đủ Họ tên, Email và Nội dung chi tiết"));
                }

                var fullContent = !string.IsNullOrWhiteSpace(model.TieuDe)
                    ? $"[{model.TieuDe.Trim()}] {model.NoiDung.Trim()}"
                    : model.NoiDung.Trim();

                var contact = new LienHe
                {
                    NguoiDungId = model.NguoiDungId,
                    DonHangId = model.DonHangId,
                    HoTen = model.HoTen.Trim(),
                    Email = model.Email.Trim().ToLower(),
                    SoDienThoai = model.SoDienThoai?.Trim(),
                    ChuDe = !string.IsNullOrWhiteSpace(model.ChuDe) ? model.ChuDe.Trim() : "don-hang",
                    MaDonHang = model.MaDonHang?.Trim(),
                    NoiDung = fullContent,
                    TrangThai = 0, // 0: Chờ xử lý
                    NgayTao = DateTime.Now
                };

                _context.LienHes.Add(contact);
                await _context.SaveChangesAsync();

                var ticketNumber = $"LH{contact.LienHeId:D6}";

                // Lấy thông tin tài khoản Admin duy nhất trong hệ thống
                var adminUser = await _context.NguoiDungs
                    .AsNoTracking()
                    .Where(u => (u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien") && !string.IsNullOrEmpty(u.Email))
                    .OrderBy(u => u.NguoiDungId)
                    .FirstOrDefaultAsync();

                var targetAdminEmail = adminUser?.Email 
                    ?? _configuration["Smtp:From"] 
                    ?? _configuration["Smtp:Username"] 
                    ?? "ngh467440@gmail.com";

                // Gửi email thông báo tự động cho Quản Trị Viên (Admin) trong background scope
                _ = Task.Run(async () =>
                {
                    try
                    {
                        using var scope = _scopeFactory.CreateScope();
                        var emailSvc = scope.ServiceProvider.GetRequiredService<Bookora.Api.Services.EmailService>();

                        await emailSvc.SendContactNotificationToAdminAsync(
                            targetAdminEmail,
                            contact.LienHeId,
                            contact.HoTen,
                            contact.Email,
                            contact.SoDienThoai,
                            contact.ChuDe ?? "Hỗ trợ khách hàng",
                            contact.MaDonHang,
                            contact.NoiDung,
                            CancellationToken.None);
                    }
                    catch (Exception exEmail)
                    {
                        Console.WriteLine($"[Contact Email Error] Gửi thông báo liên hệ tới Admin ({targetAdminEmail}) thất bại: {exEmail.Message}");
                    }
                });

                return Ok(ApiResponse<object>.Ok(new
                {
                    contact.LienHeId,
                    MaPhieu = ticketNumber,
                    contact.HoTen,
                    contact.Email,
                    contact.ChuDe,
                    contact.MaDonHang,
                    contact.NgayTao,
                    AdminEmail = targetAdminEmail,
                    AdminName = adminUser?.HoTen ?? "Ban Quản Trị Bookora"
                }, $"Gửi phiếu hỗ trợ thành công! Mã phiếu của bạn là #{ticketNumber}"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // GET: api/contact/my (Lịch sử phiếu hỗ trợ của tài khoản)
        // ==============================================================
        [HttpGet("my")]
        public async Task<IActionResult> GetMyContacts([FromQuery] int? userId, [FromQuery] string? email)
        {
            try
            {
                var query = _context.LienHes.AsQueryable();

                if (userId.HasValue && userId.Value > 0)
                {
                    query = query.Where(c => c.NguoiDungId == userId.Value || (!string.IsNullOrEmpty(email) && c.Email == email));
                }
                else if (!string.IsNullOrEmpty(email))
                {
                    query = query.Where(c => c.Email == email);
                }

                var list = await query
                    .OrderByDescending(c => c.NgayTao)
                    .Select(c => new
                    {
                        c.LienHeId,
                        MaPhieu = $"LH{c.LienHeId:D6}",
                        c.NguoiDungId,
                        c.DonHangId,
                        c.HoTen,
                        c.Email,
                        c.SoDienThoai,
                        c.ChuDe,
                        c.MaDonHang,
                        c.NoiDung,
                        TrangThai = c.TrangThai == 1 ? "DaXuLy" : "ChoXuLy",
                        TrangThaiCode = c.TrangThai,
                        c.PhanHoiAdmin,
                        c.NgayTao,
                        c.NgayPhanHoi
                    })
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(list, "Lấy lịch sử hỗ trợ thành công"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class SubmitContactDto
    {
        public int? NguoiDungId { get; set; }
        public int? DonHangId { get; set; }
        public string HoTen { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string? SoDienThoai { get; set; }
        public string? ChuDe { get; set; }
        public string? MaDonHang { get; set; }
        public string? TieuDe { get; set; }
        public string NoiDung { get; set; } = string.Empty;
    }
}
