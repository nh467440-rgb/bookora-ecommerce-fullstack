using System;
using System.ComponentModel.DataAnnotations;

namespace Bookora.Models
{
    public class DiaChi
    {
        [Key]
        public int DiaChiId { get; set; }
        [Required]
        public int NguoiDungId { get; set; }
        [Required, StringLength(100)]
        public string TenNguoiNhan { get; set; } = null!;
        [Required, StringLength(20)]
        public string SoDienThoai { get; set; } = null!;
        [Required, StringLength(100)]
        public string TinhThanh { get; set; } = null!;
        [Required, StringLength(100)]
        public string QuanHuyen { get; set; } = null!;
        [Required, StringLength(100)]
        public string PhuongXa { get; set; } = null!;
        [Required, StringLength(300)]
        public string DiaChiChiTiet { get; set; } = null!;
        [Required]
        public bool LaMacDinh { get; set; } = false;
        [Required]
        public DateTime NgayTao { get; set; } = DateTime.Now;
    }
}