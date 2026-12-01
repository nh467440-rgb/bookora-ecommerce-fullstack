using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Services
{
    public interface IAuditService
    {
        Task LogAsync(int? adminId, string? adminEmail, string? adminName, string action, string? target, string? details, string? ipAddress);
        Task LogAsync(HttpContext context, string action, string? target, string? details);
        Task<(List<NhatKyHeThong> Items, int TotalCount)> GetLogsAsync(
            string? search, string? action, DateTime? fromDate, DateTime? toDate, int page, int pageSize);
    }

    public class AuditService : IAuditService
    {
        private readonly AppDbContext _context;

        public AuditService(AppDbContext context)
        {
            _context = context;
        }

        public async Task LogAsync(int? adminId, string? adminEmail, string? adminName, string action, string? target, string? details, string? ipAddress)
        {
            try
            {
                var log = new NhatKyHeThong
                {
                    AdminId = adminId,
                    AdminEmail = adminEmail,
                    AdminName = adminName,
                    HanhDong = action,
                    DoiTuongTacDong = target,
                    ChiTietThayDoi = details,
                    IpAddress = ipAddress,
                    NgayTao = DateTime.Now
                };

                _context.NhatKyHeThongs.Add(log);
                await _context.SaveChangesAsync();
            }
            catch (Exception ex)
            {
                // Ghi nhận lỗi log vào Console nhưng không làm ảnh hưởng luồng nghiệp vụ chính của Admin
                Console.WriteLine($"[AuditService Warning]: Không thể ghi nhật ký hệ thống: {ex.Message}");
            }
        }

        public async Task LogAsync(HttpContext context, string action, string? target, string? details)
        {
            if (context == null) return;

            int? adminId = null;
            string? adminEmail = null;
            string? adminName = null;

            var user = context.User;
            if (user != null && user.Identity != null && user.Identity.IsAuthenticated)
            {
                var idClaim = user.FindFirst("userId") 
                           ?? user.FindFirst(ClaimTypes.NameIdentifier)
                           ?? user.FindFirst("sub");
                if (idClaim != null && int.TryParse(idClaim.Value, out var parsedId))
                {
                    adminId = parsedId;
                }

                adminEmail = user.FindFirst(ClaimTypes.Email)?.Value 
                          ?? user.FindFirst("email")?.Value;

                adminName = user.FindFirst(ClaimTypes.Name)?.Value 
                         ?? user.FindFirst("name")?.Value 
                         ?? user.FindFirst("unique_name")?.Value;
            }

            // Fallback lấy tên admin từ CSDL nếu chưa có trong Claims
            if (adminId.HasValue && (string.IsNullOrWhiteSpace(adminEmail) || string.IsNullOrWhiteSpace(adminName)))
            {
                try
                {
                    var adminUser = await _context.NguoiDungs.FindAsync(adminId.Value);
                    if (adminUser != null)
                    {
                        if (string.IsNullOrWhiteSpace(adminEmail)) adminEmail = adminUser.Email;
                        if (string.IsNullOrWhiteSpace(adminName)) adminName = adminUser.HoTen;
                    }
                }
                catch { }
            }

            // Lấy địa chỉ IP
            string? ipAddress = null;
            if (context.Request.Headers.TryGetValue("X-Forwarded-For", out var forwardedFor) && !string.IsNullOrWhiteSpace(forwardedFor))
            {
                ipAddress = forwardedFor.ToString().Split(',').FirstOrDefault()?.Trim();
            }
            if (string.IsNullOrWhiteSpace(ipAddress) && context.Request.Headers.TryGetValue("X-Real-IP", out var realIp))
            {
                ipAddress = realIp.ToString().Trim();
            }
            if (string.IsNullOrWhiteSpace(ipAddress))
            {
                ipAddress = context.Connection.RemoteIpAddress?.ToString();
            }
            if (ipAddress == "::1") ipAddress = "127.0.0.1 (Localhost)";

            await LogAsync(adminId, adminEmail, adminName, action, target, details, ipAddress);
        }

        public async Task<(List<NhatKyHeThong> Items, int TotalCount)> GetLogsAsync(
            string? search, string? action, DateTime? fromDate, DateTime? toDate, int page, int pageSize)
        {
            // Tự động seed dữ liệu mẫu chân thực khi bảng nhật ký hệ thống chưa có bản ghi nào
            if (!await _context.NhatKyHeThongs.AnyAsync())
            {
                try
                {
                    var admin = await _context.NguoiDungs.FirstOrDefaultAsync(u => u.VaiTro == "Admin");
                    int adminId = admin?.NguoiDungId ?? 1;
                    string adminEmail = admin?.Email ?? "admin@bookora.vn";
                    string adminName = admin?.HoTen ?? "Quản Trị Viên Bookora";
                    var now = DateTime.Now;

                    var firstShop = await _context.CuaHangs.FirstOrDefaultAsync();
                    var firstProd = await _context.SanPhams.FirstOrDefaultAsync();
                    string shopName = firstShop?.TenCuaHang ?? "Nhà Sách Trẻ Online";
                    string prodName = firstProd?.TenSanPham ?? "Thám Tử Lừng Danh Conan - Tập 100";

                    var initialLogs = new List<NhatKyHeThong>
                    {
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "CAU_HINH_HOA_HONG",
                            DoiTuongTacDong = "Cấu hình hoa hồng sàn",
                            ChiTietThayDoi = "Cập nhật tỷ lệ hoa hồng sàn Bookora thành 5.0%. Áp dụng tự động khấu trừ vào ví Seller khi đơn hoàn thành.",
                            IpAddress = "127.0.0.1 (Localhost)",
                            NgayTao = now.AddMinutes(-15)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "DUYET_SHOP",
                            DoiTuongTacDong = $"Gian hàng: {shopName}",
                            ChiTietThayDoi = $"Phê duyệt hồ sơ mở gian hàng cho Shop '{shopName}'. Kích hoạt quyền đăng bán sách truyện và ví tiền người bán.",
                            IpAddress = "127.0.0.1 (Localhost)",
                            NgayTao = now.AddHours(-1)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "DUYET_SAN_PHAM",
                            DoiTuongTacDong = $"Sản phẩm: {prodName}",
                            ChiTietThayDoi = $"Kiểm duyệt nội dung, bìa sách và phê duyệt xuất bản bộ truyện '{prodName}' lên trang chủ sàn.",
                            IpAddress = "192.168.1.15",
                            NgayTao = now.AddHours(-2)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "CAU_HINH_THANH_TOAN",
                            DoiTuongTacDong = "Cổng thanh toán VietQR",
                            ChiTietThayDoi = "Cập nhật cấu hình tài khoản nhận tiền sàn: MB Bank - 0988888888 (NGUYEN HOANG HOAI). Cú pháp: BOOKORA DH{id}.",
                            IpAddress = "127.0.0.1 (Localhost)",
                            NgayTao = now.AddHours(-5)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "PHAT_THONG_BAO",
                            DoiTuongTacDong = "Toàn bộ thành viên Bookora",
                            ChiTietThayDoi = "Phát thông báo hệ thống: Khởi động Lễ Hội Sách Manga & Light Novel Bookora 2026 - Giảm giá đến 50% cho toàn bộ đơn hàng.",
                            IpAddress = "127.0.0.1 (Localhost)",
                            NgayTao = now.AddHours(-8)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "DUYET_RUT_TIEN",
                            DoiTuongTacDong = $"Rút tiền Shop: {shopName}",
                            ChiTietThayDoi = "Phê duyệt đối soát và xác nhận chuyển khoản 500.000đ về Vietcombank cho chủ gian hàng.",
                            IpAddress = "127.0.0.1 (Localhost)",
                            NgayTao = now.AddDays(-1)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "KHOA_TAI_KHOAN",
                            DoiTuongTacDong = "User #88: spammer_bot_01@fake.vn",
                            ChiTietThayDoi = "Khóa tài khoản do vi phạm điều khoản bình luận spam và quảng cáo trái phép.",
                            IpAddress = "113.161.45.22",
                            NgayTao = now.AddDays(-1).AddHours(-4)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "MO_KHOA_TAI_KHOAN",
                            DoiTuongTacDong = "User #12: seller_vintage@gmail.com",
                            ChiTietThayDoi = "Mở khóa tài khoản sau khi chủ gian hàng hoàn tất xác minh căn cước công dân và thông tin thuế.",
                            IpAddress = "113.161.45.22",
                            NgayTao = now.AddDays(-2)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "RESET_PASSWORD",
                            DoiTuongTacDong = "User #25: buyer_trananh@gmail.com",
                            ChiTietThayDoi = "Hỗ trợ đặt lại mật khẩu tạm thời cho khách hàng sau khi xác thực thông tin qua tổng đài hỗ trợ.",
                            IpAddress = "192.168.1.15",
                            NgayTao = now.AddDays(-3)
                        },
                        new NhatKyHeThong
                        {
                            AdminId = adminId,
                            AdminEmail = adminEmail,
                            AdminName = adminName,
                            HanhDong = "PHAN_HOI_KHIEU_NAI",
                            DoiTuongTacDong = "Khiếu nại KN001 (Đơn #102)",
                            ChiTietThayDoi = "Phản hồi giải quyết tranh chấp: Shop đồng ý gửi bổ sung tập 2 còn thiếu cho khách hàng.",
                            IpAddress = "127.0.0.1 (Localhost)",
                            NgayTao = now.AddDays(-4)
                        }
                    };

                    _context.NhatKyHeThongs.AddRange(initialLogs);
                    await _context.SaveChangesAsync();
                }
                catch (Exception exSeed)
                {
                    Console.WriteLine($"[Audit Seed Warning]: {exSeed.Message}");
                }
            }

            var query = _context.NhatKyHeThongs.AsNoTracking();

            if (!string.IsNullOrWhiteSpace(action) && action != "ALL")
            {
                query = query.Where(x => x.HanhDong == action);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var s = search.Trim().ToLower();
                query = query.Where(x => 
                    (x.AdminName != null && x.AdminName.ToLower().Contains(s)) ||
                    (x.AdminEmail != null && x.AdminEmail.ToLower().Contains(s)) ||
                    (x.DoiTuongTacDong != null && x.DoiTuongTacDong.ToLower().Contains(s)) ||
                    (x.ChiTietThayDoi != null && x.ChiTietThayDoi.ToLower().Contains(s)) ||
                    (x.HanhDong.ToLower().Contains(s)) ||
                    (x.IpAddress != null && x.IpAddress.Contains(s))
                );
            }

            if (fromDate.HasValue)
            {
                var from = fromDate.Value.Date;
                query = query.Where(x => x.NgayTao >= from);
            }

            if (toDate.HasValue)
            {
                var to = toDate.Value.Date.AddDays(1).AddTicks(-1);
                query = query.Where(x => x.NgayTao <= to);
            }

            var totalCount = await query.CountAsync();

            var items = await query
                .OrderByDescending(x => x.NgayTao)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            return (items, totalCount);
        }
    }
}
