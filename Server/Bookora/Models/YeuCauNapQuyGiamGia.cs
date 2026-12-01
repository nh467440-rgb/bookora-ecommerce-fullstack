using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("YeuCauNapQuyGiamGia")]
    public class YeuCauNapQuyGiamGia
    {
        [Key]
        public int YeuCauId { get; set; }

        public int CuaHangId { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoTien { get; set; }

        [Required, MaxLength(100)]
        public string MaGiaoDich { get; set; } = string.Empty;

        [Required, MaxLength(50)]
        public string TrangThai { get; set; } = "ChoDuyet"; // "ChoDuyet" | "DaDuyet" | "TuChoi"

        [MaxLength(250)]
        public string? ThongTinNganHang { get; set; }

        [MaxLength(500)]
        public string? GhiChu { get; set; }

        [MaxLength(500)]
        public string? GhiChuAdmin { get; set; }

        public int? NguoiDuyetId { get; set; }

        public DateTime NgayTao { get; set; } = DateTime.Now;

        public DateTime? NgayDuyet { get; set; }
    }
}
