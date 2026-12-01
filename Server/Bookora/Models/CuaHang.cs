using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class CuaHang
    {
        [Key]
        public int CuaHangId { get; set; }

        [Required]
        public int NguoiBanId { get; set; }

        [System.ComponentModel.DataAnnotations.Schema.ForeignKey("NguoiBanId")]
        public virtual NguoiDung? NguoiBan { get; set; }

        [Required]
        [StringLength(150)]
        public string TenCuaHang { get; set; } = null!;

        [StringLength(1000)]
        public string? MoTa { get; set; }

        [StringLength(500)]
        public string? Logo { get; set; }

        [StringLength(20)]
        public string? SoDienThoai { get; set; }

        [StringLength(300)]
        public string? DiaChi { get; set; }

        [StringLength(100)]
        public string? TinhThanh { get; set; }

        [StringLength(100)]
        public string? QuanHuyen { get; set; }

        [StringLength(100)]
        public string? PhuongXa { get; set; }

        [StringLength(300)]
        public string? DiaChiChiTiet { get; set; }

        [StringLength(150)]
        public string? NganHang { get; set; }

        [StringLength(100)]
        public string? SoTaiKhoan { get; set; }

        [StringLength(200)]
        public string? TenChuTaiKhoan { get; set; }

        [Required]
        public bool TrangThai { get; set; } = true;

        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;

        public DateTime? NgayCapNhat { get; set; }
    }
}
