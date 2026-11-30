// Composables
import { createRouter, createWebHistory } from "vue-router";
import {
  canAccess,
  defaultPathFor,
} from "@/composables/useMenuPermissions.js";
import App from "@/layouts/default.vue";
import Login from "@/layouts/login.vue";
import PageCheck from "@/pages/Page-Check/Page-Check.vue";
import PageCreatePurchase from "@/pages/Page-Check/Page-CreatePurchase.vue";
import PagePurchaseDetail from "@/pages/Page-Check/Page-PurchaseDetail.vue";
import PageListProject from "@/pages/Page-Check/Page-List-Project.vue";
import PageCheckPnP from "@/pages/Page-Check/Page-Check-PnP.vue";
import PageWareHouse from "@/pages/Page-Warehouse/Page-WareHouse.vue";
import PageWareHouse2 from "@/pages/Page-Warehouse/Page-WareHouse-2.vue";
import PageOrders from "@/pages/Page-Orders/Page-Orders.vue";
import PageSetting from "@/pages/Page-Setting/Page-Setting.vue";
import PageLogin from "@/pages/Page-Setting/Page-Login.vue";
import PageUsers from "@/pages/Page-Setting/Page-Users.vue";
import PageLicense from "@/pages/Page-Setting/Page-License.vue";
import PageReg from "@/pages/Page-Setting/Page-Reg.vue";
import PageEditBom from "@/pages/Page-Check/Page-EditBom.vue";
import PageDetailOrders from "@/pages/Page-Orders/Page-DetailOrders.vue";
import PageProject from "@/pages/Page-Project/Page-Project.vue";
import PageOverview from "@/pages/Page-Project/Page-Overview.vue";
import PagePODetail from "@/pages/Page-Project/Page-DetailProjectPO.vue";
import PageMaintenance from "@/pages/Page-Maintenance/Page-Maintenance.vue";
import PageDetailMaintenance from "@/pages/Page-Maintenance/Page-DetailMaintenance.vue";
import PageMaintenanceSchedule from "@/pages/Page-Maintenance/Page-MaintenanceSchedule.vue";
import PageSparePartUsage from "@/pages/Page-Maintenance/Page-SparePartUsage.vue";
import PagePlanProduct from "@/pages/Page-Manufacture/Page-Manufacture.vue";
import PageDetailManufacture from "@/pages/Page-Manufacture/Page-DetailManufacture.vue";
import PageSummary from "@/pages/Page-Summary/Page-Summary.vue";
import PageListWork from "@/pages/Page-Manufacture/Page-ListWork.vue";
import PageAI from "@/pages/Page-AI-Chatbox/Page-AI.vue";
import PageDetailCounting from "@/pages/Page-Manufacture/Page-Detail-Couting.vue";
import PageDetailRW from "@/pages/Page-Manufacture/Page-DetailRW.vue";
import PageToDo from "@/pages/Page-To-Do/Page-To-Do.vue";
import PageListProjectQC from "@/pages/Page-Check-QC/Page-List-Project-QC.vue";
import PageCheckQC from "@/pages/Page-Check-QC/Page-Check-QC.vue";
import PageCheckImageQC from "@/pages/Page-Check-QC/Page-CheckImage-QC.vue";
import PageQuotation from "@/pages/Page-Quotation/Page-Quotation.vue";
import PageCreateQuotation from "@/pages/Page-Quotation/Page-CreateQuotation.vue";
import PageDetailQuotation from "@/pages/Page-Quotation/Page-DetailQuotation.vue";
import PagePriceBook from "@/pages/Page-Quotation/Page-PriceBook.vue";
import PageProductionPlanList from "@/pages/Page-ProductionPlanning/Page-ProductionPlanList.vue";
import PageProductionPlanCreate from "@/pages/Page-ProductionPlanning/Page-ProductionPlanCreate.vue";
import PageProductionPlanDetail from "@/pages/Page-ProductionPlanning/Page-ProductionPlanDetail.vue";
import PageProductionMasterData from "@/pages/Page-ProductionPlanning/Page-ProductionMasterData.vue";
import PageProductionPlanApprovals from "@/pages/Page-ProductionPlanning/Page-ProductionPlanApprovals.vue";

