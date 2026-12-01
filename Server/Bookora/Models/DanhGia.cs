using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class DanhGia
    {
        [Key]
        public int DanhGiaId { get; set; }
        [Required]
        public int SanPhamId { get; set; }
        [Required]
        public int NguoiDungId { get; set; }
        public int? ChiTietDonHangId { get; set; }
        [Required]
        public int SoSao { get; set; }
        [StringLength(1000)]
        public string? NoiDung { get; set; }
        public int TrangThai { get; set; } = 0; // 0: ChoDuyet, 1: DaDuyet, 2: DaAn
        public int BiBaoCao { get; set; } = 0;
        public string? LyDoBaoCao { get; set; }
        public string? PhanHoiNguoiBan { get; set; }
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
        public DateTime? NgayCapNhat { get; set; }
    }
}
