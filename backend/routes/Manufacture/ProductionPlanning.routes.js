const express = require("express");
const {
  requireAuthStrict,
  requirePlanningWriter,
  requirePlanningApprover,
} = require("../../middleware/auth.js");
const router = express.Router();

module.exports = (io) => {
  const controller =
    require("../../controllers/Manufacture/ProductionPlanning.controller.js")(io);
  const extended =
    require("../../controllers/Manufacture/ProductionPlanningExtended.controller.js")(io);

  // ===== Plans (read: mọi user đăng nhập; ghi: writer) =====
  router.get("/Plans", requireAuthStrict, controller.listPlans);
  router.get("/Orders", requireAuthStrict, controller.listOrders);
  router.post(
    "/Processes/Estimate",
    requirePlanningWriter,
    controller.estimateProcess,
  );
  router.post("/Plans/Add", requirePlanningWriter, controller.addPlan);
  router.get("/Plans/Detail/:id", requireAuthStrict, controller.getPlan);
  router.put("/Plans/Edit/:id", requirePlanningWriter, controller.updatePlan);
  router.delete("/Plans/Delete/:id", requirePlanningWriter, controller.deletePlan);
  router.post(
    "/Plans/Calculate/:id",
    requirePlanningWriter,
    controller.calculatePlan,
  );

  // ===== Submit + approval workflow =====
  router.post("/Plans/Submit/:id", requirePlanningWriter, controller.submitPlan);
  router.get(
    "/Plans/PendingApprovals",
    requirePlanningApprover,
    extended.listPendingApprovals,
  );
  router.post(
    "/Plans/:id/Transition",
    requirePlanningApprover,
    extended.transitionPlan,
  );
  router.get(
    "/Plans/:id/Approvals",
    requireAuthStrict,
    extended.listApprovals,
  );

  // ===== Versions =====
  router.get("/Plans/:id/Versions", requireAuthStrict, extended.listVersions);
  router.get(
    "/Plans/:id/Versions/:versionId",
    requireAuthStrict,
    extended.getVersion,
  );

  // ===== Simulations =====
  router.get(
    "/Plans/:id/Simulations",
    requireAuthStrict,
    extended.listSimulations,
  );
  router.post(
    "/Plans/:id/Simulations",
    requirePlanningWriter,
    extended.addSimulation,
  );
  router.delete(
    "/Plans/:id/Simulations/:simulationId",
    requirePlanningWriter,
    extended.deleteSimulation,
  );

  // ===== Actuals =====
  router.get("/Plans/:id/Actuals", requireAuthStrict, extended.listActuals);
  router.post("/Plans/:id/Actuals", requirePlanningWriter, extended.addActual);
  router.post(
    "/Plans/:id/Actuals/Analyze",
    requirePlanningWriter,
    controller.analyzeActuals,
  );
  router.delete(
    "/Plans/:id/Actuals/:actualId",
    requirePlanningWriter,
    extended.deleteActual,
  );

  // ===== Downtime =====
  router.get("/Plans/:id/Downtime", requireAuthStrict, extended.listDowntime);
  router.post(
    "/Plans/:id/Downtime",
    requirePlanningWriter,
    extended.addDowntime,
  );
  router.delete(
    "/Plans/:id/Downtime/:downtimeId",
    requirePlanningWriter,
    extended.deleteDowntime,
  );

  // ===== Workforce allocations =====
  router.get(
    "/Plans/:id/Allocations",
    requireAuthStrict,
    extended.listAllocations,
  );
  router.post(
    "/Plans/:id/Allocations",
    requirePlanningWriter,
    extended.addAllocation,
  );
  router.delete(
    "/Plans/:id/Allocations/:allocationId",
    requirePlanningWriter,
    extended.deleteAllocation,
  );

  // ===== Employee mapping (nghiệp vụ → công đoạn) =====
  router.post(
    "/Plans/:id/EmployeeMapping/Preview",
    requirePlanningWriter,
    extended.previewEmployeeMapping,
  );
  router.post(
    "/Plans/:id/EmployeeMapping/Apply",
    requirePlanningWriter,
    extended.applyEmployeeMapping,
  );
  router.post(
    "/Plans/:id/EmployeeMapping/AssignStation",
    requirePlanningWriter,
    extended.assignStationEmployee,
  );

  // ===== Shifts =====
  router.get("/Shifts", requireAuthStrict, extended.listShifts);
  router.post("/Shifts/Add", requirePlanningWriter, extended.addShift);
  router.put("/Shifts/Edit/:id", requirePlanningWriter, extended.updateShift);
  router.delete(
    "/Shifts/Delete/:id",
    requirePlanningWriter,
    extended.deleteShift,
  );

  // ===== Master data =====
  router.get("/Departments", requireAuthStrict, controller.listDepartments);
  router.post("/Departments/Add", requirePlanningWriter, controller.addDepartment);
  router.put(
    "/Departments/Edit/:id",
    requirePlanningWriter,
    controller.updateDepartment,
  );
  router.delete(
    "/Departments/Delete/:id",
    requirePlanningWriter,
    controller.deleteDepartment,
  );

  router.get("/Processes", requireAuthStrict, controller.listProcesses);
  router.post("/Processes/Add", requirePlanningWriter, controller.addProcess);
  router.put("/Processes/Edit/:id", requirePlanningWriter, controller.updateProcess);
  router.delete(
    "/Processes/Delete/:id",
    requirePlanningWriter,
    controller.deleteProcess,
  );
  router.get(
    "/Processes/:id/Stations",
    requireAuthStrict,
    controller.listStations,
  );
  router.post(
    "/Processes/:id/Stations/Add",
    requirePlanningWriter,
    controller.addStation,
  );
  router.put("/Stations/Edit/:id", requirePlanningWriter, controller.updateStation);
  router.delete(
    "/Stations/Delete/:id",
    requirePlanningWriter,
    controller.deleteStation,
  );

  router.get("/JobItems", requireAuthStrict, controller.listJobItems);
  router.post("/JobItems/Add", requirePlanningWriter, controller.addJobItem);
  router.put(
    "/JobItems/Edit/:id",
    requirePlanningWriter,
    controller.updateJobItem,
  );
  router.delete(
    "/JobItems/Delete/:id",
    requirePlanningWriter,
    controller.deleteJobItem,
  );

  router.get(
    "/ProcessTemplates",
    requireAuthStrict,
    controller.listProcessTemplates,
  );
  router.get(
    "/ProcessTemplates/:id",
    requireAuthStrict,
    controller.getProcessTemplate,
  );
  router.post(
    "/ProcessTemplates/Add",
    requirePlanningWriter,
    controller.addProcessTemplate,
  );
  router.put(
    "/ProcessTemplates/Edit/:id",
    requirePlanningWriter,
    controller.updateProcessTemplate,
  );
  router.delete(
    "/ProcessTemplates/Delete/:id",
    requirePlanningWriter,
    controller.deleteProcessTemplate,
  );

  router.get("/Employees", requireAuthStrict, controller.listEmployees);
  router.post("/Employees/Add", requirePlanningWriter, controller.addEmployee);
  router.put(
    "/Employees/Edit/:id",
    requirePlanningWriter,
    controller.updateEmployee,
  );
  router.delete(
    "/Employees/Delete/:id",
    requirePlanningWriter,
    controller.deleteEmployee,
  );

  return router;
};
