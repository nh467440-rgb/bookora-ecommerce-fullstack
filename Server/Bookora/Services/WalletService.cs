using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Services
{
    public interface IWalletService
    {
        Task<ViTienSeller> GetOrCreateWalletAsync(int shopId);
        Task<bool> CreditOrderPayoutAsync(DonHang order);
        Task<bool> AddPendingOrderAsync(DonHang order);
        Task<bool> CancelPendingOrderAsync(DonHang order);
        Task<(bool Success, string Message, LichSuGiaoDich? Transaction)> RequestPayoutAsync(
            int shopId, decimal amount, string bank, string accountNo, string accountName, string? note);
        Task<(bool Success, string Message, LichSuGiaoDich? Transaction)> RequestDepositAsync(
            int shopId, decimal amount, string? note);
        Task<int> ProcessEscrowMaturityAsync(int shopId);
        Task<(bool Success, string Message)> InstantReleaseOrderEscrowAsync(int shopId, int orderId);
        Task RecalculateShopWalletAsync(int shopId);
        Task<decimal> GetCurrentCommissionRateAsync();
        Task<(bool Success, string Message)> CancelOrderAndRollbackAsync(int orderId, string cancelledByRole, string? reason = null);
        Task<(bool Success, string Message)> ProcessReturnRefundCompletionAsync(
            int returnId, string confirmedByRole, string confirmedByName, string? note = null);
    }

    public class WalletService : IWalletService
    {
        private readonly AppDbContext _context;
        private readonly Bookora.Api.Services.EmailService? _emailService;
        private readonly IServiceProvider? _serviceProvider;

        public WalletService(AppDbContext context, Bookora.Api.Services.EmailService? emailService = null, IServiceProvider? serviceProvider = null)
        {
            _context = context;
            _emailService = emailService;
            _serviceProvider = serviceProvider;
        }

        /// <summary>
        /// Lấy tỷ lệ hoa hồng sàn hiện tại được cấu hình bởi Admin (mặc định 7.5%)
        /// </summary>
        public async Task<decimal> GetCurrentCommissionRateAsync()
        {
            var hoaHongCfg = await _context.CauHinhHeThongs.FirstOrDefaultAsync(c => c.TenCauHinh == "HOA_HONG_SAN");
            if (hoaHongCfg != null && decimal.TryParse(hoaHongCfg.GiaTri, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var cfgVal) && cfgVal >= 0 && cfgVal < 100)
            {
                return cfgVal;
            }
            return 7.5m;
        }

        /// <summary>
        /// Kiểm tra phương thức thanh toán có phải chuyển khoản Sàn giữ hộ (VietQR / Chuyển khoản) không
        /// </summary>
        public static bool IsQrPaymentMethod(string? method)
        {
            if (string.IsNullOrWhiteSpace(method)) return false;
            var m = method.ToLower();
            return m.Contains("qr") || m.Contains("chuyenkhoan") || m.Contains("vietqr") || m.Contains("bank") || m.Contains("online");
        }

        public async Task<ViTienSeller> GetOrCreateWalletAsync(int shopId)
        {
            var wallet = await _context.ViTienSellers.FirstOrDefaultAsync(w => w.CuaHangId == shopId);
            if (wallet == null)
            {
                wallet = new ViTienSeller
                {
                    CuaHangId = shopId,
                    SoDuKhaDung = 0,
                    SoDuDangCho = 0,
                    TongDoanhThu = 0,
                    NgayCapNhat = DateTime.Now
                };
                _context.ViTienSellers.Add(wallet);
                await _context.SaveChangesAsync();
            }
            return wallet;
        }

        public async Task<bool> CreditOrderPayoutAsync(DonHang order)
        {
            if (order == null || order.TrangThaiDonHang == "DaHuy" || order.TrangThaiQuyetToan == "DaHuy" || order.TrangThaiQuyetToan == "DaQuyetToan")
                return false;

            // Chỉ kích hoạt Escrow khi đơn hàng đã giao hoặc hoàn thành
            if (order.TrangThaiDonHang != "HoanThanh" && order.TrangThaiDonHang != "DaGiao")
                return false;

            var wallet = await GetOrCreateWalletAsync(order.CuaHangId);

            // BẢO LƯU TỶ LỆ HOA HỒNG: Sử dụng tỷ lệ chốt của đơn hàng nếu đã có, hoặc lấy tỷ lệ hiện tại của sàn
            decimal commissionPercent = order.TyLeHoaHong ?? await GetCurrentCommissionRateAsync();
            if (!order.TyLeHoaHong.HasValue) order.TyLeHoaHong = commissionPercent;

            // Tính tiền thực nhận (GMV trừ phí vận chuyển shipper, sau đó trừ hoa hồng sàn)
            decimal gmv = order.TongTien > 0 ? order.TongTien : (order.TienHang > 0 ? order.TienHang + order.PhiVanChuyen - order.TienGiam : 0);
            if (gmv <= 0)
            {
                var sumDetails = await _context.ChiTietDonHangs
                    .Where(c => c.DonHangId == order.DonHangId)
                    .SumAsync(c => (decimal?)c.DonGia * c.SoLuong) ?? 0;
                gmv = sumDetails + order.PhiVanChuyen;
            }

            decimal tienHang = Math.Max(0, gmv - order.PhiVanChuyen);
            if (tienHang <= 0 && order.TienHang > 0)
            {
                tienHang = order.TienHang;
            }

            decimal comm = order.TienHoaHong ?? Math.Round(tienHang * commissionPercent / 100m, 0);
            if (!order.TienHoaHong.HasValue) order.TienHoaHong = comm;

            bool isQr = IsQrPaymentMethod(order.PhuongThucThanhToan);

            // LOGIC MỚI: Với đơn QR, khách trả Sàn (GMV) bao gồm cả tiền ship.
            // Vì Shop tự giao / tự trả shipper, Sàn KHÔNG trừ tiền ship mà trả lại tiền ship cho Shop tự giao!
            // Sàn nợ chuyển trả Shop = Khách trả Sàn (GMV) - Hoa hồng Sàn = (Tiền hàng - Hoa hồng) + Phí ship = gmv - comm.
            // Với đơn COD: Shop đã trực tiếp cầm tiền mặt từ shipper/khách (GMV), Shop tự trả ship -> tiền bán sách thực của Shop là (Tiền hàng - Hoa hồng).
            decimal netPayout = isQr ? Math.Max(0, gmv - comm) : Math.Max(0, tienHang - comm);
            order.SoTienQuyetToan = netPayout;

            // Kiểm tra tranh chấp / đổi trả / khiếu nại đang xử lý
            bool hasActiveDispute = await _context.DoiTras.AnyAsync(d => d.DonHangId == order.DonHangId && d.TrangThai != "TuChoi" && d.TrangThai != "Huy")
                || await _context.LienHes.AnyAsync(k => k.DonHangId == order.DonHangId && k.TrangThai == 0);

            // Xác định thời điểm giao/hoàn thành & hạn bảo hành 3 ngày (Escrow)
            DateTime completedTime = order.NgayGiaoHang ?? order.NgayCapNhat ?? order.NgayDat;
            DateTime warrantyExpiry = completedTime.AddDays(3);
            bool isWarrantyExpired = DateTime.Now >= warrantyExpiry;

            if (hasActiveDispute)
            {
                // CÓ TRANH CHẤP / ĐỔI TRẢ: TẠM GIỮ ĐÓNG BĂNG KÝ QUỸ
                order.TrangThaiQuyetToan = "TamGiuTranhChap";
                order.SoTienQuyetToan = netPayout;
                order.NgayQuyetToan = null;
            }
            else if (!isQr)
            {
                // ĐƠN COD: Khách đã trả tiền mặt trực tiếp cho Shop.
                // Sàn cấn trừ hoa hồng COD NGAY VÀO VÍ của Shop (số dư ví sẽ bị âm nếu ban đầu chưa có tiền).
                order.TrangThaiQuyetToan = "DaQuyetToan";
                order.NgayQuyetToan = DateTime.Now;
                order.SoTienQuyetToan = netPayout;

                wallet.SoDuKhaDung -= comm;
                wallet.NgayCapNhat = DateTime.Now;

                string transNote = $"Đơn COD #{order.DonHangId}: Khách trả tiền mặt {gmv:N0}đ Shop tự giữ (tiền sách {tienHang:N0}đ, ship {order.PhiVanChuyen:N0}đ). Sàn cấn trừ hoa hồng {commissionPercent}% (-{comm:N0}đ) vào số dư ví";

                var existingTransList = await _context.LichSuGiaoDichs
                    .Where(l => l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId && l.LoaiGiaoDich == "TienVeDonHang")
                    .ToListAsync();

                if (!existingTransList.Any())
                {
                    var newTrans = new LichSuGiaoDich
                    {
                        CuaHangId = order.CuaHangId,
                        LoaiGiaoDich = "TienVeDonHang",
                        SoTien = -comm,
                        SoDuSauGiaoDich = wallet.SoDuKhaDung,
                        DonHangId = order.DonHangId,
                        TrangThai = "ThanhCong",
                        ThongTinNganHang = null,
                        GhiChu = transNote,
                        NgayTao = completedTime
                    };
                    _context.LichSuGiaoDichs.Add(newTrans);
                }
                else
                {
                    var existingTrans = existingTransList.First();
                    existingTrans.SoTien = -comm;
                    existingTrans.TrangThai = "ThanhCong";
                    existingTrans.SoDuSauGiaoDich = wallet.SoDuKhaDung;
                    existingTrans.GhiChu = transNote;

                    if (existingTransList.Count > 1)
                    {
                        _context.LichSuGiaoDichs.RemoveRange(existingTransList.Skip(1));
                    }
                }

                // Thông báo cho chủ Shop
                var shop = await _context.CuaHangs.FindAsync(order.CuaHangId);
                if (shop != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = shop.NguoiBanId,
                        TieuDe = $"Ví tiền Shop: Cấn trừ -{comm:N0}đ hoa hồng COD đơn #{order.DonHangId}",
                        NoiDung = $"Đơn hàng COD #{order.DonHangId} đã hoàn tất giao hàng. Tiền mặt {gmv:N0}đ do Shop tự giữ trực tiếp. Sàn đã cấn trừ khoản phí hoa hồng {commissionPercent}% (-{comm:N0}đ) vào số dư ví của Shop.",
                        LoaiThongBao = "QuyetToan",
                        MaThamChieu = order.DonHangId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                await _context.SaveChangesAsync();
                await RecalculateShopWalletAsync(order.CuaHangId);
                return true;
            }
            else
            {
                // ĐƠN QR (Thanh toán online chuyển khoản VietQR):
                // Áp dụng chu kỳ ký quỹ: Khi đơn thành công, ghi nhận vào Số Dư Đóng Băng (SoDuDangCho) trong 3 ngày bảo hành.
                // Hết 3 ngày không khiếu nại mới chuyển sang Số Dư Khả Dụng (SoDuKhaDung) cho phép rút tiền.
                if (!isWarrantyExpired)
                {
                    order.TrangThaiQuyetToan = "DangChoBaoHanh";
                    order.NgayQuyetToan = null;
                    order.SoTienQuyetToan = netPayout;

                    wallet.SoDuDangCho += netPayout; // Cộng vào Số Dư Đóng Băng
                    wallet.NgayCapNhat = DateTime.Now;

                    string transNote = $"Tiền về đơn QR #{order.DonHangId}: Sàn giữ hộ {gmv:N0}đ (tiền sách {tienHang:N0}đ + ship {order.PhiVanChuyen:N0}đ) - Phí sàn {commissionPercent}%: -{comm:N0}đ ➔ Đang giữ đóng băng bảo hành 3 ngày (+{netPayout:N0}đ)";

                    var existingTransList = await _context.LichSuGiaoDichs
                        .Where(l => l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId && l.LoaiGiaoDich == "TienVeDonHang")
                        .ToListAsync();

                    if (!existingTransList.Any())
                    {
                        var newTrans = new LichSuGiaoDich
                        {
                            CuaHangId = order.CuaHangId,
                            LoaiGiaoDich = "TienVeDonHang",
                            SoTien = netPayout,
                            SoDuSauGiaoDich = wallet.SoDuKhaDung,
                            SoDuDongBang = wallet.SoDuDangCho,
                            DonHangId = order.DonHangId,
                            TrangThai = "DangChoBaoHanh",
                            ThongTinNganHang = null,
                            GhiChu = transNote,
                            NgayTao = completedTime
                        };
                        _context.LichSuGiaoDichs.Add(newTrans);
                    }
                    else
                    {
                        var existingTrans = existingTransList.First();
                        existingTrans.SoTien = netPayout;
                        existingTrans.TrangThai = "DangChoBaoHanh";
                        existingTrans.SoDuSauGiaoDich = wallet.SoDuKhaDung;
                        existingTrans.SoDuDongBang = wallet.SoDuDangCho;
                        existingTrans.GhiChu = transNote;

                        if (existingTransList.Count > 1)
                        {
                            _context.LichSuGiaoDichs.RemoveRange(existingTransList.Skip(1));
                        }
                    }

                    // Thông báo cho chủ Shop
                    var shop = await _context.CuaHangs.FindAsync(order.CuaHangId);
                    if (shop != null)
                    {
                        string tbTieuDe = $"Ví tiền Shop: Tiền về đơn QR #{order.DonHangId} (Đang giữ đóng băng 3 ngày: +{netPayout:N0}đ)";
                        string tbNoiDung = $"Đơn hàng QR #{order.DonHangId} đã hoàn tất giao hàng. Sàn giữ hộ {gmv:N0}đ (tiền sách {tienHang:N0}đ + ship {order.PhiVanChuyen:N0}đ), đã trừ phí hoa hồng sàn {commissionPercent}% (-{comm:N0}đ) ➔ Khoản thực nhận +{netPayout:N0}đ đang được ghi nhận vào Số Dư Đóng Băng bảo hành 3 ngày. Sau 3 ngày không phát sinh khiếu nại, tiền sẽ tự động chuyển vào Số Dư Khả Dụng để rút.";

                        _context.ThongBaos.Add(new ThongBao
                        {
                            NguoiDungId = shop.NguoiBanId,
                            TieuDe = tbTieuDe,
                            NoiDung = tbNoiDung,
                            LoaiThongBao = "QuyetToan",
                            MaThamChieu = order.DonHangId,
                            DaDoc = false,
                            NgayTao = DateTime.Now
                        });
                    }
                }
                else
                {
                    // ĐÃ QUA 3 NGÀY BẢO HÀNH: Giải phóng trực tiếp vào Số Dư Khả Dụng
                    order.TrangThaiQuyetToan = "DaQuyetToan";
                    order.NgayQuyetToan = DateTime.Now;
                    order.SoTienQuyetToan = netPayout;

                    wallet.SoDuKhaDung += netPayout;
                    wallet.TongDoanhThu += netPayout;
                    wallet.NgayCapNhat = DateTime.Now;

                    string transNote = $"Tiền về đơn QR #{order.DonHangId}: Sàn giữ hộ {gmv:N0}đ (tiền sách {tienHang:N0}đ + ship {order.PhiVanChuyen:N0}đ) - Phí sàn {commissionPercent}%: -{comm:N0}đ ➔ Đã hết hạn bảo hành 3 ngày, cộng vào số dư khả dụng: +{netPayout:N0}đ";

                    var existingTransList = await _context.LichSuGiaoDichs
                        .Where(l => l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId && l.LoaiGiaoDich == "TienVeDonHang")
                        .ToListAsync();

                    if (!existingTransList.Any())
                    {
                        var newTrans = new LichSuGiaoDich
                        {
                            CuaHangId = order.CuaHangId,
                            LoaiGiaoDich = "TienVeDonHang",
                            SoTien = netPayout,
                            SoDuSauGiaoDich = wallet.SoDuKhaDung,
                            SoDuDongBang = wallet.SoDuDangCho,
                            DonHangId = order.DonHangId,
                            TrangThai = "ThanhCong",
                            ThongTinNganHang = null,
                            GhiChu = transNote,
                            NgayTao = completedTime
                        };
                        _context.LichSuGiaoDichs.Add(newTrans);
                    }
                    else
                    {
                        var existingTrans = existingTransList.First();
                        existingTrans.SoTien = netPayout;
                        existingTrans.TrangThai = "ThanhCong";
                        existingTrans.SoDuSauGiaoDich = wallet.SoDuKhaDung;
                        existingTrans.SoDuDongBang = wallet.SoDuDangCho;
                        existingTrans.GhiChu = transNote;

                        if (existingTransList.Count > 1)
                        {
                            _context.LichSuGiaoDichs.RemoveRange(existingTransList.Skip(1));
                        }
                    }

                    // Thông báo cho chủ Shop
                    var shop = await _context.CuaHangs.FindAsync(order.CuaHangId);
                    if (shop != null)
                    {
                        string tbTieuDe = $"Ví tiền Shop: Tiền về đơn QR #{order.DonHangId} (+{netPayout:N0}đ)";
                        string tbNoiDung = $"Đơn hàng QR #{order.DonHangId} đã hoàn tất giao hàng. Sàn đã chuyển cộng +{netPayout:N0}đ (tiền sách {tienHang:N0}đ + ship {order.PhiVanChuyen:N0}đ trừ phí sàn {commissionPercent}%: {comm:N0}đ) vào số dư khả dụng của bạn.";

                        _context.ThongBaos.Add(new ThongBao
                        {
                            NguoiDungId = shop.NguoiBanId,
                            TieuDe = tbTieuDe,
                            NoiDung = tbNoiDung,
                            LoaiThongBao = "QuyetToan",
                            MaThamChieu = order.DonHangId,
                            DaDoc = false,
                            NgayTao = DateTime.Now
                        });
                    }
                }
            }

            await _context.SaveChangesAsync();
            return true;
        }

        public async Task<int> ProcessEscrowMaturityAsync(int shopId)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var wallet = await GetOrCreateWalletAsync(shopId);
                var now = DateTime.Now;
                decimal commissionPercent = await GetCurrentCommissionRateAsync();

                // Lấy danh sách các đơn đang ở trạng thái DangChoBaoHanh
                var escrowOrders = await _context.DonHangs
                    .Where(d => d.CuaHangId == shopId && d.TrangThaiQuyetToan == "DangChoBaoHanh")
                    .ToListAsync();

                if (!escrowOrders.Any()) return 0;

                int releasedCount = 0;
                decimal releasedAmount = 0;

                foreach (var order in escrowOrders)
                {
                    // Đơn đã hủy thì loại bỏ khỏi Ký quỹ
                    if (order.TrangThaiDonHang == "DaHuy")
                    {
                        order.TrangThaiQuyetToan = "DaHuy";
                        order.SoTienQuyetToan = 0;
                        continue;
                    }

                    // Kiểm tra xem đơn có đang bị khiếu nại hoặc đổi trả không
                    bool hasActiveDispute = await _context.DoiTras.AnyAsync(d => d.DonHangId == order.DonHangId && d.TrangThai != "TuChoi" && d.TrangThai != "Huy")
                        || await _context.LienHes.AnyAsync(k => k.DonHangId == order.DonHangId && k.TrangThai == 0);
                    if (hasActiveDispute)
                    {
                        order.TrangThaiQuyetToan = "TamGiuTranhChap";
                        continue;
                    }

                    var completedTime = order.NgayGiaoHang ?? order.NgayCapNhat ?? order.NgayDat;
                    var expiry = completedTime.AddDays(3);

                    if (now >= expiry)
                    {
                        // Đã đủ 3 ngày không khiếu nại -> Giải phóng ký quỹ
                        decimal gmv = order.TongTien > 0 ? order.TongTien : (order.TienHang > 0 ? order.TienHang + order.PhiVanChuyen - order.TienGiam : 0);
                        decimal tienHang = Math.Max(0, gmv - order.PhiVanChuyen);
                        if (tienHang <= 0 && order.TienHang > 0) tienHang = order.TienHang;

                        bool isQr = IsQrPaymentMethod(order.PhuongThucThanhToan);
                        decimal commRate = order.TyLeHoaHong ?? commissionPercent;
                        order.TyLeHoaHong = commRate;
                        decimal comm = order.TienHoaHong ?? Math.Round(tienHang * commRate / 100m, 0);
                        order.TienHoaHong = comm;
                        decimal netPayout = isQr ? Math.Max(0, gmv - comm) : Math.Max(0, tienHang - comm);

                        order.SoTienQuyetToan = netPayout;
                        order.TrangThaiQuyetToan = "DaQuyetToan";
                        order.NgayQuyetToan = now;

                        var trans = await _context.LichSuGiaoDichs
                            .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == order.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");

                        if (isQr)
                        {
                            // ĐƠN QR: Sàn giải ngân vào Số Dư Khả Dụng
                            wallet.SoDuKhaDung += netPayout;
                            wallet.TongDoanhThu += netPayout;
                            if (wallet.SoDuDangCho >= netPayout)
                            {
                                wallet.SoDuDangCho -= netPayout;
                            }
                            else
                            {
                                wallet.SoDuDangCho = 0;
                            }

                            releasedAmount += netPayout;
                            releasedCount++;

                            if (trans != null)
                            {
                                trans.SoTien = netPayout;
                                trans.TrangThai = "ThanhCong";
                                trans.SoDuSauGiaoDich = wallet.SoDuKhaDung;
                                trans.GhiChu = $"Tiền về đơn QR #{order.DonHangId} (Khách trả {gmv:N0}đ - Phí sàn {commRate}%: {comm:N0}đ ➔ Thực nhận: {netPayout:N0}đ [gồm {tienHang:N0}đ tiền hàng + {order.PhiVanChuyen:N0}đ phí ship trả shop tự giao] - Đã giải phóng ký quỹ 3 ngày)";
                            }
                        }
                        else
                        {
                            // ĐƠN COD: Shop tự giữ tiền mặt! TUYỆT ĐỐI KHÔNG CỘNG netPayout VÀO VÍ!
                            // Sàn cấn trừ hoa hồng COD vào ví:
                            wallet.SoDuKhaDung -= comm;
                            releasedCount++;

                            if (trans != null)
                            {
                                trans.SoTien = -comm;
                                trans.TrangThai = "ThanhCong";
                                trans.SoDuSauGiaoDich = wallet.SoDuKhaDung;
                                trans.GhiChu = $"Đơn COD #{order.DonHangId}: Hết hạn bảo hành 3 ngày. Shop giữ tiền mặt {gmv:N0}đ (tiền hàng {tienHang:N0}đ, ship {order.PhiVanChuyen:N0}đ). Sàn cấn trừ hoa hồng {commRate}% (-{comm:N0}đ) vào ví";
                            }
                        }
                    }
                }

                if (releasedCount > 0)
                {
                    wallet.NgayCapNhat = now;

                    var shop = await _context.CuaHangs.FindAsync(shopId);
                    if (shop != null)
                    {
                        _context.ThongBaos.Add(new ThongBao
                        {
                            NguoiDungId = shop.NguoiBanId,
                            TieuDe = $"Giải phóng ký quỹ bảo hành {releasedCount} đơn (+{releasedAmount:N0}đ)",
                            NoiDung = $"Hệ thống đã tự động giải phóng ký quỹ của {releasedCount} đơn hàng qua 3 ngày bảo hành vào Số Dư Khả Dụng ({releasedAmount:N0}đ). Bạn có thể rút tiền ngay.",
                            LoaiThongBao = "QuyetToan",
                            DaDoc = false,
                            NgayTao = now
                        });
                    }
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return releasedCount;
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }

        public async Task<(bool Success, string Message)> InstantReleaseOrderEscrowAsync(int shopId, int orderId)
        {
            var order = await _context.DonHangs.FirstOrDefaultAsync(d => d.DonHangId == orderId && d.CuaHangId == shopId);
            if (order == null)
            {
                return (false, "Không tìm thấy đơn hàng trên hệ thống.");
            }

            if (order.TrangThaiDonHang == "DaHuy")
            {
                return (false, $"Đơn hàng #{orderId} đã bị hủy, không thể đối soát/quyết toán.");
            }

            if (order.TrangThaiDonHang != "HoanThanh" && order.TrangThaiDonHang != "DaGiao")
            {
                return (false, $"Đơn hàng #{orderId} chưa hoàn tất giao hàng (đang ở trạng thái '{order.TrangThaiDonHang}'), chưa thể đối soát.");
            }

            if (order.TrangThaiQuyetToan == "DaQuyetToan")
            {
                var compTime = order.NgayGiaoHang ?? order.NgayCapNhat ?? order.NgayDat;
                if (compTime.AddDays(3) > DateTime.Now)
                {
                    // Đơn đã quyết toán hoa hồng (ví dụ đơn COD) nhưng vẫn đang trong thời hạn bảo hành 3 ngày
                    // Khi bấm đối soát sớm, kết thúc bảo hành sớm:
                    order.NgayGiaoHang = DateTime.Now.AddDays(-4);
                    var existingCodTrans = await _context.LichSuGiaoDichs
                        .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == order.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");
                    if (existingCodTrans != null && !(existingCodTrans.GhiChu ?? "").Contains("đối soát sớm"))
                    {
                        existingCodTrans.GhiChu = (existingCodTrans.GhiChu ?? "") + " - Xác nhận đối soát sớm";
                    }
                    await _context.SaveChangesAsync();
                    return (true, $"Đơn hàng #{orderId} đã được kết thúc thời hạn bảo hành và đối soát sớm thành công!");
                }
                return (false, $"Đơn hàng #{orderId} đã được quyết toán vào Số Dư Khả Dụng trước đó.");
            }

            bool hasActiveDispute = await _context.DoiTras.AnyAsync(d => d.DonHangId == orderId && d.TrangThai != "TuChoi" && d.TrangThai != "Huy")
                || await _context.LienHes.AnyAsync(k => k.DonHangId == orderId && k.TrangThai == 0);
            if (hasActiveDispute)
            {
                return (false, $"Đơn hàng #{orderId} đang có khiếu nại hoặc yêu cầu đổi trả đang xử lý, tạm giữ ký quỹ không thể đối soát sớm!");
            }

            var wallet = await GetOrCreateWalletAsync(shopId);
            decimal commissionPercent = await GetCurrentCommissionRateAsync();

            decimal gmv = order.TongTien > 0 ? order.TongTien : (order.TienHang > 0 ? order.TienHang + order.PhiVanChuyen - order.TienGiam : 0);
            decimal tienHang = Math.Max(0, gmv - order.PhiVanChuyen);
            if (tienHang <= 0 && order.TienHang > 0) tienHang = order.TienHang;

            decimal commPercent = order.TyLeHoaHong ?? commissionPercent;
            decimal comm = order.TienHoaHong ?? Math.Round(tienHang * commPercent / 100m, 0);

            bool isQrEarly = IsQrPaymentMethod(order.PhuongThucThanhToan);
            decimal netPayout = isQrEarly ? Math.Max(0, gmv - comm) : Math.Max(0, tienHang - comm);

            order.TyLeHoaHong = commPercent;
            order.TienHoaHong = comm;
            order.SoTienQuyetToan = netPayout;
            order.TrangThaiQuyetToan = "DaQuyetToan";
            order.NgayQuyetToan = DateTime.Now;

            decimal transAmount = isQrEarly ? netPayout : -comm;
            string releaseEarlyNote = !isQrEarly
                ? $"Khách trả tiền mặt COD đơn #{order.DonHangId}: Shop giữ tiền mặt {gmv:N0}đ (tiền hàng {tienHang:N0}đ, ship {order.PhiVanChuyen:N0}đ). Sàn cấn trừ hoa hồng {commPercent}% (-{comm:N0}đ) vào số dư ví - Xác nhận đối soát sớm"
                : $"Tiền về đơn QR #{order.DonHangId} (Khách trả {gmv:N0}đ - Phí sàn {commPercent}%: {comm:N0}đ ➔ Sàn ghi nhận vào số dư ví: {netPayout:N0}đ [gồm {tienHang:N0}đ tiền hàng + {order.PhiVanChuyen:N0}đ phí ship trả shop tự giao] - Xác nhận đối soát sớm)";

            // Cập nhật hoặc tạo giao dịch
            var trans = await _context.LichSuGiaoDichs
                .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == order.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");
            if (trans != null)
            {
                trans.SoTien = transAmount;
                trans.TrangThai = "ThanhCong";
                trans.GhiChu = releaseEarlyNote;
            }
            else
            {
                trans = new LichSuGiaoDich
                {
                    CuaHangId = shopId,
                    LoaiGiaoDich = "TienVeDonHang",
                    SoTien = transAmount,
                    SoDuSauGiaoDich = 0,
                    DonHangId = order.DonHangId,
                    TrangThai = "ThanhCong",
                    ThongTinNganHang = null,
                    GhiChu = releaseEarlyNote,
                    NgayTao = DateTime.Now
                };
                _context.LichSuGiaoDichs.Add(trans);
            }

            await _context.SaveChangesAsync();

            // Tính toán lại số dư và lịch sử giao dịch toàn diện
            await RecalculateShopWalletAsync(shopId);

            return (true, $"Đã xác nhận đối soát sớm đơn #{orderId} thành công!");
        }

        public async Task RecalculateShopWalletAsync(int shopId)
        {
            var wallet = await GetOrCreateWalletAsync(shopId);
            decimal commissionPercent = await GetCurrentCommissionRateAsync();

            var allOrders = await _context.DonHangs
                .Where(d => d.CuaHangId == shopId)
                .ToListAsync();

            decimal totalPendingEscrow = 0;
            decimal totalQrSettled = 0;
            decimal totalCodSettled = 0;
            decimal totalCodCommission = 0;
            var inEscrowQrReturnOrderIds = new HashSet<int>();
            var now = DateTime.Now;

            foreach (var o in allOrders)
            {
                // Đảm bảo không bao giờ bị nhân đôi giao dịch cho cùng một đơn hàng
                var dupTienVe = await _context.LichSuGiaoDichs
                    .Where(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && l.LoaiGiaoDich == "TienVeDonHang")
                    .OrderBy(l => l.GiaoDichId)
                    .ToListAsync();
                if (dupTienVe.Count > 1)
                {
                    _context.LichSuGiaoDichs.RemoveRange(dupTienVe.Skip(1));
                    await _context.SaveChangesAsync();
                }

                decimal gmv = o.TongTien > 0 ? o.TongTien : (o.TienHang > 0 ? o.TienHang + o.PhiVanChuyen - o.TienGiam : 0);
                decimal tienHang = Math.Max(0, gmv - o.PhiVanChuyen);
                if (tienHang <= 0 && o.TienHang > 0) tienHang = o.TienHang;

                bool isQr = IsQrPaymentMethod(o.PhuongThucThanhToan);

                // BẢO LƯU TỶ LỆ HOA HỒNG & SỐ TIỀN HOA HỒNG TỪNG ĐƠN (Snapshot):
                // Tuyệt đối không hồi tố thay đổi số liệu các đơn hàng trong quá khứ khi Admin đổi tỷ lệ hoa hồng
                decimal orderCommRate = o.TyLeHoaHong ?? commissionPercent;
                if (!o.TyLeHoaHong.HasValue) o.TyLeHoaHong = orderCommRate;

                decimal comm = o.TienHoaHong ?? Math.Round(tienHang * orderCommRate / 100m, 0);
                if (!o.TienHoaHong.HasValue) o.TienHoaHong = comm;

                // LOGIC MỚI: Đơn QR khách trả sàn đã gồm tiền ship, sàn trả lại ship cho shop tự giao: Thực nhận = gmv - comm
                // Đơn COD: shop cầm tiền mặt và tự trả ship: Thực nhận = tienHang - comm
                decimal net = isQr ? Math.Max(0, gmv - comm) : Math.Max(0, tienHang - comm);

                // CRITICAL FIX: Đơn hàng chỉ kích hoạt Ký quỹ Escrow và tính quyết toán khi ĐÃ GIAO / HOÀN THÀNH.
                // Đơn đã hủy (DaHuy):
                if (o.TrangThaiDonHang == "DaHuy")
                {
                    o.TrangThaiQuyetToan = "DaHuy";
                    o.SoTienQuyetToan = 0;
                    var cancelTrans = await _context.LichSuGiaoDichs
                        .Where(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && l.LoaiGiaoDich == "TienVeDonHang")
                        .ToListAsync();
                    foreach (var ct in cancelTrans)
                    {
                        ct.TrangThai = "DaHuy";
                    }
                    continue;
                }

                // Đơn đã đổi trả hoàn tất (DaDoiTra):
                if (o.TrangThaiDonHang == "DaDoiTra")
                {
                    o.TrangThaiQuyetToan = "DaHuy";
                    o.SoTienQuyetToan = 0;
                    if (isQr)
                    {
                        var qrTrans = await _context.LichSuGiaoDichs
                            .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");
                        var refundQrTrans = await _context.LichSuGiaoDichs
                            .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && (l.LoaiGiaoDich == "ThuHoiTienHangQR" || l.LoaiGiaoDich == "HoanTienDonHangQR"));

                        bool hasEarlyReleaseReturn = await _context.LichSuGiaoDichs.AnyAsync(l =>
                            l.CuaHangId == shopId && l.DonHangId == o.DonHangId && l.GhiChu != null &&
                            (l.GhiChu.Contains("đối soát sớm") || l.GhiChu.Contains("sớm") || l.GhiChu.Contains("giải phóng")));

                        bool wasSettledIntoAvailable = o.NgayQuyetToan.HasValue
                            || hasEarlyReleaseReturn
                            || (refundQrTrans?.GhiChu != null && refundQrTrans.GhiChu.Contains("Số Dư Khả Dụng"));

                        if (wasSettledIntoAvailable)
                        {
                            // ĐƠN QR ĐÃ HẾT HẠN 3 NGÀY (ĐÃ GIẢI NGÂN KHẢ DỤNG TRƯỚC KHI HOÀN):
                            // Giao dịch ban đầu giữ ThanhCong (+net vào Khả dụng), và thu hồi trừ vào Số Dư Khả Dụng (-net).
                            totalQrSettled += net;

                            if (qrTrans != null)
                            {
                                qrTrans.TrangThai = "ThanhCong";
                                qrTrans.SoTien = net;
                                qrTrans.GhiChu = $"Tiền về đơn QR #{o.DonHangId}: Sàn giữ hộ {gmv:N0}đ (tiền sách {tienHang:N0}đ + ship {o.PhiVanChuyen:N0}đ) - Phí sàn {orderCommRate}%: -{comm:N0}đ ➔ Thực nhận: +{net:N0}đ";
                            }

                            if (refundQrTrans == null && net > 0)
                            {
                                _context.LichSuGiaoDichs.Add(new LichSuGiaoDich
                                {
                                    CuaHangId = shopId,
                                    LoaiGiaoDich = "ThuHoiTienHangQR",
                                    SoTien = -net,
                                    SoDuSauGiaoDich = 0,
                                    DonHangId = o.DonHangId,
                                    TrangThai = "ThanhCong",
                                    ThongTinNganHang = null,
                                    GhiChu = $"Thu hồi tiền thanh toán QR ban đầu đơn #{o.DonHangId} từ Số Dư Khả Dụng (-{net:N0}đ gồm tiền sách {tienHang:N0}đ + ship {o.PhiVanChuyen:N0}đ trừ hoa hồng {comm:N0}đ mà Sàn đã cộng ví cho Shop): Sàn tự chuyển khoản hoàn trả cho người mua",
                                    NgayTao = o.NgayCapNhat ?? DateTime.Now
                                });
                            }
                        }
                        else
                        {
                            // ĐƠN QR HOÀN TRONG HẠN BẢO HÀNH 3 NGÀY (TIỀN ĐANG Ở SỐ DƯ ĐÓNG BĂNG):
                            // Giao dịch ban đầu giữ nguyên DangChoBaoHanh (+net vào Số Dư Đóng Băng),
                            // và bút toán ThuHoiTienHangQR (-net) phải trừ trực tiếp vào Số Dư Đóng Băng!
                            if (qrTrans != null)
                            {
                                inEscrowQrReturnOrderIds.Add(o.DonHangId);
                                qrTrans.TrangThai = "DangChoBaoHanh";
                                qrTrans.SoTien = net;
                                qrTrans.GhiChu = $"Tiền về đơn QR #{o.DonHangId}: Sàn giữ hộ {gmv:N0}đ (tiền sách {tienHang:N0}đ + ship {o.PhiVanChuyen:N0}đ) - Phí sàn {orderCommRate}%: -{comm:N0}đ ➔ Đang giữ đóng băng bảo hành 3 ngày (+{net:N0}đ)";
                            }

                            string frozenRefundNote = $"Thu hồi tiền thanh toán QR ban đầu đơn #{o.DonHangId} từ Số Dư Đóng Băng (-{net:N0}đ gồm tiền sách {tienHang:N0}đ + ship {o.PhiVanChuyen:N0}đ đã trừ hoa hồng {comm:N0}đ; đơn hoàn trong hạn 3 ngày nên trừ vào ký quỹ đóng băng và miễn thu hoa hồng)";
                            if (refundQrTrans != null)
                            {
                                refundQrTrans.ThongTinNganHang = "Thu hồi từ Số Dư Đóng Băng (3 ngày)";
                                refundQrTrans.GhiChu = frozenRefundNote;
                            }
                            else if (qrTrans != null && net > 0)
                            {
                                _context.LichSuGiaoDichs.Add(new LichSuGiaoDich
                                {
                                    CuaHangId = shopId,
                                    LoaiGiaoDich = "ThuHoiTienHangQR",
                                    SoTien = -net,
                                    SoDuSauGiaoDich = 0,
                                    DonHangId = o.DonHangId,
                                    TrangThai = "ThanhCong",
                                    ThongTinNganHang = "Thu hồi từ Số Dư Đóng Băng (3 ngày)",
                                    GhiChu = frozenRefundNote,
                                    NgayTao = o.NgayCapNhat ?? DateTime.Now
                                });
                            }
                        }
                    }
                    else
                    {
                        // ĐƠN COD: Ban đầu đã cấn trừ hoa hồng (-comm).
                        // Giao dịch ban đầu GIỮ NGUYÊN là ThanhCong (-comm) để phản ánh đúng lịch sử số dư ban đầu bị âm.
                        totalCodCommission += comm;

                        var codTrans = await _context.LichSuGiaoDichs
                            .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");
                        if (codTrans != null)
                        {
                            codTrans.TrangThai = "ThanhCong";
                            codTrans.SoTien = -comm;
                            codTrans.GhiChu = $"Đơn COD #{o.DonHangId}: Khách trả tiền mặt {gmv:N0}đ Shop tự giữ (tiền sách {tienHang:N0}đ, ship {o.PhiVanChuyen:N0}đ). Sàn cấn trừ hoa hồng {orderCommRate}% (-{comm:N0}đ) vào số dư ví";
                        }

                        // Đảm bảo có bút toán HoanHoaHongCOD (+comm) để cộng lại hoa hồng đã trừ
                        var refundCommTrans = await _context.LichSuGiaoDichs
                            .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && (l.LoaiGiaoDich == "HoanHoaHongCOD" || l.LoaiGiaoDich == "HoanPhiHoaHong"));
                        if (refundCommTrans == null && comm > 0)
                        {
                            _context.LichSuGiaoDichs.Add(new LichSuGiaoDich
                            {
                                CuaHangId = shopId,
                                LoaiGiaoDich = "HoanHoaHongCOD",
                                SoTien = comm,
                                SoDuSauGiaoDich = 0,
                                DonHangId = o.DonHangId,
                                TrangThai = "ThanhCong",
                                ThongTinNganHang = null,
                                GhiChu = $"Hoàn lại phí hoa hồng sàn (+{comm:N0}đ) cho đơn COD #{o.DonHangId} do đơn hàng đã hoàn trả thành công (Sàn miễn thu hoa hồng)",
                                NgayTao = o.NgayCapNhat ?? DateTime.Now
                            });
                        }
                    }
                    continue;
                }

                bool isCompleted = (o.TrangThaiDonHang == "HoanThanh" || o.TrangThaiDonHang == "DaGiao" || o.TrangThaiDonHang == "YeuCauDoiTra");
                o.SoTienQuyetToan = net;

                if (!isCompleted)
                {
                    // Đơn chưa giao/hoàn tất (ChoXacNhan, DaXacNhan, DangChuanBi, DangGiao):
                    // Sàn giữ tiền tạm thời, CHƯA kích hoạt Escrow 3 ngày và CHƯA ghi nhận doanh thu vào ví Seller.
                    o.TrangThaiQuyetToan = "ChuaQuyetToan";
                    continue;
                }

                // Với đơn COD (không phải QR) mà đã hoàn thành (HoanThanh / DaGiao):
                // Khách đã trả tiền mặt trực tiếp cho Shop, Sàn cấn trừ hoa hồng ngay vào ví (số dư ví sẽ bị âm nếu chưa có tiền)!
                if (!isQr && (o.TrangThaiDonHang == "HoanThanh" || o.TrangThaiDonHang == "DaGiao"))
                {
                    o.TrangThaiQuyetToan = "DaQuyetToan";
                    var completedTimeCod = o.NgayGiaoHang ?? o.NgayCapNhat ?? o.NgayDat;
                    if (o.NgayQuyetToan == null) o.NgayQuyetToan = completedTimeCod;
                    totalCodSettled += net;
                    totalCodCommission += comm;

                    var codT = await _context.LichSuGiaoDichs
                        .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");

                    string codNote = $"Đơn COD #{o.DonHangId}: Khách trả tiền mặt {gmv:N0}đ Shop tự giữ (tiền sách {tienHang:N0}đ, ship {o.PhiVanChuyen:N0}đ). Sàn cấn trừ hoa hồng {orderCommRate}% (-{comm:N0}đ) vào số dư ví";

                    if (codT != null)
                    {
                        codT.TrangThai = "ThanhCong";
                        codT.SoTien = -comm;
                        codT.GhiChu = codNote;
                    }
                    else
                    {
                        codT = new LichSuGiaoDich
                        {
                            CuaHangId = shopId,
                            LoaiGiaoDich = "TienVeDonHang",
                            SoTien = -comm,
                            SoDuSauGiaoDich = 0,
                            DonHangId = o.DonHangId,
                            TrangThai = "ThanhCong",
                            ThongTinNganHang = null,
                            GhiChu = codNote,
                            NgayTao = completedTimeCod
                        };
                        _context.LichSuGiaoDichs.Add(codT);
                    }
                    continue;
                }

                // Kiểm tra tranh chấp / đổi trả / khiếu nại đang xử lý (đơn QR)
                bool hasActiveDispute = o.TrangThaiDonHang == "YeuCauDoiTra"
                    || await _context.DoiTras.AnyAsync(d => d.DonHangId == o.DonHangId && d.TrangThai != "TuChoi" && d.TrangThai != "Huy" && d.TrangThai != "HoanTat")
                    || await _context.LienHes.AnyAsync(k => k.DonHangId == o.DonHangId && k.TrangThai == 0);

                var completedTime = o.NgayGiaoHang ?? o.NgayCapNhat ?? o.NgayDat;
                var expiry = completedTime.AddDays(3);

                // Kiểm tra xem đơn này có được Shop/Admin chủ động xác nhận đối soát sớm hay không
                var hasEarlyRelease = await _context.LichSuGiaoDichs.AnyAsync(l =>
                    l.CuaHangId == shopId &&
                    l.DonHangId == o.DonHangId &&
                    l.GhiChu != null &&
                    (l.GhiChu.Contains("đối soát sớm") || l.GhiChu.Contains("sớm") || l.GhiChu.Contains("giải phóng")));

                bool isAlreadySettled = o.TrangThaiQuyetToan == "DaQuyetToan";
                bool isOver3Days = now >= expiry || (now.Date - completedTime.Date).TotalDays >= 3;

                if (hasActiveDispute)
                {
                    // CÓ TRANH CHẤP / KHIẾU NẠI: TẠM GIỮ ĐÓNG BĂNG KÝ QUỸ (Không giải phóng vào Số Dư Khả Dụng)
                    o.TrangThaiQuyetToan = "TamGiuTranhChap";
                    o.SoTienQuyetToan = net;
                    if (isQr) totalPendingEscrow += net; // Sàn chỉ giữ ký quỹ tiền đối với đơn thanh toán QR

                    var t = await _context.LichSuGiaoDichs
                        .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");
                    if (t != null)
                    {
                        t.TrangThai = "DangChoBaoHanh";
                        t.SoTien = isQr ? net : -comm;
                        t.GhiChu = isQr
                            ? $"Tiền về đơn QR #{o.DonHangId} (Đang tạm giữ ký quỹ do có khiếu nại / đổi trả đang giải quyết)"
                            : $"Đơn COD #{o.DonHangId}: Phí sàn {orderCommRate}% (-{comm:N0}đ) (Đang tạm giữ cấn trừ do có khiếu nại / đổi trả)";
                    }
                    else if (!isQr)
                    {
                        t = new LichSuGiaoDich
                        {
                            CuaHangId = shopId,
                            LoaiGiaoDich = "TienVeDonHang",
                            SoTien = -comm,
                            SoDuSauGiaoDich = 0,
                            SoDuDongBang = 0,
                            DonHangId = o.DonHangId,
                            TrangThai = "DangChoBaoHanh",
                            ThongTinNganHang = null,
                            GhiChu = $"Đơn COD #{o.DonHangId}: Phí sàn {orderCommRate}% (-{comm:N0}đ) (Đang tạm giữ cấn trừ do có khiếu nại / đổi trả)",
                            NgayTao = completedTime
                        };
                        _context.LichSuGiaoDichs.Add(t);
                    }
                    else
                    {
                        t = new LichSuGiaoDich
                        {
                            CuaHangId = shopId,
                            LoaiGiaoDich = "TienVeDonHang",
                            SoTien = net,
                            SoDuSauGiaoDich = 0,
                            SoDuDongBang = 0,
                            DonHangId = o.DonHangId,
                            TrangThai = "DangChoBaoHanh",
                            ThongTinNganHang = null,
                            GhiChu = $"Tiền về đơn QR #{o.DonHangId} (Đang tạm giữ ký quỹ do có khiếu nại / đổi trả đang giải quyết)",
                            NgayTao = completedTime
                        };
                        _context.LichSuGiaoDichs.Add(t);
                    }
                }
                else
                {
                    // ĐƠN QR (Thanh toán online / chuyển khoản VietQR):
                    // Áp dụng chu kỳ ký quỹ 3 ngày:
                    // Chưa đủ 3 ngày: o.TrangThaiQuyetToan = "DangChoBaoHanh", totalPendingEscrow += net, t.TrangThai = "DangChoBaoHanh"
                    // Đã qua 3 ngày (hoặc có giải phóng sớm): o.TrangThaiQuyetToan = "DaQuyetToan", totalQrSettled += net, t.TrangThai = "ThanhCong"
                    bool isMatured = isOver3Days || hasEarlyRelease;

                    var t = await _context.LichSuGiaoDichs
                        .FirstOrDefaultAsync(l => l.CuaHangId == shopId && l.DonHangId == o.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");

                    if (!isMatured)
                    {
                        // ĐANG TRONG THỜI HẠN 3 NGÀY BẢO HÀNH -> GIỮ ĐÓNG BĂNG KÝ QUỸ
                        o.TrangThaiQuyetToan = "DangChoBaoHanh";
                        o.SoTienQuyetToan = net;
                        o.NgayQuyetToan = null;
                        totalPendingEscrow += net;

                        string notePending = $"Tiền về đơn QR #{o.DonHangId}: Sàn giữ hộ {gmv:N0}đ (tiền sách {tienHang:N0}đ + ship {o.PhiVanChuyen:N0}đ) - Phí sàn {orderCommRate}%: -{comm:N0}đ ➔ Đang giữ đóng băng bảo hành 3 ngày (+{net:N0}đ)";

                        if (t != null)
                        {
                            t.TrangThai = "DangChoBaoHanh";
                            t.SoTien = net;
                            t.GhiChu = notePending;
                        }
                        else
                        {
                            t = new LichSuGiaoDich
                            {
                                CuaHangId = shopId,
                                LoaiGiaoDich = "TienVeDonHang",
                                SoTien = net,
                                SoDuSauGiaoDich = 0,
                                SoDuDongBang = 0,
                                DonHangId = o.DonHangId,
                                TrangThai = "DangChoBaoHanh",
                                ThongTinNganHang = null,
                                GhiChu = notePending,
                                NgayTao = completedTime
                            };
                            _context.LichSuGiaoDichs.Add(t);
                        }
                    }
                    else
                    {
                        // ĐÃ QUA 3 NGÀY BẢO HÀNH (HOẶC ĐƯỢC GIẢI PHÓNG SỚM) -> CỘNG VÀO SỐ DƯ KHẢ DỤNG
                        o.TrangThaiQuyetToan = "DaQuyetToan";
                        o.SoTienQuyetToan = net;
                        if (o.NgayQuyetToan == null) o.NgayQuyetToan = completedTime.AddDays(3);

                        totalQrSettled += net;

                        string noteDone = $"Tiền về đơn QR #{o.DonHangId}: Sàn giữ hộ {gmv:N0}đ (tiền sách {tienHang:N0}đ + ship {o.PhiVanChuyen:N0}đ) - Phí sàn {orderCommRate}%: -{comm:N0}đ ➔ Đã hết hạn bảo hành 3 ngày, cộng vào số dư khả dụng: +{net:N0}đ";

                        if (t != null)
                        {
                            t.TrangThai = "ThanhCong";
                            t.SoTien = net;
                            t.GhiChu = noteDone;
                        }
                        else
                        {
                            t = new LichSuGiaoDich
                            {
                                CuaHangId = shopId,
                                LoaiGiaoDich = "TienVeDonHang",
                                SoTien = net,
                                SoDuSauGiaoDich = 0,
                                SoDuDongBang = 0,
                                DonHangId = o.DonHangId,
                                TrangThai = "ThanhCong",
                                ThongTinNganHang = null,
                                GhiChu = noteDone,
                                NgayTao = completedTime
                            };
                            _context.LichSuGiaoDichs.Add(t);
                        }
                    }
                }
            }

            await _context.SaveChangesAsync();

            // Tính tổng tiền hoa hồng COD được hoàn lại do đơn đổi trả
            var totalCodCommissionRefunds = await _context.LichSuGiaoDichs
                .Where(l => l.CuaHangId == shopId && (l.LoaiGiaoDich == "HoanHoaHongCOD" || l.LoaiGiaoDich == "HoanPhiHoaHong") && l.TrangThai == "ThanhCong")
                .SumAsync(l => (decimal?)l.SoTien) ?? 0;

            // Sàn thanh toán ròng (Doanh thu nhận từ Sàn) = Đơn QR thực nhận trừ Hoa hồng COD cấn trừ tự động + Hoa hồng COD hoàn lại
            decimal netPlatformSettled = totalQrSettled - totalCodCommission + totalCodCommissionRefunds;

            // Tính tổng số tiền đã rút (hoặc đang xử lý rút)
            var totalWithdrawn = await _context.LichSuGiaoDichs
                .Where(l => l.CuaHangId == shopId && l.LoaiGiaoDich == "RutTien" && (l.TrangThai == "ThanhCong" || l.TrangThai == "DangXuLy"))
                .SumAsync(l => (decimal?)Math.Abs(l.SoTien)) ?? 0;

            // Tính tổng số tiền Shop đã nộp qua chuyển khoản thành công (đối soát nộp nợ hoa hồng sàn)
            var totalDeposited = await _context.LichSuGiaoDichs
                .Where(l => l.CuaHangId == shopId && l.LoaiGiaoDich == "NopTien" && l.TrangThai == "ThanhCong")
                .SumAsync(l => (decimal?)l.SoTien) ?? 0;

            // Tính tổng phí vận chuyển hoàn hàng trả lại shipper do Shop chi trả
            var totalReturnShipFees = await _context.LichSuGiaoDichs
                .Where(l => l.CuaHangId == shopId && (l.LoaiGiaoDich == "PhiHoanHang" || l.LoaiGiaoDich == "TruPhiShipperHoanHang") && l.TrangThai == "ThanhCong")
                .SumAsync(l => (decimal?)Math.Abs(l.SoTien)) ?? 0;

            // Tính tổng tiền thu hồi đơn hàng COD khi hoàn trả (do Shop đã cầm tiền mặt từ khách trước đó)
            var totalCodRefunds = await _context.LichSuGiaoDichs
                .Where(l => l.CuaHangId == shopId && (l.LoaiGiaoDich == "ThuHoiTienHangCOD" || l.LoaiGiaoDich == "HoanTienDonHangCOD") && l.TrangThai == "ThanhCong")
                .SumAsync(l => (decimal?)Math.Abs(l.SoTien)) ?? 0;

            // Tính tổng tiền thu hồi đơn hàng QR khi hoàn trả (chỉ trừ vào Số Dư Khả Dụng đối với đơn đã giải ngân; đơn trong hạn 3 ngày trừ trực tiếp vào Số Dư Đóng Băng)
            var totalQrRefunds = await _context.LichSuGiaoDichs
                .Where(l => l.CuaHangId == shopId
                    && (l.LoaiGiaoDich == "ThuHoiTienHangQR" || l.LoaiGiaoDich == "HoanTienDonHangQR")
                    && l.TrangThai == "ThanhCong"
                    && (!l.DonHangId.HasValue || !inEscrowQrReturnOrderIds.Contains(l.DonHangId.Value)))
                .SumAsync(l => (decimal?)Math.Abs(l.SoTien)) ?? 0;

            wallet.SoDuDangCho = totalPendingEscrow;
            // Số dư khả dụng thực tế trên ví (có thể âm nếu nợ hoa hồng COD hoặc bị trừ phí hoàn hàng / thu hồi COD / thu hồi QR)
            wallet.SoDuKhaDung = netPlatformSettled - totalWithdrawn + totalDeposited - totalReturnShipFees - totalCodRefunds - totalQrRefunds;
            wallet.TongDoanhThu = totalQrSettled + totalCodSettled;
            wallet.NgayCapNhat = now;

            // Kiểm tra công nợ nếu âm quá 200.000đ thì gửi thông báo cảnh báo khóa COD cho người bán
            if (wallet.SoDuKhaDung < -200000m)
            {
                var s = await _context.CuaHangs.FindAsync(shopId);
                if (s != null)
                {
                    bool hasRecentAlert = await _context.ThongBaos.AnyAsync(t =>
                        t.NguoiDungId == s.NguoiBanId &&
                        t.LoaiThongBao == "KhoaCOD" &&
                        t.NgayTao >= now.AddDays(-1));
                    if (!hasRecentAlert)
                    {
                        _context.ThongBaos.Add(new ThongBao
                        {
                            NguoiDungId = s.NguoiBanId,
                            TieuDe = "Cảnh báo: Tạm khóa hình thức thanh toán COD do nợ sàn quá 200.000đ",
                            NoiDung = $"Số dư ví của bạn hiện đang âm {Math.Abs(wallet.SoDuKhaDung):N0}đ (vượt hạn mức âm cho phép 200.000đ). Hệ thống đã tạm thời khóa và ẩn hình thức thanh toán khi nhận hàng (COD) đối với gian hàng của bạn. Bạn vui lòng nộp tiền trả nợ sàn hoặc tiếp tục bán hàng qua cổng QR / Chuyển khoản VietQR để doanh thu cấn trừ công nợ về dưới 200.000đ và mở lại COD.",
                            LoaiThongBao = "KhoaCOD",
                            DaDoc = false,
                            NgayTao = now
                        });
                    }
                }
            }

            // Cập nhật lại số dư sau giao dịch cho các bản ghi giao dịch (chuẩn hóa luồng kế toán)
            var transList = await _context.LichSuGiaoDichs
                .Where(l => l.CuaHangId == shopId)
                .OrderBy(l => l.NgayTao)
                .ThenBy(l => l.GiaoDichId)
                .ToListAsync();

            decimal runningBal = 0;
            decimal runningFrozen = 0;
            foreach (var tr in transList)
            {
                if (tr.LoaiGiaoDich == "RutTien")
                {
                    // Lệnh rút tiền đã trừ số dư khả dụng ngay khi tạo yêu cầu
                    runningBal += tr.SoTien; // tr.SoTien là số âm
                }
                else if (tr.LoaiGiaoDich == "NopTien")
                {
                    if (tr.TrangThai == "ThanhCong")
                    {
                        runningBal += tr.SoTien;
                    }
                }
                else if (tr.LoaiGiaoDich == "PhiHoanHang" || tr.LoaiGiaoDich == "TruPhiShipperHoanHang")
                {
                    if (tr.TrangThai == "ThanhCong")
                    {
                        runningBal += tr.SoTien; // tr.SoTien là số âm chi trả phí shipper hoàn hàng
                    }
                }
                else if (tr.LoaiGiaoDich == "ThuHoiTienHangCOD" || tr.LoaiGiaoDich == "HoanTienDonHangCOD")
                {
                    if (tr.TrangThai == "ThanhCong")
                    {
                        runningBal += tr.SoTien; // tr.SoTien là số âm cấn trừ thu hồi
                    }
                }
                else if (tr.LoaiGiaoDich == "ThuHoiTienHangQR" || tr.LoaiGiaoDich == "HoanTienDonHangQR")
                {
                    if (tr.TrangThai == "ThanhCong")
                    {
                        if (tr.DonHangId.HasValue && inEscrowQrReturnOrderIds.Contains(tr.DonHangId.Value))
                        {
                            // Đơn hoàn trong hạn 3 ngày: tiền vẫn đang nằm ở Số Dư Đóng Băng -> trừ vào Số Dư Đóng Băng
                            runningFrozen = Math.Max(0, runningFrozen + tr.SoTien); // tr.SoTien là số âm
                        }
                        else
                        {
                            // Đơn đã hết hạn 3 ngày (đã giải phóng khả dụng) -> trừ vào Số Dư Khả Dụng
                            runningBal += tr.SoTien;
                        }
                    }
                }
                else if (tr.LoaiGiaoDich == "HoanHoaHongCOD" || tr.LoaiGiaoDich == "HoanPhiHoaHong")
                {
                    if (tr.TrangThai == "ThanhCong")
                    {
                        runningBal += tr.SoTien; // tr.SoTien là số DƯƠNG hoàn lại phí hoa hồng sàn đã cấn trừ ban đầu
                    }
                }
                else if (tr.LoaiGiaoDich == "HoanTien")
                {
                    runningBal += tr.SoTien;
                }
                else if (tr.TrangThai == "DangChoBaoHanh" || tr.TrangThai == "TamGiuTranhChap")
                {
                    // Giao dịch tiền về đang trong 3 ngày ký quỹ bảo hành hoặc tạm giữ tranh chấp:
                    // Chưa cộng vào runningBal (khả dụng), mà nằm trong runningFrozen (đóng băng)!
                    if (tr.SoTien > 0)
                    {
                        runningFrozen += tr.SoTien;
                    }
                }
                else if (tr.TrangThai == "ThanhCong")
                {
                    // Đối với TienVeDonHang đã quyết toán thành công:
                    // Đơn QR: tr.SoTien > 0 (sàn giải ngân thực nhận)
                    // Đơn COD: tr.SoTien < 0 (sàn cấn trừ hoa hồng thu COD)
                    runningBal += tr.SoTien;
                }
                tr.SoDuSauGiaoDich = runningBal;
                tr.SoDuDongBang = runningFrozen;
            }

            await _context.SaveChangesAsync();
        }

        public async Task<bool> AddPendingOrderAsync(DonHang order)
        {
            // Đơn mới tạo/chuẩn bị chưa giao tới tay người mua. 
            // Ký quỹ bảo hành 3 ngày sẽ chỉ bắt đầu tính khi đơn hoàn thành giao hàng (CreditOrderPayoutAsync).
            return await Task.FromResult(true);
        }

        public async Task<bool> CancelPendingOrderAsync(DonHang order)
        {
            return await Task.FromResult(true);
        }

        public async Task<(bool Success, string Message, LichSuGiaoDich? Transaction)> RequestPayoutAsync(
            int shopId, decimal amount, string bank, string accountNo, string accountName, string? note)
        {
            if (amount <= 0)
            {
                return (false, "Số tiền rút phải lớn hơn 0 VNĐ", null);
            }

            if (string.IsNullOrWhiteSpace(bank) || string.IsNullOrWhiteSpace(accountNo) || string.IsNullOrWhiteSpace(accountName))
            {
                return (false, "Vui lòng cung cấp đầy đủ thông tin tài khoản ngân hàng nhận tiền", null);
            }

            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var wallet = await _context.ViTienSellers.FirstOrDefaultAsync(w => w.CuaHangId == shopId);
                if (wallet == null)
                {
                    wallet = await GetOrCreateWalletAsync(shopId);
                }

                if (wallet.SoDuKhaDung <= 0)
                {
                    await transaction.RollbackAsync();
                    return (false, $"Số dư khả dụng hiện tại là {wallet.SoDuKhaDung:N0}đ (hoặc gian hàng đang có công nợ hoa hồng COD chưa cấn trừ bù). Bạn không thể tạo yêu cầu rút tiền.", null);
                }

                if (amount < 1000 && amount != wallet.SoDuKhaDung)
                {
                    await transaction.RollbackAsync();
                    return (false, "Số tiền rút tối thiểu là 1.000 VNĐ (hoặc rút toàn bộ số dư khả dụng còn lại)", null);
                }

                if (amount > wallet.SoDuKhaDung)
                {
                    await transaction.RollbackAsync();
                    return (false, $"Số dư khả dụng không đủ. Số dư hiện tại: {wallet.SoDuKhaDung:N0}đ (Các khoản đang trong thời hạn bảo hành 3 ngày chưa thể rút)", null);
                }

                // Trừ số dư khả dụng ngay lập tức trong transaction
                wallet.SoDuKhaDung -= amount;
                wallet.NgayCapNhat = DateTime.Now;

                // Cập nhật thông tin tài khoản ngân hàng của shop
                var shop = await _context.CuaHangs.FindAsync(shopId);
                if (shop != null)
                {
                    shop.NganHang = bank.Trim();
                    shop.SoTaiKhoan = accountNo.Trim();
                    shop.TenChuTaiKhoan = accountName.Trim().ToUpper();
                }

                // Ghi nhận lịch sử giao dịch rút tiền (Trạng thái DangXuLy: Chờ Quản trị viên duyệt và chuyển khoản)
                var trans = new LichSuGiaoDich
                {
                    CuaHangId = shopId,
                    LoaiGiaoDich = "RutTien",
                    SoTien = -amount,
                    SoDuSauGiaoDich = wallet.SoDuKhaDung,
                    DonHangId = null,
                    TrangThai = "DangXuLy",
                    ThongTinNganHang = $"{bank.Trim()} - {accountNo.Trim()} ({accountName.Trim().ToUpper()})",
                    GhiChu = string.IsNullOrWhiteSpace(note) ? $"Yêu cầu rút tiền về ngân hàng {bank.Trim()}" : note.Trim(),
                    NgayTao = DateTime.Now
                };
                _context.LichSuGiaoDichs.Add(trans);

                // Thông báo cho Admin
                var adminUser = await _context.NguoiDungs.FirstOrDefaultAsync(u => u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien");
                if (adminUser != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = adminUser.NguoiDungId,
                        TieuDe = $"Shop '{shop?.TenCuaHang ?? $"Shop #{shopId}"}' yêu cầu rút {amount:N0}đ",
                        NoiDung = $"Yêu cầu rút tiền {amount:N0}đ đã được tạo và đang chờ Quản trị viên đối soát, chuyển khoản về tài khoản {bank} - {accountNo} ({accountName}).",
                        LoaiThongBao = "RutTien",
                        MaThamChieu = trans.GiaoDichId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return (true, $"Đã gửi yêu cầu rút {amount:N0}đ thành công! Yêu cầu đang được Quản trị viên kiểm tra và chuyển khoản.", trans);
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return (false, $"Lỗi xử lý yêu cầu rút tiền: {ex.Message}", null);
            }
        }

        public async Task<(bool Success, string Message)> CancelOrderAndRollbackAsync(int orderId, string cancelledByRole, string? reason = null)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var order = await _context.DonHangs.FindAsync(orderId);
                if (order == null)
                {
                    return (false, "Không tìm thấy đơn hàng này");
                }

                if (order.TrangThaiDonHang == "DaHuy")
                {
                    return (true, "Đơn hàng đã được hủy trước đó");
                }

                // Nếu là khách hàng hủy: chỉ cho phép hủy khi ChoXacNhan hoặc DangXuLy (chưa in phiếu giao hàng / chưa bàn giao cho ĐVVC)
                if (cancelledByRole == "Customer")
                {
                    bool isAllowCustomerCancel = order.TrangThaiDonHang == "ChoXacNhan" 
                        || order.TrangThaiDonHang == "Chờ xử lý" 
                        || order.TrangThaiDonHang == "DangXuLy" 
                        || order.TrangThaiDonHang == "DaXacNhan" 
                        || order.TrangThaiDonHang == "DangChuanBi";

                    if (!isAllowCustomerCancel)
                    {
                        if (order.TrangThaiDonHang == "DangVanChuyen" || order.TrangThaiDonHang == "DangGiao")
                        {
                            return (false, "Đơn hàng đã chuyển sang trạng thái đang vận chuyển (đã in phiếu/bàn giao cho ĐVVC), khách hàng không thể hủy đơn.");
                        }
                        if (order.TrangThaiDonHang == "DaGiao" || order.TrangThaiDonHang == "HoanThanh")
                        {
                            return (false, "Đơn hàng đã được giao thành công, không thể hủy đơn. Vui lòng tạo yêu cầu Trả hàng / Hoàn tiền nếu có khiếu nại.");
                        }
                        return (false, $"Không thể hủy đơn hàng khi đang ở trạng thái '{order.TrangThaiDonHang}'. Khách hàng chỉ có thể tự hủy đơn khi ở trạng thái Chờ xác nhận (ChoXacNhan) hoặc Đang xử lý (DangXuLy) trước khi bàn giao cho ĐVVC.");
                    }

                    bool hasDispute = await _context.DoiTras.AnyAsync(d => d.DonHangId == orderId && d.TrangThai != "TuChoi" && d.TrangThai != "Huy")
                        || await _context.LienHes.AnyAsync(k => k.DonHangId == orderId && k.TrangThai == 0);
                    if (hasDispute)
                    {
                        return (false, "Đơn hàng đang có yêu cầu đổi trả hoặc khiếu nại đang xử lý, không thể hủy đơn.");
                    }
                }
                else
                {
                    // Seller hoặc Admin hủy: chặn nếu đơn đã hoàn thành hoặc đã đổi trả
                    if (order.TrangThaiDonHang == "HoanThanh" || order.TrangThaiDonHang == "DaDoiTra")
                    {
                        return (false, $"Đơn hàng đã ở trạng thái '{order.TrangThaiDonHang}', không thể hủy trực tiếp. Vui lòng xử lý qua luồng Trả hàng / Hoàn tiền.");
                    }
                }

                bool wasPaid = order.TrangThaiThanhToan == "DaThanhToan";
                bool wasInShipping = order.TrangThaiDonHang == "DangVanChuyen" || order.TrangThaiDonHang == "DangGiao";

                order.TrangThaiDonHang = "DaHuy";
                order.NgayCapNhat = DateTime.Now;
                order.TrangThaiQuyetToan = "DaHuy";
                order.SoTienQuyetToan = 0;

                // Xử lý trạng thái thanh toán & hoàn tiền (với đơn VietQR đã DaThanhToan)
                if (wasPaid)
                {
                    order.TrangThaiThanhToan = "HoanTien";
                    var payment = await _context.ThanhToans.FirstOrDefaultAsync(t => t.DonHangId == orderId);
                    if (payment != null)
                    {
                        payment.TrangThai = "HoanTien";
                        payment.GhiChu = $"Đơn hàng thanh toán VietQR bị hủy bởi {cancelledByRole} -> Kích hoạt quy trình hoàn tiền 100% cho người mua: {reason}";
                    }
                }
                else
                {
                    order.TrangThaiThanhToan = "DaHuy";
                    var payment = await _context.ThanhToans.FirstOrDefaultAsync(t => t.DonHangId == orderId);
                    if (payment != null && payment.TrangThai != "HoanTien")
                    {
                        payment.TrangThai = "ThatBai";
                    }
                }

                // XỬ LÝ TỒN KHO:
                // - Đơn hủy khi ở ChoXacNhan hoặc DangXuLy (chưa bàn giao ĐVVC): hàng vẫn nằm tại kho shop, cộng lại tồn kho ngay.
                // - Đơn đã chuyển sang DangVanChuyen (đã bàn giao ĐVVC): hàng đang trên đường với shipper, TỒN KHO CHỈ ĐƯỢC CỘNG LẠI khi người bán xác nhận đã nhận lại hàng thành công!
                if (wasInShipping)
                {
                    string pendingStockTag = "[Chờ người bán xác nhận nhận lại hàng để hoàn tồn kho]";
                    order.GhiChu = string.IsNullOrWhiteSpace(order.GhiChu)
                        ? $"{pendingStockTag} Lý do hủy: {reason ?? "Hủy đơn vận chuyển"}"
                        : $"{pendingStockTag} {order.GhiChu} | Lý do hủy: {reason ?? "Hủy đơn vận chuyển"}";
                }
                else
                {
                    // Hoàn lại số lượng tồn kho đúng biến thể (BienTheSanPham) và sản phẩm cha (SanPham), hoàn số lượng đã bán
                    var details = await _context.ChiTietDonHangs.Where(c => c.DonHangId == orderId).ToListAsync();
                    foreach (var detail in details)
                    {
                        if (detail.BienTheId.HasValue && detail.BienTheId.Value > 0)
                        {
                            var bt = await _context.BienTheSanPhams.FindAsync(detail.BienTheId.Value);
                            if (bt != null)
                            {
                                bt.SoLuongTon += detail.SoLuong;
                                bt.SoLuongDaBan = Math.Max(0, bt.SoLuongDaBan - detail.SoLuong);
                            }
                        }

                        var product = await _context.SanPhams.FindAsync(detail.SanPhamId);
                        if (product != null)
                        {
                            product.SoLuongTon += detail.SoLuong;
                            product.SoLuongDaBan = Math.Max(0, product.SoLuongDaBan - detail.SoLuong);
                        }
                    }
                }

                // Hoàn lại lượt sử dụng mã giảm giá cho TẤT CẢ voucher (cả Shop Voucher và Platform Voucher)
                var voucherUsages = await _context.SuDungMaGiamGias.Where(u => u.DonHangId == orderId).ToListAsync();
                var restoredVoucherIds = new HashSet<int>();
                foreach (var vu in voucherUsages)
                {
                    if (!restoredVoucherIds.Contains(vu.MaGiamGiaId))
                    {
                        var v = await _context.MaGiamGias.FindAsync(vu.MaGiamGiaId);
                        if (v != null)
                        {
                            v.SoLuotDaSuDung = Math.Max(0, v.SoLuotDaSuDung - 1);
                        }
                        restoredVoucherIds.Add(vu.MaGiamGiaId);
                    }
                }

                // Kiểm tra thêm MaGiamGiaId lưu trên DonHang phòng trường hợp đơn cũ chưa có trong SuDungMaGiamGia
                if (order.MaGiamGiaId.HasValue && order.MaGiamGiaId.Value > 0 && !restoredVoucherIds.Contains(order.MaGiamGiaId.Value))
                {
                    var v = await _context.MaGiamGias.FindAsync(order.MaGiamGiaId.Value);
                    if (v != null)
                    {
                        v.SoLuotDaSuDung = Math.Max(0, v.SoLuotDaSuDung - 1);
                    }
                }

                if (voucherUsages.Any())
                {
                    _context.SuDungMaGiamGias.RemoveRange(voucherUsages);
                }

                // Hủy bỏ giao dịch ví liên quan
                var transList = await _context.LichSuGiaoDichs
                    .Where(l => l.DonHangId == orderId && l.TrangThai != "DaHuy")
                    .ToListAsync();
                foreach (var tr in transList)
                {
                    if (tr.LoaiGiaoDich == "TienVeDonHang" || tr.LoaiGiaoDich == "HoaHongCOD" || tr.LoaiGiaoDich == "KhauTruHoaHongCOD")
                    {
                        tr.TrangThai = "DaHuy";
                        tr.GhiChu = $"Đơn hàng #{orderId} đã hủy bởi {cancelledByRole} -> Hủy bỏ giao dịch ví";
                    }
                }

                // Đóng và hủy các yêu cầu đổi trả đang mở của đơn hàng này
                var pendingReturns = await _context.DoiTras
                    .Where(d => d.DonHangId == orderId && d.TrangThai != "HoanTat" && d.TrangThai != "DaHuy" && d.TrangThai != "TuChoi")
                    .ToListAsync();
                foreach (var ret in pendingReturns)
                {
                    ret.TrangThai = "DaHuy";
                    if (string.IsNullOrWhiteSpace(ret.PhanHoiAdmin))
                    {
                        ret.PhanHoiAdmin = $"Đơn hàng #{orderId} đã được hủy bỏ bởi {cancelledByRole}. Yêu cầu đổi trả đã đóng.";
                    }
                    ret.NgayCapNhat = DateTime.Now;
                }

                // Ghi nhận lịch sử đơn hàng
                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = orderId,
                    TrangThai = "DaHuy",
                    GhiChu = string.IsNullOrWhiteSpace(reason) ? $"Đơn hàng đã được hủy bởi {cancelledByRole}" : reason,
                    ThoiGianCapNhat = DateTime.Now
                });

                // Gửi thông báo đến Người mua và Shop
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = order.NguoiDungId,
                    TieuDe = $"Đơn hàng #{orderId} đã bị hủy",
                    NoiDung = $"Đơn hàng #{orderId} đã được hủy thành công. {(wasPaid ? "Hệ thống đang tiến hành hoàn tiền vào tài khoản của bạn." : "")}",
                    LoaiThongBao = "DonHang",
                    MaThamChieu = orderId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });

                var shop = await _context.CuaHangs.FindAsync(order.CuaHangId);
                if (shop != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = shop.NguoiBanId,
                        TieuDe = $"Đơn hàng #{orderId} đã bị hủy ({cancelledByRole})",
                        NoiDung = $"Đơn hàng #{orderId} đã được hủy bỏ. Số lượng tồn kho các sản phẩm đã được tự động hoàn lại.",
                        LoaiThongBao = "DonHang",
                        MaThamChieu = orderId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                var customer = await _context.NguoiDungs.FindAsync(order.NguoiDungId);
                var custEmail = customer?.Email;
                var custName = customer?.HoTen ?? "Quý khách";
                var ordTotal = order.TongTien;

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                // Hoàn lại tiền Quỹ Trợ Giá Khuyến Mãi nếu đơn hàng có dùng mã
                try
                {
                    var fundService = _serviceProvider?.GetService<IVoucherFundService>();
                    if (fundService != null)
                    {
                        await fundService.RollbackOrderVoucherFundAsync(order.DonHangId, order.CuaHangId);
                    }
                }
                catch { }

                // Tự động gửi email thông báo hủy đơn cho khách hàng (chạy nền)
                if (!string.IsNullOrWhiteSpace(custEmail) && _emailService != null)
                {
                    var cancelReason = string.IsNullOrWhiteSpace(reason) ? $"Đã hủy bởi {cancelledByRole}" : reason;
                    var isPaid = wasPaid;
                    _ = Task.Run(async () =>
                    {
                        try
                        {
                            await _emailService.SendOrderCancelledEmailAsync(custEmail, custName, orderId, ordTotal, cancelReason, isPaid);
                        }
                        catch (Exception ex)
                        {
                            Console.WriteLine($"[WalletService] Lỗi gửi email hủy đơn #{orderId} ({custEmail}): {ex.Message}");
                        }
                    });
                }

                // Đồng bộ lại ví tiền của shop sau khi hủy đơn
                try
                {
                    await RecalculateShopWalletAsync(order.CuaHangId);
                }
                catch (Exception ex)
                {
                    Console.WriteLine("[Wallet Error] Recalculate wallet after cancel error: " + ex.Message);
                }

                return (true, $"Đơn hàng #{orderId} đã được hủy thành công.");
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return (false, $"Lỗi xử lý hủy đơn: {ex.Message}");
            }
        }

        public async Task<(bool Success, string Message, LichSuGiaoDich? Transaction)> RequestDepositAsync(
            int shopId, decimal amount, string? note)
        {
            if (amount <= 0)
            {
                return (false, "Số tiền nộp phải lớn hơn 0", null);
            }

            var wallet = await GetOrCreateWalletAsync(shopId);
            var shop = await _context.CuaHangs.FindAsync(shopId);

            var trans = new LichSuGiaoDich
            {
                CuaHangId = shopId,
                LoaiGiaoDich = "NopTien",
                SoTien = amount,
                SoDuSauGiaoDich = wallet.SoDuKhaDung, // Chưa cộng cho tới khi Admin xác nhận
                DonHangId = null,
                TrangThai = "DangXuLy",
                ThongTinNganHang = "Chuyển khoản nộp tiền công nợ sàn",
                GhiChu = string.IsNullOrWhiteSpace(note) ? $"Shop nộp {amount:N0}đ thanh toán công nợ hoa hồng COD" : note.Trim(),
                NgayTao = DateTime.Now
            };
            _context.LichSuGiaoDichs.Add(trans);

            // Thông báo cho Admin
            var adminUser = await _context.NguoiDungs.FirstOrDefaultAsync(u => u.VaiTro == "Admin" || u.VaiTro == "QuanTriVien");
            if (adminUser != null)
            {
                _context.ThongBaos.Add(new ThongBao
                {
                    NguoiDungId = adminUser.NguoiDungId,
                    TieuDe = $"Shop '{shop?.TenCuaHang ?? $"Shop #{shopId}"}' xác nhận nộp {amount:N0}đ",
                    NoiDung = $"Shop '{shop?.TenCuaHang}' vừa gửi xác nhận chuyển khoản {amount:N0}đ thanh toán công nợ hoa hồng sàn. Vui lòng kiểm tra sao kê ngân hàng và phê duyệt.",
                    LoaiThongBao = "NopTien",
                    MaThamChieu = trans.GiaoDichId,
                    DaDoc = false,
                    NgayTao = DateTime.Now
                });
            }

            await _context.SaveChangesAsync();
            return (true, $"Đã gửi xác nhận nộp {amount:N0}đ thành công! Yêu cầu đang chờ Quản trị viên kiểm tra sao kê ngân hàng và phê duyệt.", trans);
        }

        public async Task<(bool Success, string Message)> ProcessReturnRefundCompletionAsync(
            int returnId, string confirmedByRole, string confirmedByName, string? note = null)
        {
            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var returnReq = await _context.DoiTras.FirstOrDefaultAsync(d => d.DoiTraId == returnId);
                if (returnReq == null)
                {
                    return (false, "Không tìm thấy yêu cầu đổi trả trên hệ thống.");
                }

                var order = await _context.DonHangs.FirstOrDefaultAsync(o => o.DonHangId == returnReq.DonHangId);
                if (order == null)
                {
                    return (false, "Không tìm thấy đơn hàng tương ứng với yêu cầu đổi trả.");
                }

                // Nếu đơn hàng đã hoàn tất đổi trả trước đó
                if (order.TrangThaiDonHang == "DaDoiTra" && returnReq.TrangThai == "HoanTat")
                {
                    return (true, "Yêu cầu đổi trả này đã được hoàn tất trước đó.");
                }

                var shop = await _context.CuaHangs.FindAsync(order.CuaHangId);
                var customer = await _context.NguoiDungs.FindAsync(returnReq.NguoiDungId);

                bool isQrOrder = IsQrPaymentMethod(order.PhuongThucThanhToan);
                bool wasSettledIntoAvailableBeforeReturn = order.TrangThaiQuyetToan == "DaQuyetToan" || order.NgayQuyetToan.HasValue;
                if (isQrOrder && wasSettledIntoAvailableBeforeReturn && !order.NgayQuyetToan.HasValue)
                {
                    order.NgayQuyetToan = DateTime.Now;
                }

                returnReq.TrangThai = "HoanTat";
                returnReq.NgayCapNhat = DateTime.Now;

                order.TrangThaiDonHang = "DaDoiTra";
                order.TrangThaiThanhToan = "HoanTien";
                order.TrangThaiQuyetToan = "DaHuy";
                order.SoTienQuyetToan = 0;
                order.NgayCapNhat = DateTime.Now;

                // 1. Cập nhật bảng ThanhToan sang HoanTien (ràng buộc DB)
                var payment = await _context.ThanhToans.FirstOrDefaultAsync(t => t.DonHangId == order.DonHangId);
                if (payment != null)
                {
                    payment.TrangThai = "HoanTien";
                    payment.GhiChu = $"Xác nhận đã nhận hàng hoàn ({confirmedByRole}: {confirmedByName}) -> Hoàn tiền thành công cho khách hàng: {note}";
                }

                // 2. Hoàn lại số lượng tồn kho sản phẩm và biến thể (nếu chưa được hoàn khi người bán xác nhận nhận lại sách)
                bool alreadyRestocked = returnReq.PhanHoiNguoiBan != null && returnReq.PhanHoiNguoiBan.Contains("Đã khôi phục tồn kho");
                if (!alreadyRestocked)
                {
                    var orderDetails = await _context.ChiTietDonHangs
                        .Where(c => c.DonHangId == order.DonHangId)
                        .ToListAsync();

                    foreach (var detail in orderDetails)
                    {
                        if (detail.BienTheId.HasValue && detail.BienTheId.Value > 0)
                        {
                            var bt = await _context.BienTheSanPhams.FindAsync(detail.BienTheId.Value);
                            if (bt != null)
                            {
                                bt.SoLuongTon += detail.SoLuong;
                                bt.SoLuongDaBan = Math.Max(0, bt.SoLuongDaBan - detail.SoLuong);
                            }
                        }

                        var prod = await _context.SanPhams.FindAsync(detail.SanPhamId);
                        if (prod != null)
                        {
                            prod.SoLuongTon += detail.SoLuong;
                            prod.SoLuongDaBan = Math.Max(0, prod.SoLuongDaBan - detail.SoLuong);
                        }
                    }
                }

                // 3. Hoàn lại lượt sử dụng cho TẤT CẢ mã giảm giá (cả Shop và Sàn)
                var voucherUsages = await _context.SuDungMaGiamGias.Where(u => u.DonHangId == order.DonHangId).ToListAsync();
                var restoredVoucherIds = new HashSet<int>();
                foreach (var vu in voucherUsages)
                {
                    if (!restoredVoucherIds.Contains(vu.MaGiamGiaId))
                    {
                        var v = await _context.MaGiamGias.FindAsync(vu.MaGiamGiaId);
                        if (v != null)
                        {
                            v.SoLuotDaSuDung = Math.Max(0, v.SoLuotDaSuDung - 1);
                        }
                        restoredVoucherIds.Add(vu.MaGiamGiaId);
                    }
                }

                if (order.MaGiamGiaId.HasValue && order.MaGiamGiaId.Value > 0 && !restoredVoucherIds.Contains(order.MaGiamGiaId.Value))
                {
                    var v = await _context.MaGiamGias.FindAsync(order.MaGiamGiaId.Value);
                    if (v != null)
                    {
                        v.SoLuotDaSuDung = Math.Max(0, v.SoLuotDaSuDung - 1);
                    }
                }

                if (voucherUsages.Any())
                {
                    _context.SuDungMaGiamGias.RemoveRange(voucherUsages);
                }

                // 4. Xử lý giao dịch ký quỹ / hoa hồng ban đầu
                var escrowTrans = await _context.LichSuGiaoDichs
                    .FirstOrDefaultAsync(l => l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId && l.LoaiGiaoDich == "TienVeDonHang");
                if (escrowTrans != null)
                {
                    if (isQrOrder && !wasSettledIntoAvailableBeforeReturn)
                    {
                        // Đơn QR hoàn trong hạn 3 ngày ký quỹ: giữ nguyên trạng thái DangChoBaoHanh (Số Dư Đóng Băng)
                        escrowTrans.TrangThai = "DangChoBaoHanh";
                    }
                    else
                    {
                        // Đơn COD hoặc đơn QR đã giải ngân khả dụng: giữ nguyên ThanhCong để phản ánh đúng lịch sử
                        escrowTrans.TrangThai = "ThanhCong";
                    }
                }

                // 5. Trừ phí ship hoàn hàng cho Shop (chi trả cho shipper chiều về, kiểm tra chống trừ trùng)
                decimal returnShipFee = order.PhiVanChuyen > 0 ? order.PhiVanChuyen : 18000m;
                bool alreadyChargedReturnShip = await _context.LichSuGiaoDichs.AnyAsync(l =>
                    l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId &&
                    (l.LoaiGiaoDich == "PhiHoanHang" || l.LoaiGiaoDich == "TruPhiShipperHoanHang") &&
                    l.TrangThai == "ThanhCong");

                if (!alreadyChargedReturnShip)
                {
                    _context.LichSuGiaoDichs.Add(new LichSuGiaoDich
                    {
                        CuaHangId = order.CuaHangId,
                        LoaiGiaoDich = "PhiHoanHang",
                        SoTien = -returnShipFee,
                        SoDuSauGiaoDich = 0,
                        DonHangId = order.DonHangId,
                        TrangThai = "ThanhCong",
                        ThongTinNganHang = null,
                        GhiChu = $"Trừ phí vận chuyển lấy sách từ người mua hoàn về Shop cho đơn #{order.DonHangId} (-{returnShipFee:N0}đ Shop chi trả shipper chiều về)",
                        NgayTao = DateTime.Now
                    });
                }

                // 6. Xử lý ĐƠN COD: Shop đã cầm tiền mặt từ khách, nên khi khách đổi trả và Sàn hoàn tiền cho khách, Sàn phải cấn trừ thu hồi tiền hàng COD vào Ví Shop
                bool isQr = IsQrPaymentMethod(order.PhuongThucThanhToan);
                if (!isQr)
                {
                    decimal codTotal = order.TongTien > 0 ? order.TongTien : (order.TienHang + order.PhiVanChuyen - order.TienGiam);

                    bool alreadyChargedCodRefund = await _context.LichSuGiaoDichs.AnyAsync(l =>
                        l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId &&
                        (l.LoaiGiaoDich == "ThuHoiTienHangCOD" || l.LoaiGiaoDich == "HoanTienDonHangCOD") &&
                        l.TrangThai == "ThanhCong");

                    if (!alreadyChargedCodRefund && codTotal > 0)
                    {
                        string bankMemo = !string.IsNullOrWhiteSpace(returnReq.SoTaiKhoanHoanTien)
                            ? $"{returnReq.NganHangHoanTien} - {returnReq.SoTaiKhoanHoanTien} ({returnReq.TenChuTaiKhoanHoanTien})"
                            : "Hoàn lại tài khoản khách hàng";

                        _context.LichSuGiaoDichs.Add(new LichSuGiaoDich
                        {
                            CuaHangId = order.CuaHangId,
                            LoaiGiaoDich = "ThuHoiTienHangCOD",
                            SoTien = -codTotal,
                            SoDuSauGiaoDich = 0,
                            DonHangId = order.DonHangId,
                            TrangThai = "ThanhCong",
                            ThongTinNganHang = bankMemo,
                            GhiChu = $"Thu hồi tiền COD ban đầu đơn #{order.DonHangId} (-{codTotal:N0}đ gồm tiền sách + tiền ship lúc đầu chưa trừ hoa hồng mà Shop đã thu): Sàn tự chuyển khoản hoàn trả cho người mua",
                            NgayTao = DateTime.Now
                        });
                    }

                    // 6b. Hoàn lại phí hoa hồng sàn đã cấn trừ ban đầu cho đơn COD (Sàn miễn thu hoa hồng đơn đổi trả)
                    decimal comm = order.TienHoaHong ?? 0;
                    if (comm <= 0)
                    {
                        decimal tienHang = Math.Max(0, order.TongTien - order.PhiVanChuyen);
                        if (tienHang <= 0 && order.TienHang > 0) tienHang = order.TienHang;
                        decimal commRate = order.TyLeHoaHong ?? await GetCurrentCommissionRateAsync();
                        comm = Math.Round(tienHang * commRate / 100m, 0);
                    }

                    bool alreadyRefundedComm = await _context.LichSuGiaoDichs.AnyAsync(l =>
                        l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId &&
                        (l.LoaiGiaoDich == "HoanHoaHongCOD" || l.LoaiGiaoDich == "HoanPhiHoaHong") &&
                        l.TrangThai == "ThanhCong");

                    if (!alreadyRefundedComm && comm > 0)
                    {
                        _context.LichSuGiaoDichs.Add(new LichSuGiaoDich
                        {
                            CuaHangId = order.CuaHangId,
                            LoaiGiaoDich = "HoanHoaHongCOD",
                            SoTien = comm, // Số DƯƠNG: +comm
                            SoDuSauGiaoDich = 0,
                            DonHangId = order.DonHangId,
                            TrangThai = "ThanhCong",
                            ThongTinNganHang = null,
                            GhiChu = $"Hoàn lại phí hoa hồng sàn (+{comm:N0}đ) cho đơn COD #{order.DonHangId} do đơn hàng đã hoàn trả thành công (Sàn miễn thu hoa hồng)",
                            NgayTao = DateTime.Now
                        });
                    }
                }
                else
                {
                    // 6c. ĐƠN QR: Sàn đã cộng ví cho Shop lúc đơn hoàn thành (+netPayout).
                    // Nếu đơn hoàn trong hạn 3 ngày ký quỹ -> trừ vào Số Dư Đóng Băng; nếu đã giải ngân -> trừ vào Số Dư Khả Dụng.
                    decimal gmv = order.TongTien > 0 ? order.TongTien : (order.TienHang + order.PhiVanChuyen - order.TienGiam);
                    decimal tienHang = Math.Max(0, gmv - order.PhiVanChuyen);
                    if (tienHang <= 0 && order.TienHang > 0) tienHang = order.TienHang;
                    decimal commRate = order.TyLeHoaHong ?? await GetCurrentCommissionRateAsync();
                    decimal comm = order.TienHoaHong ?? Math.Round(tienHang * commRate / 100m, 0);
                    decimal netPayout = order.SoTienQuyetToan > 0 ? order.SoTienQuyetToan.Value : Math.Max(0, gmv - comm);

                    bool alreadyChargedQrRefund = await _context.LichSuGiaoDichs.AnyAsync(l =>
                        l.CuaHangId == order.CuaHangId && l.DonHangId == order.DonHangId &&
                        (l.LoaiGiaoDich == "ThuHoiTienHangQR" || l.LoaiGiaoDich == "HoanTienDonHangQR") &&
                        l.TrangThai == "ThanhCong");

                    if (!alreadyChargedQrRefund && netPayout > 0)
                    {
                        string bankMemo = !wasSettledIntoAvailableBeforeReturn
                            ? "Thu hồi từ Số Dư Đóng Băng (3 ngày)"
                            : (!string.IsNullOrWhiteSpace(returnReq.SoTaiKhoanHoanTien)
                                ? $"{returnReq.NganHangHoanTien} - {returnReq.SoTaiKhoanHoanTien} ({returnReq.TenChuTaiKhoanHoanTien})"
                                : "Sàn tự chuyển khoản hoàn trả người mua");

                        string qrRefundNote = !wasSettledIntoAvailableBeforeReturn
                            ? $"Thu hồi tiền thanh toán QR ban đầu đơn #{order.DonHangId} từ Số Dư Đóng Băng (-{netPayout:N0}đ gồm tiền sách {tienHang:N0}đ + ship {order.PhiVanChuyen:N0}đ đã trừ hoa hồng {comm:N0}đ; đơn hoàn trong hạn 3 ngày nên trừ vào ký quỹ đóng băng và miễn thu hoa hồng)"
                            : $"Thu hồi tiền thanh toán QR ban đầu đơn #{order.DonHangId} từ Số Dư Khả Dụng (-{netPayout:N0}đ gồm tiền sách {tienHang:N0}đ + ship {order.PhiVanChuyen:N0}đ đã trừ hoa hồng {comm:N0}đ mà Sàn đã cộng ví cho Shop): Sàn tự chuyển khoản hoàn trả cho người mua";

                        _context.LichSuGiaoDichs.Add(new LichSuGiaoDich
                        {
                            CuaHangId = order.CuaHangId,
                            LoaiGiaoDich = "ThuHoiTienHangQR",
                            SoTien = -netPayout, // Số ÂM: -netPayout
                            SoDuSauGiaoDich = 0,
                            DonHangId = order.DonHangId,
                            TrangThai = "ThanhCong",
                            ThongTinNganHang = bankMemo,
                            GhiChu = qrRefundNote,
                            NgayTao = DateTime.Now
                        });
                    }
                }

                // 7. Ghi nhật ký đơn hàng
                decimal totalRefundToBuyer = !isQr ? (order.TongTien + returnShipFee) : order.TongTien;
                string refundBreakdown = !isQr
                    ? $"gồm tiền hàng & ship lúc đầu: {order.TongTien:N0}đ + ship lấy sách hoàn: {returnShipFee:N0}đ"
                    : $"100% giá trị đơn hàng QR lúc đầu: {order.TongTien:N0}đ (Shop chịu phí ship hoàn chiều về: {returnShipFee:N0}đ)";
                _context.LichSuDonHangs.Add(new LichSuDonHang
                {
                    DonHangId = order.DonHangId,
                    TrangThai = "DaDoiTra",
                    GhiChu = $"Xác nhận đã nhận lại hàng hoàn ({confirmedByRole}: {confirmedByName}). Admin tự chuyển khoản hoàn tiền {totalRefundToBuyer:N0}đ ({refundBreakdown}) cho người mua. Tồn kho và voucher đã phục hồi.",
                    ThoiGianCapNhat = DateTime.Now
                });

                // 8. Ghi nhật ký kiểm toán hệ thống
                _context.NhatKyHeThongs.Add(new NhatKyHeThong
                {
                    AdminEmail = confirmedByName,
                    AdminName = $"{confirmedByRole}: {confirmedByName}",
                    HanhDong = "XAC_NHAN_NHAN_HANG_HOAN",
                    DoiTuongTacDong = $"Đổi trả #DT{returnReq.DoiTraId} (Đơn #{order.DonHangId})",
                    ChiTietThayDoi = $"Đã nhận lại hàng hoàn, hoàn tất hoàn tiền {order.TongTien:N0}đ cho khách hàng. Trừ phí ship hoàn {returnShipFee:N0}đ vào ví Shop #{order.CuaHangId}.",
                    IpAddress = "127.0.0.1",
                    NgayTao = DateTime.Now
                });

                // 9. Thông báo cho khách hàng
                string bankInfoStr = !string.IsNullOrWhiteSpace(returnReq.SoTaiKhoanHoanTien)
                    ? $"\n- STK nhận hoàn: {returnReq.NganHangHoanTien} - {returnReq.SoTaiKhoanHoanTien} ({returnReq.TenChuTaiKhoanHoanTien})"
                    : "";

                if (customer != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = customer.NguoiDungId,
                        TieuDe = $"Đổi trả hoàn tất: Đơn hàng #{order.DonHangId} đã được hoàn tiền",
                        NoiDung = $"Shop đã xác nhận nhận lại sách hoàn bưu kiện #{order.DonHangId}. Tổng số tiền được hoàn: {order.TongTien:N0}đ (100% gồm cả ship ban đầu).{bankInfoStr}\nTiền đang được chuyển hoàn về tài khoản của bạn.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });
                }

                // 10. Thông báo cho Shop (Đổi trả + Chi tiết đối soát ví & hoa hồng)
                if (shop != null)
                {
                    _context.ThongBaos.Add(new ThongBao
                    {
                        NguoiDungId = shop.NguoiBanId,
                        TieuDe = $"Hoàn tất đổi trả đơn #{order.DonHangId}",
                        NoiDung = $"Đơn hàng #{order.DonHangId} đã hoàn tất đổi trả. Toàn bộ sách trong đơn đã được tự động nhập lại vào tồn kho của Shop.",
                        LoaiThongBao = "DoiTra",
                        MaThamChieu = returnReq.DoiTraId,
                        DaDoc = false,
                        NgayTao = DateTime.Now
                    });

                    decimal gmvNotif = order.TongTien > 0 ? order.TongTien : (order.TienHang + order.PhiVanChuyen - order.TienGiam);
                    decimal tienHangNotif = Math.Max(0, gmvNotif - order.PhiVanChuyen);
                    if (tienHangNotif <= 0 && order.TienHang > 0) tienHangNotif = order.TienHang;
                    decimal commRateNotif = order.TyLeHoaHong ?? await GetCurrentCommissionRateAsync();
                    decimal commNotif = order.TienHoaHong ?? Math.Round(tienHangNotif * commRateNotif / 100m, 0);

                    if (isQr)
                    {
                        decimal netNotif = Math.Max(0, gmvNotif - commNotif);
                        string targetWalletStr = !wasSettledIntoAvailableBeforeReturn ? "Số Dư Đóng Băng (ký quỹ 3 ngày)" : "Số Dư Khả Dụng";
                        _context.ThongBaos.Add(new ThongBao
                        {
                            NguoiDungId = shop.NguoiBanId,
                            TieuDe = $"Ví tiền Shop: Đối soát hoàn đơn QR #{order.DonHangId} (-{netNotif:N0}đ {(!wasSettledIntoAvailableBeforeReturn ? "đóng băng" : "ví")}, -{returnShipFee:N0}đ ship hoàn, miễn hoa hồng {commNotif:N0}đ)",
                            NoiDung = $"Đơn hàng QR #{order.DonHangId} đã hoàn tất đổi trả và được Sàn tiếp nhận hoàn {gmvNotif:N0}đ cho người mua.\n" +
                                      $"• Thu hồi tiền QR ban đầu: -{netNotif:N0}đ vào {targetWalletStr} (gồm tiền sách {tienHangNotif:N0}đ + ship {order.PhiVanChuyen:N0}đ sau khi đã trừ hoa hồng {commRateNotif}%: -{commNotif:N0}đ).\n" +
                                      $"• Hoa hồng sàn ({commRateNotif}% = {commNotif:N0}đ): Sàn miễn thu hoa hồng đơn hoàn trả nên không trừ thêm khoản này từ ví Shop.\n" +
                                      $"• Phí ship hoàn hàng chiều về: -{returnShipFee:N0}đ vào Số Dư Khả Dụng.",
                            LoaiThongBao = "QuyetToan",
                            MaThamChieu = order.DonHangId,
                            DaDoc = false,
                            NgayTao = DateTime.Now
                        });
                    }
                    else
                    {
                        _context.ThongBaos.Add(new ThongBao
                        {
                            NguoiDungId = shop.NguoiBanId,
                            TieuDe = $"Ví tiền Shop: Đối soát hoàn đơn COD #{order.DonHangId} (-{gmvNotif:N0}đ thu hồi, -{returnShipFee:N0}đ ship hoàn, +{commNotif:N0}đ hoàn hoa hồng)",
                            NoiDung = $"Đơn hàng COD #{order.DonHangId} đã hoàn tất đổi trả.\n" +
                                      $"• Thu hồi tiền COD ban đầu Shop đã thu: -{gmvNotif:N0}đ vào Số Dư Khả Dụng.\n" +
                                      $"• Hoàn lại phí hoa hồng sàn ({commRateNotif}%): +{commNotif:N0}đ vào Số Dư Khả Dụng (miễn thu hoa hồng đơn đổi trả).\n" +
                                      $"• Phí ship hoàn hàng chiều về: -{returnShipFee:N0}đ vào Số Dư Khả Dụng.",
                            LoaiThongBao = "QuyetToan",
                            MaThamChieu = order.DonHangId,
                            DaDoc = false,
                            NgayTao = DateTime.Now
                        });
                    }
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                // Hoàn lại tiền Quỹ Trợ Giá Khuyến Mãi nếu đơn hàng có dùng mã
                try
                {
                    var fundService = _serviceProvider?.GetService<IVoucherFundService>();
                    if (fundService != null)
                    {
                        await fundService.RollbackOrderVoucherFundAsync(order.DonHangId, order.CuaHangId);
                    }
                }
                catch { }

                // 11. Đồng bộ lại toàn diện ví Shop
                await RecalculateShopWalletAsync(order.CuaHangId);

                // 12. Gửi email thông báo hoàn tiền hoàn tất cho khách hàng (chạy nền)
                if (customer != null && !string.IsNullOrWhiteSpace(customer.Email) && _emailService != null)
                {
                    var custEmail = customer.Email;
                    var custName = customer.HoTen ?? "Độc giả Bookora";
                    var ordId = order.DonHangId;
                    var ordTotal = order.TongTien;
                    var shopTitle = shop?.TenCuaHang ?? "Gian hàng Bookora";
                    var shopPhone = shop?.SoDienThoai ?? "0988888888";
                    var shopAddr = shop?.DiaChi ?? "Địa chỉ kho Shop";
                    var decisionNote = string.IsNullOrWhiteSpace(note) ? "Shop đã nhận lại hàng hoàn và kích hoạt hoàn tiền 100%." : note;

                    _ = Task.Run(async () =>
                    {
                        try
                        {
                            await _emailService.SendReturnApprovedCustomerAsync(
                                custEmail, custName, ordId, "Ấn phẩm đơn hàng #" + ordId,
                                ordTotal, shopTitle, shopPhone, shopAddr, decisionNote,
                                CancellationToken.None);
                        }
                        catch (Exception ex)
                        {
                            Console.WriteLine($"[Email Service] Gửi mail hoàn tiền đơn #{ordId} lỗi: {ex.Message}");
                        }
                    });
                }

                return (true, "Đã xác nhận nhận lại sách hoàn và hoàn tất quy trình hoàn tiền cho khách thành công!");
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return (false, $"Lỗi hoàn tất đổi trả: {ex.Message}");
            }
        }
    }
}
