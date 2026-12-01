using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models // Đổi lại tên namespace theo dự án của bạn
{
    public class SanPham
    {
        [Key]
        public int SanPhamId { get; set; }

        [Required]
        public int CuaHangId { get; set; }

        [Required]
        public int DanhMucId { get; set; }

        [Required]
        [StringLength(250)]
        public string TenSanPham { get; set; } = null!; // null! báo cho C# biết trường này bắt buộc (NOT NULL)

        [StringLength(150)]
        public string? TacGia { get; set; } // Dấu ? thể hiện có thể NULL

        [StringLength(150)]
        public string? NhaXuatBan { get; set; }

        [StringLength(30)]
        public string? ISBN { get; set; }

        public int? SoTap { get; set; }

        public string? MoTa { get; set; }

        [Required]
        [Column(TypeName = "decimal(18,2)")]
        public decimal Gia { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal? GiaKhuyenMai { get; set; }

        [NotMapped]
        public DateTime? KhuyenMaiTuNgay { get; set; }

        [NotMapped]
        public DateTime? KhuyenMaiDenNgay { get; set; }

        [Required]
        public int SoLuongTon { get; set; } = 0;

        [Required]
        public int SoLuongDaBan { get; set; } = 0;

        [StringLength(50)]
        public string? DoTuoi { get; set; }

        [StringLength(50)]
        public string? NgonNgu { get; set; }

        [StringLength(50)]
        public string? HinhThuc { get; set; }

        public int? SoTrang { get; set; }

        public int? NamXuatBan { get; set; }

        public int? KhoiLuong { get; set; }

        [StringLength(50)]
        public string? KichThuoc { get; set; }

        public int? BoTruyenId { get; set; }

        // ==========================================
        // THÔNG TIN BÁN HÀNG CỦA SHOP (MARKETPLACE)
        // ==========================================
        [StringLength(200)]
        public string? TinhTrang { get; set; } = "Mới 100% nguyên seal"; // Mới 100% nguyên seal / Sách cũ sưu tầm 95% / Sách cũ 90%

        [StringLength(500)]
        public string? GhiChuTinhTrang { get; set; } // Ghi chú chi tiết tình trạng sách cũ (vết ố nhẹ, cấn góc, bookmark quà tặng kèm)

        [StringLength(500)]
        public string? PhienBan { get; set; } = "Bản thường"; // Bản thường / Bản đặc biệt / Kèm quà tặng

        [StringLength(50)]
        public string? TenNhomPhanLoai1 { get; set; }

        [StringLength(50)]
        public string? TenNhomPhanLoai2 { get; set; }

        public int? NguongCanhBao { get; set; } = 10; // Cảnh báo khi tồn kho <= ngưỡng

        [StringLength(1000)]
        public string? LyDoTuChoi { get; set; } // Lý do Admin từ chối phê duyệt

        // ==========================================
        // HẬU KIỂM & BÁO CÁO VI PHẠM TỪ NGƯỜI DÙNG
        // ==========================================
        public int BiBaoCao { get; set; } = 0; // 0: Bình thường, 1: Bị người dùng báo cáo vi phạm cần hậu kiểm
        [StringLength(500)]
        public string? LyDoBaoCao { get; set; } // Lý do người dùng báo cáo vi phạm
        public int SoLanBaoCao { get; set; } = 0; // Số lượt độc giả gửi báo cáo
        public DateTime? NgayBaoCao { get; set; }

        // ==========================================
        // THÔNG TIN VẬN CHUYỂN ĐÓNG GÓI
        // ==========================================
        public int? ChieuDai { get; set; } // cm
        public int? ChieuRong { get; set; } // cm
        public int? ChieuCao { get; set; } // cm

        [Required]
        [StringLength(30)]
        public string TrangThai { get; set; } = "Pending"; // Pending, Approved, Rejected, Draft, An

        [Required]
        public bool TrangThaiHoatDong { get; set; } = true; // BIT trong SQL tương đương với bool trong C#

        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now; // DATETIME2 map sang DateTime

        public DateTime? NgayCapNhat { get; set; }

        // ==========================================
        // THÔNG TIN TRUY VẾT & AUDIT LOGS (NGƯỜI TẠO & DUYỆT)
        // ==========================================
        public int? NguoiTaoId { get; set; }
        public int? NguoiDuyetId { get; set; }
        public DateTime? NgayDuyet { get; set; }

        // ==========================================
        // NAVIGATION PROPERTIES (Phục vụ truy vấn JOIN)
        // ==========================================

        [ForeignKey("NguoiTaoId")]
        public virtual NguoiDung? NguoiTao { get; set; }

        [ForeignKey("NguoiDuyetId")]
        public virtual NguoiDung? NguoiDuyet { get; set; }

        [ForeignKey("CuaHangId")]
        public virtual CuaHang? CuaHang { get; set; }

        [ForeignKey("DanhMucId")]
        public virtual DanhMuc? DanhMuc { get; set; }

        [ForeignKey("BoTruyenId")]
        public virtual BoTruyen? BoTruyen { get; set; }

        public virtual ICollection<HinhAnhSanPham> HinhAnhSanPhams { get; set; } = new List<HinhAnhSanPham>();

        public virtual ICollection<BienTheSanPham> BienTheSanPhams { get; set; } = new List<BienTheSanPham>();
    }
}