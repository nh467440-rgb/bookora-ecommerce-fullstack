using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Bookora.Data;
using Bookora.Models;
using Bookora.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Bookora.Controllers
{
    [ApiController]
    [Route("api/voucher-fund")]
    public class VoucherFundController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IVoucherFundService _fundService;

        public VoucherFundController(AppDbContext context, IVoucherFundService fundService)
        {
            _context = context;
            _fundService = fundService;
        }

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirst("userId")?.Value 
                ?? User.FindFirst("sub")?.Value 
                ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            return int.TryParse(claim, out var uid) ? uid : null;
        }

        private bool IsCurrentUserAdmin()
        {
            var role = User.FindFirst("role")?.Value 
                ?? User.FindFirst("vaiTro")?.Value 
                ?? User.FindFirst(ClaimTypes.Role)?.Value;
            return string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase)
                || string.Equals(role, "QuanTriVien", StringComparison.OrdinalIgnoreCase);
        }

        private async Task<(CuaHang? Shop, IActionResult? Error)> GetCurrentSellerShopAsync()
        {
            var uid = GetCurrentUserId();
            if (!uid.HasValue)
            {
                return (null, Unauthorized(ApiResponse<object>.Fail("Vui lòng đăng nhập tài khoản Người bán.")));
            }

            var shop = await _context.CuaHangs
                .Where(c => c.NguoiBanId == uid.Value)
                .OrderByDescending(c => c.NgayCapNhat ?? c.NgayTao)
                .FirstOrDefaultAsync();

            if (shop == null)
            {
                return (null, NotFound(ApiResponse<object>.Fail("Không tìm thấy gian hàng của tài khoản này.")));
            }

            return (shop, null);
        }

        // ==============================================================
        // 1. SELLER APIs
        // ==============================================================

        [HttpGet("seller/summary")]
        public async Task<IActionResult> GetSellerFundSummary([FromQuery] int? shopId)
        {
            try
            {
                int targetShopId;
                if (shopId.HasValue && shopId.Value > 0)
                {
                    targetShopId = shopId.Value;
                }
                else
                {
                    var (shop, err) = await GetCurrentSellerShopAsync();
                    if (err != null) return err;
                    targetShopId = shop!.CuaHangId;
                }

                var summary = await _fundService.GetFundSummaryAsync("Seller", targetShopId);
                return Ok(ApiResponse<object>.Ok(summary));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpGet("seller/history")]
        public async Task<IActionResult> GetSellerFundHistory([FromQuery] int? shopId, [FromQuery] int limit = 50)
        {
            try
            {
                int targetShopId;
                if (shopId.HasValue && shopId.Value > 0)
                {
                    targetShopId = shopId.Value;
                }
                else
                {
                    var (shop, err) = await GetCurrentSellerShopAsync();
                    if (err != null) return err;
                    targetShopId = shop!.CuaHangId;
                }

                var fund = await _fundService.GetOrCreateFundAsync("Seller", targetShopId);
                var history = await _fundService.GetFundHistoryAsync(fund.QuyId, limit);
                return Ok(ApiResponse<object>.Ok(history));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPost("seller/topup-request")]
        public async Task<IActionResult> CreateShopTopUpRequest([FromBody] CreateShopTopUpDto dto)
        {
            try
            {
                var (shop, err) = await GetCurrentSellerShopAsync();
                if (err != null) return err;

                if (dto.SoTien < 10000)
                {
                    return BadRequest(ApiResponse<object>.Fail("Số tiền nạp tối thiểu vào Quỹ Trợ Giá là 10.000 VNĐ."));
                }

                var (success, msg, data) = await _fundService.CreateShopTopUpRequestAsync(
                    shop!.CuaHangId, dto.SoTien, dto.ThongTinNganHang, dto.GhiChu);

                if (!success)
                {
                    return BadRequest(ApiResponse<object>.Fail(msg));
                }

                return Ok(ApiResponse<object>.Ok(data, msg));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpGet("seller/my-topup-requests")]
        public async Task<IActionResult> GetMyTopUpRequests([FromQuery] int? shopId)
        {
            try
            {
                int targetShopId;
                if (shopId.HasValue && shopId.Value > 0)
                {
                    targetShopId = shopId.Value;
                }
                else
                {
                    var (shop, err) = await GetCurrentSellerShopAsync();
                    if (err != null) return err;
                    targetShopId = shop!.CuaHangId;
                }

                var requests = await _context.YeuCauNapQuyGiamGias
                    .Where(r => r.CuaHangId == targetShopId)
                    .OrderByDescending(r => r.NgayTao)
                    .Take(30)
                    .ToListAsync();

                return Ok(ApiResponse<object>.Ok(requests));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        // ==============================================================
        // 2. ADMIN APIs
        // ==============================================================

        [HttpGet("admin/summary")]
        public async Task<IActionResult> GetAdminFundSummary()
        {
            try
            {
                var summary = await _fundService.GetFundSummaryAsync("Admin", null);
                return Ok(ApiResponse<object>.Ok(summary));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpGet("admin/history")]
        public async Task<IActionResult> GetAdminFundHistory([FromQuery] int limit = 50)
        {
            try
            {
                var fund = await _fundService.GetOrCreateFundAsync("Admin", null);
                var history = await _fundService.GetFundHistoryAsync(fund.QuyId, limit);
                return Ok(ApiResponse<object>.Ok(history));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPost("admin/deposit")]
        public async Task<IActionResult> AdminDeposit([FromBody] AdminDepositDto dto)
        {
            try
            {
                var uid = GetCurrentUserId() ?? 1;
                var (success, msg) = await _fundService.AdminDepositBudgetAsync(dto.SoTien, dto.GhiChu ?? "", uid);
                if (!success)
                {
                    return BadRequest(ApiResponse<object>.Fail(msg));
                }

                var summary = await _fundService.GetFundSummaryAsync("Admin", null);
                return Ok(ApiResponse<object>.Ok(summary, msg));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpGet("admin/topup-requests")]
        public async Task<IActionResult> GetAdminTopUpRequests([FromQuery] string? status = "all")
        {
            try
            {
                var query = from r in _context.YeuCauNapQuyGiamGias
                            join c in _context.CuaHangs on r.CuaHangId equals c.CuaHangId
                            select new
                            {
                                r.YeuCauId,
                                r.CuaHangId,
                                TenCuaHang = c.TenCuaHang,
                                r.SoTien,
                                r.MaGiaoDich,
                                r.TrangThai,
                                r.ThongTinNganHang,
                                r.GhiChu,
                                r.GhiChuAdmin,
                                r.NguoiDuyetId,
                                r.NgayTao,
                                r.NgayDuyet
                            };

                if (!string.IsNullOrWhiteSpace(status) && status.ToLower() != "all")
                {
                    query = query.Where(r => r.TrangThai == status);
                }

                var list = await query.OrderByDescending(r => r.NgayTao).ToListAsync();
                return Ok(ApiResponse<object>.Ok(list));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("admin/topup-requests/{id}/approve")]
        public async Task<IActionResult> ApproveTopUpRequest(int id, [FromBody] VoucherFundApproveDto dto)
        {
            try
            {
                var uid = GetCurrentUserId() ?? 1;
                var (success, msg) = await _fundService.ApproveShopTopUpRequestAsync(id, uid, dto.GhiChuAdmin);
                if (!success)
                {
                    return BadRequest(ApiResponse<object>.Fail(msg));
                }

                return Ok(ApiResponse<object>.Ok(null, msg));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPut("admin/topup-requests/{id}/reject")]
        public async Task<IActionResult> RejectTopUpRequest(int id, [FromBody] VoucherFundRejectDto dto)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(dto.LyDo))
                {
                    return BadRequest(ApiResponse<object>.Fail("Vui lòng nhập lý do từ chối."));
                }

                var uid = GetCurrentUserId() ?? 1;
                var (success, msg) = await _fundService.RejectShopTopUpRequestAsync(id, uid, dto.LyDo);
                if (!success)
                {
                    return BadRequest(ApiResponse<object>.Fail(msg));
                }

                return Ok(ApiResponse<object>.Ok(null, msg));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }

        [HttpPost("admin/retroactive-compensate")]
        public async Task<IActionResult> RunRetroactiveCompensation()
        {
            try
            {
                await _fundService.RetroactiveCompensateExistingOrdersAsync();
                return Ok(ApiResponse<object>.Ok(null, "Đã hoàn tất rà soát và bù tiền trợ giá cho các đơn hàng hiện hành!"));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<object>.Fail($"Lỗi máy chủ: {ex.Message}"));
            }
        }
    }

    public class CreateShopTopUpDto
    {
        public decimal SoTien { get; set; }
        public string? ThongTinNganHang { get; set; }
        public string? GhiChu { get; set; }
    }

    public class AdminDepositDto
    {
        public decimal SoTien { get; set; }
        public string? GhiChu { get; set; }
    }

    public class VoucherFundApproveDto
    {
        public string? GhiChuAdmin { get; set; }
    }

    public class VoucherFundRejectDto
    {
        public string LyDo { get; set; } = string.Empty;
    }
}
