using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Bookora.Data;
using Bookora.Models;
using Microsoft.EntityFrameworkCore;

namespace Bookora.Services
{
    public class VoucherFundSummaryDto
    {
        public int QuyId { get; set; }
        public string LoaiQuy { get; set; } = "Seller"; // "Admin" | "Seller"
        public int? CuaHangId { get; set; }
        public string TenQuy { get; set; } = string.Empty;
        public decimal SoDuHienTai { get; set; }
        public decimal TongTienDaNap { get; set; }
        public decimal TongTienDaChi { get; set; }
        public decimal TongTienCamKetVoucher { get; set; }
        public decimal TyleBaoChung { get; set; }
        public bool CanhBaoDo { get; set; } // < 40%
        public bool CanhBaoVang { get; set; } // < 80%
        public decimal TienCanNapToiThieu80 { get; set; }
        public string? ThongBaoCanhBao { get; set; }
    }

    public interface IVoucherFundService
    {
        Task<QuyGiamGia> GetOrCreateFundAsync(string loaiQuy, int? cuaHangId, string? tenQuy = null);
        Task<VoucherFundSummaryDto> GetFundSummaryAsync(string loaiQuy, int? cuaHangId);
        Task<(bool Success, string Message, decimal TotalLiability, decimal RequiredFund)> ValidateFundCoverageForNewVoucherAsync(
            string loaiQuy, int? cuaHangId, decimal newVoucherMaxDiscount, int newVoucherUsageLimit);
        Task ProcessOrderVoucherFundAsync(int orderId, int shopId, decimal shopDiscount, decimal platformDiscount, int? shopVoucherId, int? platformVoucherId);
        Task RollbackOrderVoucherFundAsync(int orderId, int shopId);
        Task<(bool Success, string Message, YeuCauNapQuyGiamGia? Data)> CreateShopTopUpRequestAsync(int shopId, decimal amount, string? bankInfo, string? note);
        Task<(bool Success, string Message)> ApproveShopTopUpRequestAsync(int yeuCauId, int adminUserId, string? adminNote);
        Task<(bool Success, string Message)> RejectShopTopUpRequestAsync(int yeuCauId, int adminUserId, string reason);
        Task<(bool Success, string Message)> AdminDepositBudgetAsync(decimal amount, string note, int adminUserId);
        Task<List<LichSuQuyGiamGia>> GetFundHistoryAsync(int quyId, int limit = 50);
        Task RetroactiveCompensateExistingOrdersAsync();
    }

    public class VoucherFundService : IVoucherFundService
    {
        private readonly AppDbContext _context;

        public VoucherFundService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<QuyGiamGia> GetOrCreateFundAsync(string loaiQuy, int? cuaHangId, string? tenQuy = null)
        {
            QuyGiamGia? fund;
            if (loaiQuy == "Admin")
            {
                fund = await _context.QuyGiamGias.FirstOrDefaultAsync(q => q.LoaiQuy == "Admin" && q.CuaHangId == null);
                if (fund == null)
                {
                    fund = new QuyGiamGia
                    {
                        LoaiQuy = "Admin",
                        CuaHangId = null,
                        TenQuy = tenQuy ?? "Quỹ Khuyến Mãi Toàn Sàn Bookora",
                        SoDuHienTai = 5000000m,
                        TongTienDaNap = 5000000m,
                        TongTienDaChi = 0,
                        TrangThai = true,
                        NgayTao = DateTime.Now,
                        NgayCapNhat = DateTime.Now
                    };
                    _context.QuyGiamGias.Add(fund);
                    await _context.SaveChangesAsync();
                }
            }
            else
            {
                fund = await _context.QuyGiamGias.FirstOrDefaultAsync(q => q.LoaiQuy == "Seller" && q.CuaHangId == cuaHangId);
                if (fund == null)
                {
                    var shop = cuaHangId.HasValue ? await _context.CuaHangs.FindAsync(cuaHangId.Value) : null;
                    var name = shop != null ? $"Quỹ Trợ Giá - {shop.TenCuaHang}" : (tenQuy ?? $"Quỹ Trợ Giá Shop #{cuaHangId}");
                    fund = new QuyGiamGia
                    {
                        LoaiQuy = "Seller",
                        CuaHangId = cuaHangId,
                        TenQuy = name,
                        SoDuHienTai = 1000000m,
                        TongTienDaNap = 1000000m,
                        TongTienDaChi = 0,
                        TrangThai = true,
                        NgayTao = DateTime.Now,
                        NgayCapNhat = DateTime.Now
                    };
                    _context.QuyGiamGias.Add(fund);
                    await _context.SaveChangesAsync();
                }
            }
            return fund;
        }

