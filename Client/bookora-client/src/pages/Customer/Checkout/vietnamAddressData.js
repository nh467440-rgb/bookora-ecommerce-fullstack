// Danh mục hành chính Tỉnh / Thành phố - Quận / Huyện - Phường / Xã Việt Nam
// Phục vụ chuẩn hóa dữ liệu bảng DiaChi cho hệ thống Bookora

export const VIETNAM_PROVINCES = [
  {
    name: 'Hà Nội',
    districts: [
      {
        name: 'Quận Cầu Giấy',
        wards: ['Phường Dịch Vọng', 'Phường Dịch Vọng Hậu', 'Phường Mai Dịch', 'Phường Nghĩa Đô', 'Phường Nghĩa Tân', 'Phường Quan Hoa', 'Phường Trung Hòa', 'Phường Yên Hòa']
      },
      {
        name: 'Quận Đống Đa',
        wards: ['Phường Cát Linh', 'Phường Hàng Bột', 'Phường Khâm Thiên', 'Phường Kim Liên', 'Phường Láng Hạ', 'Phường Láng Thượng', 'Phường Nam Đồng', 'Phường Ô Chợ Dừa', 'Phường Phương Mai', 'Phường Quang Trung']
      },
      {
        name: 'Quận Ba Đình',
        wards: ['Phường Cống Vị', 'Phường Điện Biên', 'Phường Đội Cấn', 'Phường Giảng Võ', 'Phường Kim Mã', 'Phường Liễu Giai', 'Phường Ngọc Hà', 'Phường Thành Công']
      },
      {
        name: 'Quận Hoàn Kiếm',
        wards: ['Phường Hàng Bạc', 'Phường Hàng Bài', 'Phường Hàng Bồ', 'Phường Hàng Gai', 'Phường Tràng Tiền', 'Phường Phan Chu Trinh', 'Phường Lý Thái Tổ']
      },
      {
        name: 'Quận Hai Bà Trưng',
        wards: ['Phường Bách Khoa', 'Phường Bạch Mai', 'Phường Minh Khai', 'Phường Lê Đại Hành', 'Phường Đồng Tâm', 'Phường Vĩnh Tuy']
      },
      {
        name: 'Quận Thanh Xuân',
        wards: ['Phường Hạ Đình', 'Phường Khương Đình', 'Phường Khương Mai', 'Phường Khương Trung', 'Phường Nhân Chính', 'Phường Thanh Xuân Bắc', 'Phường Thanh Xuân Nam']
      },
      {
        name: 'Quận Nam Từ Liêm',
        wards: ['Phường Cầu Diễn', 'Phường Mỹ Đình 1', 'Phường Mỹ Đình 2', 'Phường Mễ Trì', 'Phường Phú Đô', 'Phường Tây Mỗ', 'Phường Đại Mỗ']
      },
      {
        name: 'Quận Bắc Từ Liêm',
        wards: ['Phường Cổ Nhuế 1', 'Phường Cổ Nhuế 2', 'Phường Đức Thắng', 'Phường Đông Ngạc', 'Phường Xuân Đỉnh', 'Phường Phú Diễn']
      },
      {
        name: 'Quận Hà Đông',
        wards: ['Phường Quang Trung', 'Phường Nguyễn Trãi', 'Phường Hà Cầu', 'Phường Vạn Phúc', 'Phường Mộ Lao', 'Phường Văn Quán', 'Phường La Khê']
      }
    ]
  },
  {
    name: 'TP. Hồ Chí Minh',
    districts: [
      {
        name: 'Quận 1',
        wards: ['Phường Bến Nghé', 'Phường Bến Thành', 'Phường Cô Giang', 'Phường Cầu Kho', 'Phường Đa Kao', 'Phường Tân Định', 'Phường Phạm Ngũ Lão']
      },
      {
        name: 'Quận 3',
        wards: ['Phường Võ Thị Sáu', 'Phường 1', 'Phường 2', 'Phường 3', 'Phường 4', 'Phường 5', 'Phường 9', 'Phường 11', 'Phường 14']
      },
      {
        name: 'Quận 5',
        wards: ['Phường 1', 'Phường 2', 'Phường 5', 'Phường 7', 'Phường 8', 'Phường 11', 'Phường 12', 'Phường 14']
      },
      {
        name: 'Quận 7',
        wards: ['Phường Tân Phong', 'Phường Tân Quy', 'Phường Tân Phú', 'Phường Tân Hưng', 'Phường Phú Mỹ', 'Phường Bình Thuận']
      },
      {
        name: 'Quận 10',
        wards: ['Phường 1', 'Phường 2', 'Phường 4', 'Phường 6', 'Phường 9', 'Phường 12', 'Phường 14', 'Phường 15']
      },
      {
        name: 'Thành phố Thủ Đức',
        wards: ['Phường Thảo Điền', 'Phường An Phú', 'Phường Hiệp Bình Chánh', 'Phường Linh Trung', 'Phường Linh Chiểu', 'Phường Tăng Nhơn Phú A', 'Phường Phước Long B']
      },
      {
        name: 'Quận Bình Thạnh',
        wards: ['Phường 1', 'Phường 2', 'Phường 12', 'Phường 15', 'Phường 19', 'Phường 21', 'Phường 25', 'Phường 26']
      },
      {
        name: 'Quận Phú Nhuận',
        wards: ['Phường 1', 'Phường 2', 'Phường 7', 'Phường 8', 'Phường 10', 'Phường 15']
      },
      {
        name: 'Quận Tân Bình',
        wards: ['Phường 1', 'Phường 2', 'Phường 4', 'Phường 12', 'Phường 13', 'Phường 15']
      },
      {
        name: 'Quận Gò Vấp',
        wards: ['Phường 1', 'Phường 3', 'Phường 5', 'Phường 7', 'Phường 10', 'Phường 11', 'Phường 16']
      }
    ]
  },
  {
    name: 'Đà Nẵng',
    districts: [
      {
        name: 'Quận Hải Châu',
        wards: ['Phường Hải Châu 1', 'Phường Hải Châu 2', 'Phường Thạch Thang', 'Phường Thanh Bình', 'Phường Thuận Phước', 'Phường Hòa Thuận Đông']
      },
      {
        name: 'Quận Thanh Khê',
        wards: ['Phường Tam Thuận', 'Phường Thanh Khê Đông', 'Phường Thanh Khê Tây', 'Phường Xuân Hà', 'Phường Tân Chính', 'Phường Vĩnh Trung']
      },
      {
        name: 'Quận Sơn Trà',
        wards: ['Phường An Hải Bắc', 'Phường An Hải Tây', 'Phường Mân Thái', 'Phường Phước Mỹ', 'Phường Thọ Quang']
      },
      {
        name: 'Quận Ngũ Hành Sơn',
        wards: ['Phường Mỹ An', 'Phường Khuê Mỹ', 'Phường Hòa Quý', 'Phường Hòa Hải']
      },
      {
        name: 'Quận Cẩm Lệ',
        wards: ['Phường Khuê Trung', 'Phường Hòa Thọ Đông', 'Phường Hòa Thọ Tây', 'Phường Hòa An', 'Phường Hòa Phát']
      }
    ]
  },
  {
    name: 'Hải Phòng',
    districts: [
      {
        name: 'Quận Hồng Bàng',
        wards: ['Phường Hạ Lý', 'Phường Hoàng Văn Thụ', 'Phường Minh Khai', 'Phường Phan Bội Châu', 'Phường Quán Toan']
      },
      {
        name: 'Quận Ngô Quyền',
        wards: ['Phường Cầu Đất', 'Phường Cầu Tre', 'Phường Đằng Giang', 'Phường Lạc Viên', 'Phường Lạch Tray', 'Phường Máy Tơ']
      },
      {
        name: 'Quận Lê Chân',
        wards: ['Phường An Biên', 'Phường An Dương', 'Phường Cát Dài', 'Phường Dư Hàng', 'Phường Hàng Kênh', 'Phường Niệm Nghĩa']
      }
    ]
  },
  {
    name: 'Cần Thơ',
    districts: [
      {
        name: 'Quận Ninh Kiều',
        wards: ['Phường An Bình', 'Phường An Cư', 'Phường An Hòa', 'Phường An Khánh', 'Phường Cái Khế', 'Phường Tân An', 'Phường Xuân Khánh']
      },
      {
        name: 'Quận Bình Thủy',
        wards: ['Phường An Thới', 'Phường Bình Thủy', 'Phường Bùi Hữu Nghĩa', 'Phường Trà An', 'Phường Trà Nóc']
      },
      {
        name: 'Quận Cái Răng',
        wards: ['Phường Ba Láng', 'Phường Hưng Phú', 'Phường Hưng Thạnh', 'Phường Lê Bình', 'Phường Phú Thứ']
      }
    ]
  },
  {
    name: 'Bình Dương',
    districts: [
      {
        name: 'Thành phố Thủ Dầu Một',
        wards: ['Phường Phú Hòa', 'Phường Phú Cường', 'Phường Phú Lợi', 'Phường Chánh Nghĩa', 'Phường Định Hòa']
      },
      {
        name: 'Thành phố Thuận An',
        wards: ['Phường Lái Thiêu', 'Phường An Phú', 'Phường Thuận Giao', 'Phường Bình Hòa', 'Phường Vĩnh Phú']
      },
      {
        name: 'Thành phố Dĩ An',
        wards: ['Phường Dĩ An', 'Phường Đông Hòa', 'Phường Tân Đông Hiệp', 'Phường An Bình']
      }
    ]
  },
  {
    name: 'Đồng Nai',
    districts: [
      {
        name: 'Thành phố Biên Hòa',
        wards: ['Phường Quyết Thắng', 'Phường Trung Dũng', 'Phường Tân Phong', 'Phường Thống Nhất', 'Phường Trảng Dài', 'Phường Tam Hiệp']
      },
      {
        name: 'Thành phố Long Khánh',
        wards: ['Phường Xuân An', 'Phường Xuân Bình', 'Phường Xuân Hòa', 'Phường Xuân Trung']
      }
    ]
  },
  {
    name: 'Thừa Thiên Huế',
    districts: [
      {
        name: 'Thành phố Huế',
        wards: ['Phường Vĩnh Ninh', 'Phường Phú Nhuận', 'Phường Phú Hội', 'Phường Thuận Thành', 'Phường Tây Lộc', 'Phường Kim Long']
      }
    ]
  },
  {
    name: 'Quảng Ninh',
    districts: [
      {
        name: 'Thành phố Hạ Long',
        wards: ['Phường Bãi Cháy', 'Phường Bạch Đằng', 'Phường Hồng Gai', 'Phường Cao Thắng', 'Phường Hùng Thắng']
      }
    ]
  }
];
