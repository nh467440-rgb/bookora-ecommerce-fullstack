using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    public class MaGiamGia
    {
        [Key]
        public int MaGiamGiaId { get; set; }
        public int? CuaHangId { get; set; }
        [Required, StringLength(50)]
        public string MaCode { get; set; } = null!;
        [StringLength(500)]
        public string? MoTa { get; set; }
        [Required, StringLength(20)]
        public string LoaiGiamGia { get; set; } = null!;
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal GiaTriGiam { get; set; }
        [Required, Column(TypeName = "decimal(18,2)")]
        public decimal DonHangToiThieu { get; set; } = 0;
        [Column(TypeName = "decimal(18,2)")]
        public decimal? GiamToiDa { get; set; }
        public int? SoLuotSuDung { get; set; }
        [Required]
        public int SoLuotDaSuDung { get; set; } = 0;
        [Required]
        public DateTime NgayBatDau { get; set; }
        [Required]
        public DateTime NgayKetThuc { get; set; }
        [Required]
        public bool TrangThai { get; set; } = true;
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;

        // ==========================================
        // LIÊN KẾT TÀI KHOẢN TẠO MÃ (ADMIN / SELLER)
        // ==========================================
        public int? NguoiTaoId { get; set; }

        [ForeignKey("NguoiTaoId")]
        public virtual NguoiDung? NguoiTao { get; set; }

        [ForeignKey("CuaHangId")]
        public virtual CuaHang? CuaHang { get; set; }
    }
}