        public async Task<VoucherFundSummaryDto> GetFundSummaryAsync(string loaiQuy, int? cuaHangId)
        {
            var fund = await GetOrCreateFundAsync(loaiQuy, cuaHangId);
            var now = DateTime.Now;

            // Tính toán tổng cam kết nghĩa vụ chi trả từ các voucher đang kích hoạt
            IQueryable<MaGiamGia> voucherQuery;
            if (loaiQuy == "Admin")
            {
                voucherQuery = _context.MaGiamGias.Where(v => v.CuaHangId == null && v.TrangThai && (v.NgayKetThuc >= now || v.NgayKetThuc == default));
            }
            else
            {
                voucherQuery = _context.MaGiamGias.Where(v => v.CuaHangId == cuaHangId && v.TrangThai && (v.NgayKetThuc >= now || v.NgayKetThuc == default));
            }

            var activeVouchers = await voucherQuery.ToListAsync();
            decimal totalLiability = 0;

            foreach (var v in activeVouchers)
            {
                int remainingUses = v.SoLuotSuDung.HasValue 
                    ? Math.Max(0, v.SoLuotSuDung.Value - v.SoLuotDaSuDung) 
                    : 50;

                if (remainingUses <= 0) continue;

                if (string.Equals(v.LoaiGiamGia, "PhanTram", StringComparison.OrdinalIgnoreCase) || v.LoaiGiamGia == "%")
                {
                    decimal maxCap = v.GiamToiDa.HasValue && v.GiamToiDa.Value > 0 ? v.GiamToiDa.Value : 50000m;
                    totalLiability += maxCap * remainingUses;
                }
                else
                {
                    totalLiability += v.GiaTriGiam * remainingUses;
                }
            }

            decimal coverageRatio = totalLiability > 0 
                ? Math.Round((fund.SoDuHienTai / totalLiability) * 100m, 1) 
                : 100m;

            bool isRed = totalLiability > 0 && coverageRatio < 40m;
            bool isYellow = totalLiability > 0 && coverageRatio < 80m && !isRed;
            decimal neededFor80 = Math.Max(0, (totalLiability * 0.8m) - fund.SoDuHienTai);

            string warningMsg;
            if (isRed)
            {
                warningMsg = $"CẢNH BÁO NGUY HIỂM: Quỹ trợ giá chỉ đạt {coverageRatio:F1}% (dưới ngưỡng an toàn 40%). Cần nạp thêm tối thiểu {neededFor80:N0}đ ngay để đảm bảo chi trả mã giảm giá!";
            }
            else if (isYellow)
            {
                warningMsg = $"Cảnh báo định mức: Quỹ trợ giá đang ở mức {coverageRatio:F1}% (dưới mức khuyến nghị 80%). Bạn cần nạp thêm {neededFor80:N0}đ để đạt tỷ lệ bảo chứng an toàn.";
            }
            else
            {
                warningMsg = $"Quỹ trợ giá an toàn: Tỷ lệ bảo chứng đạt {coverageRatio:F1}% (trên 80% định mức cam kết).";
            }

            return new VoucherFundSummaryDto
            {
                QuyId = fund.QuyId,
                LoaiQuy = fund.LoaiQuy,
                CuaHangId = fund.CuaHangId,
                TenQuy = fund.TenQuy,
                SoDuHienTai = fund.SoDuHienTai,
                TongTienDaNap = fund.TongTienDaNap,
                TongTienDaChi = fund.TongTienDaChi,
                TongTienCamKetVoucher = totalLiability,
                TyleBaoChung = coverageRatio,
                CanhBaoDo = isRed,
                CanhBaoVang = isYellow,
                TienCanNapToiThieu80 = neededFor80,
                ThongBaoCanhBao = warningMsg
            };
        }