const routes = [
  {
    path: "/Trang-chủ",
    component: App,
    children: [
      {
        path: "/Tong-quan",
        name: "Overview",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageOverview,
      },
      {
        path: "/Du-an",
        name: "Project",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageProject,
      },
      {
        path: "/Du-an/Don-hang/:id",
        name: "PO_Detail",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PagePODetail,
      },
      {
        path: "/Kiem-tra-so-lieu",
        name: "Check",
        meta: { requiresAuth: true, section: 'Kiểm tra dữ liệu' },
        component: PageCheck,
      },
      {
        path: "/Kiem-tra-so-lieu/Tao-moi",
        name: "CreatePurchase",
        meta: { requiresAuth: true, section: 'Kiểm tra dữ liệu' },
        component: PageCreatePurchase,
      },
      {
        path: "/Kiem-tra-so-lieu/:id",
        name: "PurchaseDetail",
        meta: { requiresAuth: true, section: 'Kiểm tra dữ liệu' },
        component: PagePurchaseDetail,
      },
      {
        path: "/Chinh-sua-so-lieu",
        name: "EditCheck",
        meta: { requiresAuth: true, section: 'Kiểm tra dữ liệu' },
        component: PageEditBom,
      },
      {
        path: "/Danh-sach-pnp",
        name: "ListPnP",
        meta: { requiresAuth: true, section: 'Kiểm tra dữ liệu' },
        component: PageListProject,
      },
      {
        path: "/Kiem-tra-so-lieu-pnp/:id",
        name: "CheckPnP",
        meta: { requiresAuth: true },
        component: PageCheckPnP,
      },
      {
        path: "/Danh-sach-pnp-qc",
        name: "ListPnPQC",
        meta: { requiresAuth: true, section: 'Kiểm tra dữ liệu' },
        component: PageListProjectQC,
      },
      {
        path: "/Kiem-tra-pnp-qc/:id",
        name: "CheckPnPQC",
        meta: { requiresAuth: true, section: 'Kiểm tra dữ liệu' },
        component: PageCheckQC,
      },
      {
        path: "/Kiem-tra-image-qc/:id",
        name: "CheckImageQC",
        meta: { requiresAuth: true, section: 'Kiểm tra dữ liệu' },
        component: PageCheckImageQC,
      },
      {
        path: "/Bao-gia",
        name: "Quotation",
        meta: { requiresAuth: true, section: "Kinh doanh" },
        component: PageQuotation,
      },
      {
        path: "/Bao-gia/Tao-moi",
        name: "CreateQuotation",
        meta: { requiresAuth: true, section: "Kinh doanh" },
        component: PageCreateQuotation,
      },
      {
        path: "/Bao-gia/Bang-gia",
        name: "PriceBook",
        meta: { requiresAuth: true, section: "Kinh doanh" },
        component: PagePriceBook,
      },
      {
        path: "/Bao-gia/:id",
        name: "DetailQuotation",
        meta: { requiresAuth: true, section: "Kinh doanh" },
        component: PageDetailQuotation,
      },
      {
        path: "/Ton-kho",
        name: "WareHouse",
        meta: { requiresAuth: true, section: 'Kho' },
        component: PageWareHouse,
      },
      {
        path: "/Ton-kho-2",
        name: "WareHouse-2",
        meta: { requiresAuth: true, section: 'Kho' },
        component: PageWareHouse2,
      },
      {
        path: "/Don-hang",
        name: "Orders",
        meta: { requiresAuth: true, section: 'Kho' },
        component: PageOrders,
      },
      {
        path: "/Cai-dat/",
        name: "Setting",
        meta: { requiresAuth: true, section: 'Hệ thống' },
        component: PageSetting,
      },
      {
        path: "/Cai-dat/Danh-sach-thanh-vien",
        name: "Users",
        meta: { requiresAuth: true, section: 'Hệ thống' },
        component: PageUsers,
      },
      {
        path: "/Cai-dat/Dang-ky-thanh-vien",
        name: "Register",
        meta: { requiresAuth: true, section: 'Hệ thống' },
        component: PageReg,
      },
      {
        path: "/Cai-dat/Quan-ly-license",
        name: "License",
        meta: { requiresAuth: true, section: 'Hệ thống', requiresAdmin: true },
        component: PageLicense,
      },
      {
        path: "/Don-hang/:id",
        name: "DetailOrder",
        meta: { requiresAuth: true, section: 'Kho' },
        component: PageDetailOrders,
      },
      {
        path: "/Bao-tri",
        name: "Maintenance",
        meta: { requiresAuth: true, section: 'Bảo trì' },
        component: PageMaintenance,
      },
      {
        path: "/Bao-tri/Chi-tiet/:id",
        name: "DetailMaintenance",
        meta: { requiresAuth: true, section: 'Bảo trì' },
        component: PageDetailMaintenance,
      },
      {
        path: "/Bao-tri/Lich-bao-tri/:id",
        name: "MaintenanceSchedule",
        meta: { requiresAuth: true, section: 'Bảo trì' },
        component: PageMaintenanceSchedule,
      },
      {
        path: "/Bao-tri/Chi-tiet-su-dung-phu-tung/:id",
        name: "SparePartUsage",
        meta: { requiresAuth: true, section: 'Bảo trì' },
        component: PageSparePartUsage,
      },
      {
        path: "/San-xuat",
        name: "Manufacture",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PagePlanProduct,
      },
      {
        path: "/San-xuat/Chi-tiet/:id",
        name: "DetailManufacture",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageDetailManufacture,
      },
      {
        path: "/San-xuat/RW/:id",
        name: "DetailRW",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageDetailRW,
      },
      {
        path: "/San-xuat/:process/:id",
        name: "DetailList",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageDetailCounting,
      },
      {
        path: "/Ke-hoach-san-xuat",
        name: "ProductionPlanning",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageProductionPlanList,
      },
      {
        path: "/Ke-hoach-san-xuat/Tao-moi",
        name: "CreateProductionPlan",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageProductionPlanCreate,
      },
      {
        path: "/Ke-hoach-san-xuat/Danh-muc",
        name: "ProductionPlanningMasterData",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageProductionMasterData,
      },      {
        path: "/Ke-hoach-san-xuat/Duyet",
        name: "ProductionPlanningApprovals",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageProductionPlanApprovals,
      },
      {
        path: "/Ke-hoach-san-xuat/:id",
        name: "ProductionPlanDetail",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageProductionPlanDetail,
      },
      {
        path: "/Bao-cao-san-xuat",
        name: "Summary",
        meta: { requiresAuth: true, section: 'Sản xuất' },
        component: PageSummary,
      },
      {
        path: "/Danh-sach-cong-viec",
        name: "ListWork",
        meta: { requiresAuth: true, section: 'Công việc' },
        component: PageListWork,
      },
      {
        path: "/AI-Chatbox",
        name: "AIChatbox",
        meta: { requiresAuth: true },
        component: PageAI,
      },
      {
        path: "/Danh-sach-viec",
        name: "ListToDo",
        meta: { requiresAuth: true, section: 'Công việc' },
        component: PageToDo,
      },
    ],
  },
  {
    path: "/",
    component: Login,
    children: [
      {
        path: "",
        component: PageLogin,
      },
    ],
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    // always scroll to top
    return { top: 0 };
  },
});
// Route Guard: token + quyền theo section (1 nguồn duy nhất với Navigation).
// Route bị chặn với role thì đá về trang mặc định của role đó + cờ permDenied.
router.beforeEach((to, from, next) => {
  const isAuthenticated = !!localStorage.getItem("token");

  if (to.meta.requiresAuth && !isAuthenticated) {
    next("/");
    return;
  }
  const deny = (path) => {
    try {
      localStorage.setItem("permDenied", "1");
    } catch {
      /* bỏ qua */
    }
    next(path);
  };
  if (to.meta.requiresAdmin && localStorage.getItem("LevelUser") !== "Admin") {
    return deny(defaultPathFor(localStorage.getItem("LevelUser")));
  }
  if (
    to.meta.section &&
    !canAccess(localStorage.getItem("LevelUser"), to.meta.section)
  ) {
    return deny(defaultPathFor(localStorage.getItem("LevelUser")));
  }
  next();
});

export default router;
