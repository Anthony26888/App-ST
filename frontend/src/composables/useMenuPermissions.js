/**
 * Nguồn phân quyền menu DUY NHẤT cho Navigation (desktop) + Toolbar (mobile).
 * Logic giữ nguyên 100% behavior cũ, chỉ gom về 1 file để không lệch nhau.
 */

const Url = import.meta.env.VITE_API_URL;

// ===== Danh mục menu desktop (nhóm theo section) =====
export const NAV_MENU_ITEMS = [
  {
    group: 'Kinh doanh',
    icon: 'mdi-file-document-edit-outline',
    title: 'Báo giá',
    value: 'Quotation',
    to: '/Bao-gia',
  },
  // {
  //   group: "Kinh doanh",
  //   icon: "mdi-tag-multiple-outline",
  //   title: "Bảng giá mẫu",
  //   value: "PriceBook",
  //   to: "/Bao-gia/Bang-gia",
  // },
  {
    group: 'Kinh doanh',
    icon: 'mdi-cart-outline',
    title: 'Đơn hàng mua',
    value: 'Check',
    to: '/Kiem-tra-so-lieu',
  },
  // {
  //   group: 'Kho',
  //   icon: 'mdi-shopping-outline',
  //   title: 'Tình trạng đơn hàng',
  //   value: 'Orders',
  //   to: '/Don-hang',
  // },
  {
    group: 'Kiểm tra dữ liệu',
    icon: 'mdi-package-variant-closed',
    title: 'Dữ liệu SMT',
    value: 'CheckPnP',
    to: '/Danh-sach-pnp',
  },
  {
    group: 'Kho',
    icon: 'mdi-warehouse',
    title: 'Tồn Kho',
    value: 'WareHouse',
    to: '/Ton-kho',
  },
  // {
  //   group: "Kho",
  //   icon: "mdi-warehouse",
  //   title: "Tồn Kho Misa",
  //   value: "WareHouse2",
  //   to: "/Ton-kho-2",
  // },
  {
    group: 'Sản xuất',
    icon: 'mdi-view-dashboard-outline',
    title: 'Tổng quan',
    value: 'Overview',
    to: '/Tong-quan',
  },
  {
    group: 'Sản xuất',
    icon: 'mdi-briefcase-outline',
    title: 'Dự án',
    value: 'Project',
    to: '/Du-an',
  },
  {
    group: 'Sản xuất',
    icon: 'mdi-calendar-clock-outline',
    title: 'Kế hoạch sản xuất',
    value: 'ProductionPlanning',
    to: '/Ke-hoach-san-xuat',
  },
  {
    group: 'Sản xuất',
    icon: 'mdi-factory',
    title: 'Sản xuất',
    value: 'Manufacture',
    to: '/San-xuat',
  },
  {
    group: 'Sản xuất',
    icon: 'mdi-file-chart-outline',
    title: 'Báo cáo',
    value: 'Summary',
    to: '/Bao-cao-san-xuat',
  },
  {
    group: 'Bảo trì',
    icon: 'mdi-wrench-outline',
    title: 'Quản lý thiết bị',
    value: 'Maintenance',
    to: '/Bao-tri',
  },
  {
    group: 'Công việc',
    icon: 'mdi-clipboard-list-outline',
    title: 'Danh sách công việc',
    value: 'ListWork',
    to: '/Danh-sach-viec',
  },
  {
    group: 'Hệ thống',
    icon: 'mdi-cog-outline',
    title: 'Cài đặt',
    value: 'Setting',
    to: '/Cai-dat',
  },
  {
    group: 'Hệ thống',
    icon: 'mdi-key-change',
    title: 'Quản lý License',
    value: 'License',
    to: '/Cai-dat/Quan-ly-license',
    adminOnly: true,
  },
];

// ===== Section desktop hiển thị theo Level (true = hiện) =====
// Giữ nguyên mapping cũ của Navigation.vue
const NAV_SECTIONS_BY_LEVEL = {
  'Quản lý kho': [2, 3],
  'Quản lý tổng': [1, 2, 3, 4, 5, 7],
  'Quản lý mua hàng ': [1, 2, 7],
  'Quản lý kinh doanh': [3, 7],
  'Quản lý kĩ thuật': [1, 3, 4, 5],
  'Quản lý sản xuất': [2, 3],
  'Kinh doanh': [3, 7],
  Admin: [1, 2, 3, 4, 5, 6, 7],
  __default: [1, 2, 3, 4, 6],
};

export const NAV_SECTION_ORDER = [
  'Kinh doanh',
  'Kiểm tra dữ liệu',
  'Kho',
  'Sản xuất',
  'Bảo trì',
  'Công việc',
  'Hệ thống',
];

export function getNavVisibleSections(levelUser) {
  const nums =
    NAV_SECTIONS_BY_LEVEL[levelUser] ?? NAV_SECTIONS_BY_LEVEL.__default;
  const map = {
    1: 'Kiểm tra dữ liệu',
    2: 'Kho',
    3: 'Sản xuất',
    4: 'Bảo trì',
    5: 'Công việc',
    6: 'Hệ thống',
    7: 'Kinh doanh',
  };
  return new Set(nums.map((n) => map[n]));
}

// Nguồn duy nhất: route/menu có section này thì role có được vào không?
// Route/menu không gắn section (= trang hệ thống) thì chỉ cần đăng nhập.
export function canAccess(levelUser, section) {
  if (!section) return true;
  return getNavVisibleSections(levelUser).has(section);
}

// Trang mặc định khi bị chặn (trang đầu tiên của section đầu tiên được phép)
export function defaultPathFor(levelUser) {
  const order =
    levelUser === 'Admin' ||
    levelUser === 'Quản lý kinh doanh' ||
    levelUser === 'Kinh doanh'
      ? [
          'Kinh doanh',
          'Sản xuất',
          'Kho',
          'Kiểm tra dữ liệu',
          'Bảo trì',
          'Công việc',
          'Hệ thống',
        ]
      : [
          'Sản xuất',
          'Kho',
          'Kiểm tra dữ liệu',
          'Bảo trì',
          'Công việc',
          'Hệ thống',
          'Kinh doanh',
        ];
  const visible = getNavVisibleSections(levelUser);
  for (const section of order) {
    if (!visible.has(section)) continue;
    const item = NAV_MENU_ITEMS.find((i) => i.group === section);
    if (item) return item.to;
  }
  return '/Du-an';
}

// ===== Lấy Level user (dùng chung) =====
export async function fetchUserLevel() {
  const username = localStorage.getItem('Username');
  const res = await fetch(`${Url}/All-Users/${username}`);
  const detail = await res.json();
  return detail[0].Level;
}