        public async Task<(bool Success, string Message, decimal TotalLiability, decimal RequiredFund)> ValidateFundCoverageForNewVoucherAsync(
            string loaiQuy, int? cuaHangId, decimal newVoucherMaxDiscount, int newVoucherUsageLimit)
        {
            var summary = await GetFundSummaryAsync(loaiQuy, cuaHangId);
            decimal newVoucherLiability = newVoucherMaxDiscount * newVoucherUsageLimit;
            decimal projectedTotalLiability = summary.TongTienCamKetVoucher + newVoucherLiability;
            decimal required80 = projectedTotalLiability * 0.8m;

            if (summary.SoDuHienTai < required80)
            {
                decimal shortfall = required80 - summary.SoDuHienTai;
                string roleName = loaiQuy == "Admin" ? "Quỹ Khuyến Mãi Sàn" : "Quỹ Trợ Giá Shop";
                return (false, 
                    $"Số dư {roleName} hiện có {summary.SoDuHienTai:N0}đ, chưa đạt tối thiểu 80% định mức cam kết ({required80:N0}đ) khi thêm mã mới. Vui lòng nạp thêm tối thiểu {shortfall:N0}đ vào Quỹ để kích hoạt mã!",
                    projectedTotalLiability, required80);
            }

            return (true, "Định mức quỹ đạt chuẩn an toàn (>80%).", projectedTotalLiability, required80);
        }

        public async Task ProcessOrderVoucherFundAsync(
            int orderId, int shopId, decimal shopDiscount, decimal platformDiscount, int? shopVoucherId, int? platformVoucherId)
        {
            string? shopCode = null;
            if (shopVoucherId.HasValue)
            {
                var sv = await _context.MaGiamGias.FindAsync(shopVoucherId.Value);
                shopCode = sv?.MaCode;
            }

            string? platCode = null;
            if (platformVoucherId.HasValue)
            {
                var pv = await _context.MaGiamGias.FindAsync(platformVoucherId.Value);
                platCode = pv?.MaCode;
            }

            // 1. Trừ tiền Quỹ Shop nếu có áp voucher của Shop
            if (shopDiscount > 0)
            {
                var shopFund = await GetOrCreateFundAsync("Seller", shopId);
                shopFund.SoDuHienTai -= shopDiscount;
                shopFund.TongTienDaChi += shopDiscount;
                shopFund.NgayCapNhat = DateTime.Now;

                string shopCodeTag = !string.IsNullOrEmpty(shopCode) ? $" [{shopCode}]" : "";
                _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                {
                    QuyId = shopFund.QuyId,
                    LoaiGiaoDich = "TruTienVoucherDonHang",
                    SoTien = -shopDiscount,
                    SoDuSauGiaoDich = shopFund.SoDuHienTai,
                    DonHangId = orderId,
                    MaGiamGiaId = shopVoucherId,
                    GhiChu = $"Giảm giá -{shopDiscount:N0}đ từ mã giảm giá Shop{shopCodeTag} cho đơn hàng #{orderId}",
                    NgayTao = DateTime.Now
                });
            }

            // 2. Xử lý Voucher Sàn:
            // Sàn chịu: Trừ Quỹ Sàn (-platformDiscount) -> Chuyển cộng bù trực tiếp vào Quỹ Trợ Giá Shop (+platformDiscount)
            // Nhờ đó, người bán nhận đủ phần trợ giá của sàn vào quỹ giảm giá, bảo toàn 100% dòng tiền mà không làm đổi logic cũ!
            if (platformDiscount > 0)
            {
                var adminFund = await GetOrCreateFundAsync("Admin", null);
                adminFund.SoDuHienTai -= platformDiscount;
                adminFund.TongTienDaChi += platformDiscount;
                adminFund.NgayCapNhat = DateTime.Now;

                string platCodeTag = !string.IsNullOrEmpty(platCode) ? $" [{platCode}]" : "";
                _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                {
                    QuyId = adminFund.QuyId,
                    LoaiGiaoDich = "TroGiaDonHang",
                    SoTien = -platformDiscount,
                    SoDuSauGiaoDich = adminFund.SoDuHienTai,
                    DonHangId = orderId,
                    MaGiamGiaId = platformVoucherId,
                    GhiChu = $"Sàn chi trả trợ giá -{platformDiscount:N0}đ từ mã toàn sàn{platCodeTag} cho đơn hàng #{orderId}",
                    NgayTao = DateTime.Now
                });

