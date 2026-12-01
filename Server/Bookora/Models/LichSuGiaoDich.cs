using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Bookora.Models
{
    [Table("LichSuGiaoDich")]
    public class LichSuGiaoDich
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int GiaoDichId { get; set; }

        [Required]
        public int CuaHangId { get; set; }

        [Required]
        [StringLength(50)]
        public string LoaiGiaoDich { get; set; } = "TienVeDonHang"; // TienVeDonHang | RutTien

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoTien { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoDuSauGiaoDich { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal SoDuDongBang { get; set; } = 0;

        public int? DonHangId { get; set; }

        [Required]
        [StringLength(50)]
        public string TrangThai { get; set; } = "ThanhCong"; // ThanhCong | DangXuLy | TuChoi

        [StringLength(500)]
        public string? ThongTinNganHang { get; set; }

        [StringLength(500)]
        public string? GhiChu { get; set; }

        public DateTime NgayTao { get; set; } = DateTime.Now;

        [ForeignKey("CuaHangId")]
        public virtual CuaHang? CuaHang { get; set; }

        [ForeignKey("DonHangId")]
        public virtual DonHang? DonHang { get; set; }
    }
}
