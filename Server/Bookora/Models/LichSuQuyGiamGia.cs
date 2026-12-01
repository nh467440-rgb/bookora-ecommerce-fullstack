using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("LichSuQuyGiamGia")]
    public class LichSuQuyGiamGia
    {
        [Key]
        public int LichSuId { get; set; }

        public int QuyId { get; set; }

        [Required, MaxLength(50)]
        public string LoaiGiaoDich { get; set; } = string.Empty; 
        // "NapQuyAdmin" | "DuyetNapQuyShop" | "TruTienVoucherDonHang" | "NhanTroGiaSan" | "HoanTienDonHuy"

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoTien { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoDuSauGiaoDich { get; set; }

        public int? DonHangId { get; set; }

        public int? MaGiamGiaId { get; set; }

        [MaxLength(500)]
        public string? GhiChu { get; set; }

        public DateTime NgayTao { get; set; } = DateTime.Now;

        [NotMapped]
        public string? MaCode { get; set; }

        [NotMapped]
        public string? LoaiVoucher { get; set; }
    }
}