                // Cộng lại vào Quỹ Trợ Giá của Người Bán (Shop)
                var shopFund = await GetOrCreateFundAsync("Seller", shopId);
                shopFund.SoDuHienTai += platformDiscount;
                shopFund.TongTienDaNap += platformDiscount;
                shopFund.NgayCapNhat = DateTime.Now;

                _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                {
                    QuyId = shopFund.QuyId,
                    LoaiGiaoDich = "NhanTroGiaSan",
                    SoTien = platformDiscount,
                    SoDuSauGiaoDich = shopFund.SoDuHienTai,
                    DonHangId = orderId,
                    MaGiamGiaId = platformVoucherId,
                    GhiChu = $"Tiền giảm giá do Sàn trả +{platformDiscount:N0}đ từ mã giảm giá toàn sàn{platCodeTag} của đơn hàng #{orderId}",
                    NgayTao = DateTime.Now
                });
            }

            await _context.SaveChangesAsync();
        }

        public async Task RollbackOrderVoucherFundAsync(int orderId, int shopId)
        {
            var trans = await _context.LichSuQuyGiamGias
                .Where(l => l.DonHangId == orderId)
                .ToListAsync();

            if (!trans.Any()) return;

            // Kiểm tra chống hoàn nguyên 2 lần
            bool alreadyRolledBack = trans.Any(l =>
                l.LoaiGiaoDich == "HoanTienDonHuy" || 
                l.LoaiGiaoDich == "HoanTienDoiTra" || 
                l.LoaiGiaoDich == "ThuHoiTroGiaDonHuy" || 
                l.LoaiGiaoDich == "ThuHoiTroGiaDoiTra");

            if (alreadyRolledBack) return;

            var order = await _context.DonHangs.FindAsync(orderId);
            bool isReturn = order?.TrangThaiDonHang == "DaDoiTra";
            string actionText = isReturn ? "hoàn hàng/đổi trả thành công" : "bị hủy";
            string refundType = isReturn ? "HoanTienDoiTra" : "HoanTienDonHuy";
            string revokeType = isReturn ? "ThuHoiTroGiaDoiTra" : "ThuHoiTroGiaDonHuy";

            var shopFund = await GetOrCreateFundAsync("Seller", shopId);
            var adminFund = await GetOrCreateFundAsync("Admin", null);

            foreach (var tr in trans)
            {
                if (tr.LoaiGiaoDich == "TruTienVoucherDonHang")
                {
                    decimal refundAmt = Math.Abs(tr.SoTien);
                    shopFund.SoDuHienTai += refundAmt;
                    shopFund.TongTienDaChi = Math.Max(0, shopFund.TongTienDaChi - refundAmt);

                    string codeTag = !string.IsNullOrEmpty(tr.MaCode) ? $" [{tr.MaCode}]" : "";
                    _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                    {
                        QuyId = shopFund.QuyId,
                        LoaiGiaoDich = refundType,
                        SoTien = refundAmt,
                        SoDuSauGiaoDich = shopFund.SoDuHienTai,
                        DonHangId = orderId,
                        MaGiamGiaId = tr.MaGiamGiaId,
                        GhiChu = $"Hoàn tiền Quỹ Trợ Giá +{refundAmt:N0}đ{codeTag} do đơn hàng #{orderId} {actionText}",
                        NgayTao = DateTime.Now
                    });
                }
                else if (tr.LoaiGiaoDich == "TroGiaDonHang")
                {
                    decimal refundAmt = Math.Abs(tr.SoTien);
                    adminFund.SoDuHienTai += refundAmt;
                    adminFund.TongTienDaChi = Math.Max(0, adminFund.TongTienDaChi - refundAmt);

                    string codeTag = !string.IsNullOrEmpty(tr.MaCode) ? $" [{tr.MaCode}]" : "";
                    _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                    {
                        QuyId = adminFund.QuyId,
                        LoaiGiaoDich = refundType,
                        SoTien = refundAmt,
                        SoDuSauGiaoDich = adminFund.SoDuHienTai,
                        DonHangId = orderId,
                        MaGiamGiaId = tr.MaGiamGiaId,
                        GhiChu = $"Hoàn ngân sách Quỹ Sàn +{refundAmt:N0}đ{codeTag} do đơn hàng #{orderId} {actionText}",
                        NgayTao = DateTime.Now
                    });
                }
                else if (tr.LoaiGiaoDich == "NhanTroGiaSan")
                {
                    // Thu hồi lại khoản trợ giá sàn đã chuyển tạm vào quỹ shop
                    decimal refundAmt = Math.Abs(tr.SoTien);
                    shopFund.SoDuHienTai = Math.Max(0, shopFund.SoDuHienTai - refundAmt);
                    shopFund.TongTienDaNap = Math.Max(0, shopFund.TongTienDaNap - refundAmt);

                    string codeTag = !string.IsNullOrEmpty(tr.MaCode) ? $" [{tr.MaCode}]" : "";
                    _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                    {
                        QuyId = shopFund.QuyId,
                        LoaiGiaoDich = revokeType,
                        SoTien = -refundAmt,
                        SoDuSauGiaoDich = shopFund.SoDuHienTai,
                        DonHangId = orderId,
                        MaGiamGiaId = tr.MaGiamGiaId,
                        GhiChu = $"Thu hồi trợ giá voucher toàn sàn -{refundAmt:N0}đ{codeTag} do đơn hàng #{orderId} {actionText}",
                        NgayTao = DateTime.Now
                    });
                }
            }

            shopFund.NgayCapNhat = DateTime.Now;
            adminFund.NgayCapNhat = DateTime.Now;
            await _context.SaveChangesAsync();
        }

        public async Task<(bool Success, string Message, YeuCauNapQuyGiamGia? Data)> CreateShopTopUpRequestAsync(
            int shopId, decimal amount, string? bankInfo, string? note)
        {
            if (amount < 10000)
            {
                return (false, "Số tiền nạp tối thiểu vào Quỹ Trợ Giá là 10.000 VNĐ.", null);
            }

            var shop = await _context.CuaHangs.FindAsync(shopId);
            if (shop == null)
            {
                return (false, "Không tìm thấy thông tin gian hàng.", null);
            }

            string txnCode = $"BK-VQ-S{shopId}-{DateTime.Now:yyMMddHHmmss}";
            var req = new YeuCauNapQuyGiamGia
            {
                CuaHangId = shopId,
                SoTien = amount,
                MaGiaoDich = txnCode,
                TrangThai = "ChoDuyet",
                ThongTinNganHang = bankInfo ?? "MB Bank (Quân Đội) - 0987654321 (BOOKORA)",
                GhiChu = string.IsNullOrWhiteSpace(note) ? $"Nạp quỹ trợ giá mã giảm giá Shop #{shopId}" : note.Trim(),
                NgayTao = DateTime.Now
            };

            _context.YeuCauNapQuyGiamGias.Add(req);
            await _context.SaveChangesAsync();

            // Thông báo Admin
            var adminUser = await _context.NguoiDungs.FirstOrDefaultAsync(u => u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien");
            if (adminUser != null)
            {
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = adminUser.NguoiDungId,
                    TieuDe = "Yêu cầu nạp Quỹ Trợ Giá mới từ Shop",
                    NoiDung = $"Shop '{shop.TenCuaHang}' vừa gửi yêu cầu nạp {amount:N0}đ vào Quỹ Trợ Giá Khuyến Mãi (Mã GD: {txnCode}). Vui lòng kiểm tra sao kê ngân hàng và phê duyệt.",
                    LoaiThongBao = "QuyTroGia",
                    MaThamChieu = req.YeuCauId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });
                await _context.SaveChangesAsync();
            }

            return (true, "Đã gửi yêu cầu nạp quỹ thành công! Vui lòng hoàn tất chuyển khoản VietQR và chờ Quản trị viên đối soát phê duyệt.", req);
        }

        public async Task<(bool Success, string Message)> ApproveShopTopUpRequestAsync(
            int yeuCauId, int adminUserId, string? adminNote)
        {
            var req = await _context.YeuCauNapQuyGiamGias.FindAsync(yeuCauId);
            if (req == null) return (false, "Không tìm thấy yêu cầu nạp quỹ.");
            if (req.TrangThai != "ChoDuyet") return (false, $"Yêu cầu này đã được xử lý ở trạng thái: {req.TrangThai}.");

            req.TrangThai = "DaDuyet";
            req.NguoiDuyetId = adminUserId;
            req.GhiChuAdmin = adminNote ?? "Admin đã nhận đủ tiền nạp quỹ qua tài khoản ngân hàng";
            req.NgayDuyet = DateTime.Now;

            // Cộng tiền vào Quỹ Shop
            var shopFund = await GetOrCreateFundAsync("Seller", req.CuaHangId);
            shopFund.SoDuHienTai += req.SoTien;
            shopFund.TongTienDaNap += req.SoTien;
            shopFund.NgayCapNhat = DateTime.Now;

            // Ghi nhật ký
            _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
            {
                QuyId = shopFund.QuyId,
                LoaiGiaoDich = "DuyetNapQuyShop",
                SoTien = req.SoTien,
                SoDuSauGiaoDich = shopFund.SoDuHienTai,
                GhiChu = $"Admin duyệt nạp quỹ trợ giá qua VietQR (Mã GD: {req.MaGiaoDich}): +{req.SoTien:N0}đ",
                NgayTao = DateTime.Now
            });

            // Gửi thông báo cho chủ Shop
            var shop = await _context.CuaHangs.FindAsync(req.CuaHangId);
            if (shop != null)
            {
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = shop.NguoiBanId,
                    TieuDe = "Nạp Quỹ Trợ Giá Khuyến Mãi thành công!",
                    NoiDung = $"Admin đã xác nhận nhận đủ {req.SoTien:N0}đ và cộng vào Quỹ Trợ Giá Khuyến Mãi của Shop. Số dư quỹ hiện tại: {shopFund.SoDuHienTai:N0}đ.",
                    LoaiThongBao = "QuyTroGia",
                    MaThamChieu = req.YeuCauId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });
            }

            await _context.SaveChangesAsync();
            return (true, $"Đã duyệt nạp thành công {req.SoTien:N0}đ vào Quỹ Trợ Giá của Shop!");
        }

        public async Task<(bool Success, string Message)> RejectShopTopUpRequestAsync(
            int yeuCauId, int adminUserId, string reason)
        {
            var req = await _context.YeuCauNapQuyGiamGias.FindAsync(yeuCauId);
            if (req == null) return (false, "Không tìm thấy yêu cầu nạp quỹ.");
            if (req.TrangThai != "ChoDuyet") return (false, $"Yêu cầu này đã ở trạng thái: {req.TrangThai}.");

            req.TrangThai = "TuChoi";
            req.NguoiDuyetId = adminUserId;
            req.GhiChuAdmin = reason.Trim();
            req.NgayDuyet = DateTime.Now;

            var shop = await _context.CuaHangs.FindAsync(req.CuaHangId);
            if (shop != null)
            {
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = shop.NguoiBanId,
                    TieuDe = "Yêu cầu nạp Quỹ Trợ Giá bị từ chối",
                    NoiDung = $"Yêu cầu nạp {req.SoTien:N0}đ vào Quỹ Trợ Giá đã bị từ chối. Lý do: {reason}. Vui lòng kiểm tra lại giao dịch chuyển khoản.",
                    LoaiThongBao = "QuyTroGia",
                    MaThamChieu = req.YeuCauId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });
            }

            await _context.SaveChangesAsync();
            return (true, "Đã từ chối yêu cầu nạp quỹ.");
        }

        public async Task<(bool Success, string Message)> AdminDepositBudgetAsync(decimal amount, string note, int adminUserId)
        {
            if (amount < 10000)
            {
                return (false, "Số tiền nạp tối thiểu vào Quỹ Khuyến Mãi Sàn là 10.000 VNĐ.");
            }

            var adminFund = await GetOrCreateFundAsync("Admin", null);
            adminFund.SoDuHienTai += amount;
            adminFund.TongTienDaNap += amount;
            adminFund.NgayCapNhat = DateTime.Now;

            _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
            {
                QuyId = adminFund.QuyId,
                LoaiGiaoDich = "NapQuyAdmin",
                SoTien = amount,
                SoDuSauGiaoDich = adminFund.SoDuHienTai,
                GhiChu = string.IsNullOrWhiteSpace(note) ? $"Admin nạp ngân sách vào Quỹ Khuyến Mãi Toàn Sàn (+{amount:N0}đ)" : note.Trim(),
                NgayTao = DateTime.Now
            });

            await _context.SaveChangesAsync();
            return (true, $"Đã nạp thành công {amount:N0}đ vào Quỹ Khuyến Mãi Toàn Sàn!");
        }

        public async Task<List<LichSuQuyGiamGia>> GetFundHistoryAsync(int quyId, int limit = 50)
        {
            var rawList = await (
                from l in _context.LichSuQuyGiamGias
                join m in _context.MaGiamGias on l.MaGiamGiaId equals m.MaGiamGiaId into mg
                from m in mg.DefaultIfEmpty()
                where l.QuyId == quyId
                orderby l.NgayTao descending
                select new
                {
                    Entity = l,
                    MaCode = m != null ? m.MaCode : null,
                    LoaiVoucher = m != null ? (m.CuaHangId == null ? "San" : "Shop") : null
                }
            ).Take(limit).ToListAsync();

            return rawList.Select(x =>
            {
                x.Entity.MaCode = x.MaCode;
                x.Entity.LoaiVoucher = x.LoaiVoucher;
                return x.Entity;
            }).ToList();
        }

        public async Task RetroactiveCompensateExistingOrdersAsync()
        {
            // 1. Rà soát các đơn hàng cũ có áp dụng Voucher Sàn:
            // Sàn chịu: Trừ Quỹ Sàn (TroGiaDonHang) -> Bù vào Quỹ Trợ Giá Shop (NhanTroGiaSan)
            var ordersWithPlatformVoucher = await (
                from o in _context.DonHangs
                join s in _context.SuDungMaGiamGias on o.DonHangId equals s.DonHangId
                join m in _context.MaGiamGias on s.MaGiamGiaId equals m.MaGiamGiaId
                where m.CuaHangId == null && s.SoTienGiam > 0
                select new { o.DonHangId, o.CuaHangId, s.SoTienGiam, s.MaGiamGiaId, m.MaCode }
            ).ToListAsync();

            if (ordersWithPlatformVoucher.Any())
            {
                var adminFund = await GetOrCreateFundAsync("Admin", null);

                foreach (var item in ordersWithPlatformVoucher)
                {
                    string platCodeTag = !string.IsNullOrEmpty(item.MaCode) ? $" [{item.MaCode}]" : "";

                    // A. Trừ quỹ Sàn nếu chưa ghi nhận
                    bool adminDeducted = await _context.LichSuQuyGiamGias.AnyAsync(l =>
                        l.QuyId == adminFund.QuyId && l.DonHangId == item.DonHangId && l.LoaiGiaoDich == "TroGiaDonHang");

                    if (!adminDeducted)
                    {
                        adminFund.SoDuHienTai -= item.SoTienGiam;
                        adminFund.TongTienDaChi += item.SoTienGiam;
                        adminFund.NgayCapNhat = DateTime.Now;

                        _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                        {
                            QuyId = adminFund.QuyId,
                            LoaiGiaoDich = "TroGiaDonHang",
                            SoTien = -item.SoTienGiam,
                            SoDuSauGiaoDich = adminFund.SoDuHienTai,
                            DonHangId = item.DonHangId,
                            MaGiamGiaId = item.MaGiamGiaId,
                            GhiChu = $"Sàn chi trả trợ giá -{item.SoTienGiam:N0}đ từ mã toàn sàn{platCodeTag} cho đơn hàng #{item.DonHangId}",
                            NgayTao = DateTime.Now
                        });
                    }

                    // B. Bù vào Quỹ Trợ Giá của Shop nếu chưa ghi nhận
                    var shopFund = await GetOrCreateFundAsync("Seller", item.CuaHangId);
                    bool alreadyCompensated = await _context.LichSuQuyGiamGias.AnyAsync(l => 
                        l.QuyId == shopFund.QuyId && l.DonHangId == item.DonHangId && l.LoaiGiaoDich == "NhanTroGiaSan");

                    if (!alreadyCompensated)
                    {
                        shopFund.SoDuHienTai += item.SoTienGiam;
                        shopFund.TongTienDaNap += item.SoTienGiam;
                        shopFund.NgayCapNhat = DateTime.Now;

                        _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                        {
                            QuyId = shopFund.QuyId,
                            LoaiGiaoDich = "NhanTroGiaSan",
                            SoTien = item.SoTienGiam,
                            SoDuSauGiaoDich = shopFund.SoDuHienTai,
                            DonHangId = item.DonHangId,
                            MaGiamGiaId = item.MaGiamGiaId,
                            GhiChu = $"Tiền giảm giá do Sàn trả +{item.SoTienGiam:N0}đ từ mã giảm giá toàn sàn{platCodeTag} của đơn hàng #{item.DonHangId}",
                            NgayTao = DateTime.Now
                        });
                    }
                }
            }

            // 2. Rà soát các đơn hàng cũ có áp dụng Voucher của Shop (TruTienVoucherDonHang)
            var ordersWithShopVoucher = await (
                from o in _context.DonHangs
                join s in _context.SuDungMaGiamGias on o.DonHangId equals s.DonHangId
                join m in _context.MaGiamGias on s.MaGiamGiaId equals m.MaGiamGiaId
                where m.CuaHangId != null && s.SoTienGiam > 0
                select new { o.DonHangId, o.CuaHangId, s.SoTienGiam, s.MaGiamGiaId, m.MaCode }
            ).ToListAsync();

            if (ordersWithShopVoucher.Any())
            {
                foreach (var item in ordersWithShopVoucher)
                {
                    var shopFund = await GetOrCreateFundAsync("Seller", item.CuaHangId);
                    bool alreadyDeducted = await _context.LichSuQuyGiamGias.AnyAsync(l => 
                        l.QuyId == shopFund.QuyId && l.DonHangId == item.DonHangId && l.LoaiGiaoDich == "TruTienVoucherDonHang");

                    if (!alreadyDeducted)
                    {
                        shopFund.SoDuHienTai -= item.SoTienGiam;
                        shopFund.TongTienDaChi += item.SoTienGiam;
                        shopFund.NgayCapNhat = DateTime.Now;

                        string shopCodeTag = !string.IsNullOrEmpty(item.MaCode) ? $" [{item.MaCode}]" : "";
                        _context.LichSuQuyGiamGias.Add(new LichSuQuyGiamGia
                        {
                            QuyId = shopFund.QuyId,
                            LoaiGiaoDich = "TruTienVoucherDonHang",
                            SoTien = -item.SoTienGiam,
                            SoDuSauGiaoDich = shopFund.SoDuHienTai,
                            DonHangId = item.DonHangId,
                            MaGiamGiaId = item.MaGiamGiaId,
                            GhiChu = $"Giảm giá -{item.SoTienGiam:N0}đ từ mã giảm giá Shop{shopCodeTag} cho đơn hàng #{item.DonHangId}",
                            NgayTao = DateTime.Now
                        });
                    }
                }
            }

            // 3. Rà soát các đơn hàng cũ ĐÃ HỦY hoặc ĐÃ ĐỔI TRẢ THÀNH CÔNG:
            // Tự động hoàn nguyên lại tiền quỹ cho Shop và Sàn
            var cancelledOrReturnedOrders = await _context.DonHangs
                .Where(o => o.TrangThaiDonHang == "DaHuy" || o.TrangThaiDonHang == "DaDoiTra")
                .Select(o => new { o.DonHangId, o.CuaHangId })
                .ToListAsync();

            foreach (var cord in cancelledOrReturnedOrders)
            {
                await RollbackOrderVoucherFundAsync(cord.DonHangId, cord.CuaHangId);
            }

            await _context.SaveChangesAsync();
        }
    }
}
