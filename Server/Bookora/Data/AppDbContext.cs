using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;
using Bookora.Models;
using System.Reflection;

namespace Bookora.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        {
        }

        // ==============================================================
        // KHAI BÁO CÁC BẢNG
        // ==============================================================

        public DbSet<NguoiDung> NguoiDungs { get; set; }

        public DbSet<DanhMuc> DanhMucs { get; set; }

        public DbSet<PhiVanChuyen> PhiVanChuyens { get; set; }

        public DbSet<Banner> Banners { get; set; }

        public DbSet<CauHinhHeThong> CauHinhHeThongs { get; set; }

        public DbSet<CuaHang> CuaHangs { get; set; }

        public DbSet<DiaChi> DiaChis { get; set; }

        public DbSet<GioHang> GioHangs { get; set; }

        public DbSet<ThongBao> ThongBaos { get; set; }

        public DbSet<CuocTroChuyenAI> CuocTroChuyenAIs { get; set; }

        public DbSet<SanPham> SanPhams { get; set; }

        public DbSet<BienTheSanPham> BienTheSanPhams { get; set; }

        public DbSet<BoTruyen> BoTruyens { get; set; }

        public DbSet<MaGiamGia> MaGiamGias { get; set; }

        public DbSet<HinhAnhSanPham> HinhAnhSanPhams { get; set; }

        public DbSet<ChiTietGioHang> ChiTietGioHangs { get; set; }

        public DbSet<YeuThich> YeuThichs { get; set; }

        public DbSet<TinNhanShop> TinNhanShops { get; set; }

        public DbSet<TinNhanAI> TinNhanAIs { get; set; }

        public DbSet<DonHang> DonHangs { get; set; }
        public DbSet<KyHoaHong> KyHoaHongs { get; set; }

        public DbSet<SuDungMaGiamGia> SuDungMaGiamGias { get; set; }

        public DbSet<ChiTietDonHang> ChiTietDonHangs { get; set; }

        public DbSet<ThanhToan> ThanhToans { get; set; }

        public DbSet<LichSuDonHang> LichSuDonHangs { get; set; }

        public DbSet<DanhGia> DanhGias { get; set; }

        public DbSet<DoiTra> DoiTras { get; set; }

        public DbSet<TheoDoiBoTruyen> TheoDoiBoTruyens { get; set; }

        public DbSet<LienHe> LienHes { get; set; }

        public DbSet<ViTienSeller> ViTienSellers { get; set; }

        public DbSet<LichSuGiaoDich> LichSuGiaoDichs { get; set; }

        public DbSet<NhatKyHeThong> NhatKyHeThongs { get; set; }

        public DbSet<QuyGiamGia> QuyGiamGias { get; set; }

        public DbSet<LichSuQuyGiamGia> LichSuQuyGiamGias { get; set; }

        public DbSet<YeuCauNapQuyGiamGia> YeuCauNapQuyGiamGias { get; set; }


        // ==============================================================
        // FLUENT API
        // ==============================================================
        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // ==========================================================
            // ÁNH XẠ ĐÚNG TÊN BẢNG SQL (SỐ ÍT THEO ĐẶC TẢ BOOKORA)
            // ==========================================================

            foreach (var entity in modelBuilder.Model.GetEntityTypes())
            {
                entity.SetTableName(entity.ClrType.Name);
            }

            // ==========================================================
            // TẮT CASCADE DELETE
            // ==========================================================

            foreach (var relationship in modelBuilder.Model
                .GetEntityTypes()
                .SelectMany(e => e.GetForeignKeys()))
            {
                relationship.DeleteBehavior = DeleteBehavior.Restrict;
            }

            // ==========================================================
            // RÀNG BUỘC CHẶT CHẼ LIÊN KẾT TÀI KHOẢN (NGUOIDUNG)
            // ==========================================================

            // A. CuaHang - NguoiDung: Một tài khoản người bán gắn cứng 1 gian hàng
            modelBuilder.Entity<CuaHang>()
                .HasOne(c => c.NguoiBan)
                .WithOne(u => u.CuaHang)
                .HasForeignKey<CuaHang>(c => c.NguoiBanId)
                .OnDelete(DeleteBehavior.Restrict);

            // B. SanPham - NguoiTao & NguoiDuyet (System Audit Logs & Traceability)
            modelBuilder.Entity<SanPham>()
                .HasOne(s => s.NguoiTao)
                .WithMany()
                .HasForeignKey(s => s.NguoiTaoId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<SanPham>()
                .HasOne(s => s.NguoiDuyet)
                .WithMany()
                .HasForeignKey(s => s.NguoiDuyetId)
                .OnDelete(DeleteBehavior.Restrict);

            // C. MaGiamGia - NguoiTao (Truy vết Quản trị viên / Người bán tạo voucher)
            modelBuilder.Entity<MaGiamGia>()
                .HasOne(m => m.NguoiTao)
                .WithMany()
                .HasForeignKey(m => m.NguoiTaoId)
                .OnDelete(DeleteBehavior.Restrict);
        }
    }
}