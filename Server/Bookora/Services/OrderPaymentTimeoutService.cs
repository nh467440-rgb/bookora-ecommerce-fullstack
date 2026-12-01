using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Bookora.Data;
using Bookora.Models;

namespace Bookora.Services
{
    /// <summary>
    /// Background Service tự động quét và hủy các đơn hàng quá hạn thanh toán.
    /// Cấu hình: Lựa chọn 2 - Hủy sau 48 giờ (2 ngày) kể từ khi đặt đơn nếu chưa hoàn tất thanh toán.
    /// </summary>
    public class OrderPaymentTimeoutService : BackgroundService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<OrderPaymentTimeoutService> _logger;
        
        // Thời gian hết hạn thanh toán: 48 giờ (2 ngày)
        public const int PaymentTimeoutHours = 48;
        
        // Chu kỳ quét định kỳ nền: Mỗi 5 phút quét 1 lần
        private readonly TimeSpan _checkInterval = TimeSpan.FromMinutes(5);

        public OrderPaymentTimeoutService(
            IServiceScopeFactory scopeFactory,
            ILogger<OrderPaymentTimeoutService> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _logger.LogInformation(
                "[OrderPaymentTimeoutService] Đã kích hoạt dịch vụ chạy nền tự động hủy đơn quá hạn thanh toán ({Hours} giờ / 2 ngày). Chu kỳ quét: {Minutes} phút.",
                PaymentTimeoutHours,
                _checkInterval.TotalMinutes
            );

            // Chờ 15 giây sau khi ứng dụng khởi động để database và các service phụ trợ sẵn sàng
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);
            }
            catch (OperationCanceledException)
            {
                return;
            }

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    await ProcessExpiredOrdersAsync(stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "[OrderPaymentTimeoutService] Lỗi không mong muốn trong chu kỳ quét đơn quá hạn.");
                }

                try
                {
                    await Task.Delay(_checkInterval, stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
            }

            _logger.LogInformation("[OrderPaymentTimeoutService] Dịch vụ tự động hủy đơn quá hạn thanh toán đã dừng.");
        }

        /// <summary>
        /// Thực hiện quét và hủy các đơn hàng quá hạn thanh toán 48 giờ
        /// </summary>
        public async Task<int> ProcessExpiredOrdersAsync(CancellationToken cancellationToken = default)
        {
            using var scope = _scopeFactory.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var walletService = scope.ServiceProvider.GetRequiredService<IWalletService>();

            var expiryThreshold = DateTime.Now.AddHours(-PaymentTimeoutHours);

            // Điều kiện đơn hàng quá hạn thanh toán:
            // 1. Đơn chưa kết thúc (không phải DaHuy, HoanThanh, DaDoiTra)
            // 2. Đơn chưa thanh toán thành công (không phải DaThanhToan, HoanTien)
            // 3. Là hình thức thanh toán trực tuyến / chuyển khoản / QR (PhuongThucThanhToan != "COD" hoặc TrangThaiThanhToan == "ChoThanhToan")
            // 4. Thời điểm đặt hàng đã quá 48 giờ (NgayDat <= expiryThreshold)
            var expiredOrders = await context.DonHangs
                .Where(o => o.TrangThaiDonHang != "DaHuy"
                         && o.TrangThaiDonHang != "HoanThanh"
                         && o.TrangThaiDonHang != "DaDoiTra"
                         && o.TrangThaiThanhToan != "DaThanhToan"
                         && o.TrangThaiThanhToan != "HoanTien"
                         && (o.TrangThaiThanhToan == "ChoThanhToan" || o.PhuongThucThanhToan != "COD")
                         && o.NgayDat <= expiryThreshold)
                .OrderBy(o => o.NgayDat)
                .Take(50) // Giới hạn từng đợt để tránh nghẽn transaction
                .ToListAsync(cancellationToken);

            if (!expiredOrders.Any())
            {
                return 0;
            }

            _logger.LogInformation(
                "[OrderPaymentTimeoutService] Phát hiện {Count} đơn hàng quá hạn thanh toán {Hours} giờ cần xử lý tự động hủy.",
                expiredOrders.Count,
                PaymentTimeoutHours
            );

            int successCount = 0;
            foreach (var order in expiredOrders)
            {
                try
                {
                    string cancelReason = $"Hệ thống tự động hủy do đơn hàng quá hạn thanh toán {PaymentTimeoutHours} giờ (2 ngày).";
                    var (success, msg) = await walletService.CancelOrderAndRollbackAsync(
                        order.DonHangId,
                        "Hệ thống",
                        cancelReason
                    );

                    if (success)
                    {
                        successCount++;
                        _logger.LogInformation(
                            "[OrderPaymentTimeoutService] Đã tự động hủy đơn #{OrderId} thành công (Ngày đặt: {NgayDat:yyyy-MM-dd HH:mm:ss}, Phương thức: {Method}).",
                            order.DonHangId,
                            order.NgayDat,
                            order.PhuongThucThanhToan
                        );
                    }
                    else
                    {
                        _logger.LogWarning(
                            "[OrderPaymentTimeoutService] Không thể tự động hủy đơn #{OrderId}: {Message}",
                            order.DonHangId,
                            msg
                        );
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogError(
                        ex,
                        "[OrderPaymentTimeoutService] Ngoại lệ khi tự động hủy đơn #{OrderId}",
                        order.DonHangId
                    );
                }
            }

            return successCount;
        }
    }
}
