import axios from "axios";

const URL = import.meta.env.VITE_API_URL;
const BASE = `${URL}/Manufacture/ProductionPlanning`;

export function useProductionPlanningApi() {
  const listPlans = async (params = {}) =>
    (await axios.get(`${BASE}/Plans`, { params })).data;

  const getPlan = async (id) =>
    (await axios.get(`${BASE}/Plans/Detail/${id}`)).data;

  const createPlan = async (payload) =>
    (await axios.post(`${BASE}/Plans/Add`, payload)).data;

  const updatePlan = async (id, payload) =>
    (await axios.put(`${BASE}/Plans/Edit/${id}`, payload)).data;

  const deletePlan = async (id) =>
    (await axios.delete(`${BASE}/Plans/Delete/${id}`)).data;

  const calculatePlan = async (id) =>
    (await axios.post(`${BASE}/Plans/Calculate/${id}`)).data;

  const submitPlan = async (id, payload = {}) =>
    (await axios.post(`${BASE}/Plans/Submit/${id}`, payload)).data;

  const listPendingApprovals = async () =>
    (await axios.get(`${BASE}/Plans/PendingApprovals`)).data;

  const transitionPlan = async (id, payload) =>
    (await axios.post(`${BASE}/Plans/${id}/Transition`, payload)).data;

  const listApprovals = async (id) =>
    (await axios.get(`${BASE}/Plans/${id}/Approvals`)).data;

  const listVersions = async (id) =>
    (await axios.get(`${BASE}/Plans/${id}/Versions`)).data;

  const getVersion = async (id, versionId) =>
    (await axios.get(`${BASE}/Plans/${id}/Versions/${versionId}`)).data;

  const listSimulations = async (id) =>
    (await axios.get(`${BASE}/Plans/${id}/Simulations`)).data;

  const addSimulation = async (id, payload) =>
    (await axios.post(`${BASE}/Plans/${id}/Simulations`, payload)).data;

  const deleteSimulation = async (id, simulationId) =>
    (await axios.delete(`${BASE}/Plans/${id}/Simulations/${simulationId}`)).data;

  const listActuals = async (id) =>
    (await axios.get(`${BASE}/Plans/${id}/Actuals`)).data;

  const addActual = async (id, payload) =>
    (await axios.post(`${BASE}/Plans/${id}/Actuals`, payload)).data;

  const analyzeActuals = async (id) =>
    (await axios.post(`${BASE}/Plans/${id}/Actuals/Analyze`)).data;

  const deleteActual = async (id, actualId) =>
    (await axios.delete(`${BASE}/Plans/${id}/Actuals/${actualId}`)).data;

  const listDowntime = async (id) =>
    (await axios.get(`${BASE}/Plans/${id}/Downtime`)).data;

  const addDowntime = async (id, payload) =>
    (await axios.post(`${BASE}/Plans/${id}/Downtime`, payload)).data;

  const deleteDowntime = async (id, downtimeId) =>
    (await axios.delete(`${BASE}/Plans/${id}/Downtime/${downtimeId}`)).data;

  const listAllocations = async (id) =>
    (await axios.get(`${BASE}/Plans/${id}/Allocations`)).data;

  const addAllocation = async (id, payload) =>
    (await axios.post(`${BASE}/Plans/${id}/Allocations`, payload)).data;

  const deleteAllocation = async (id, allocationId) =>
    (await axios.delete(`${BASE}/Plans/${id}/Allocations/${allocationId}`)).data;

  const listShifts = async () =>
    (await axios.get(`${BASE}/Shifts`)).data;

  const addShift = async (payload) =>
    (await axios.post(`${BASE}/Shifts/Add`, payload)).data;

  const updateShift = async (id, payload) =>
    (await axios.put(`${BASE}/Shifts/Edit/${id}`, payload)).data;

  const deleteShift = async (id) =>
    (await axios.delete(`${BASE}/Shifts/Delete/${id}`)).data;

  const listOrders = async () =>
    (await axios.get(`${BASE}/Orders`)).data;

  const listDepartments = async () =>
    (await axios.get(`${BASE}/Departments`)).data;
  const addDepartment = async (payload) =>
    (await axios.post(`${BASE}/Departments/Add`, payload)).data;

  const updateDepartment = async (id, payload) =>
    (await axios.put(`${BASE}/Departments/Edit/${id}`, payload)).data;

  const deleteDepartment = async (id) =>
    (await axios.delete(`${BASE}/Departments/Delete/${id}`)).data;

  const listJobItems = async () =>
    (await axios.get(`${BASE}/JobItems`)).data;

  const addJobItem = async (payload) =>
    (await axios.post(`${BASE}/JobItems/Add`, payload)).data;

  const updateJobItem = async (id, payload) =>
    (await axios.put(`${BASE}/JobItems/Edit/${id}`, payload)).data;

  const deleteJobItem = async (id) =>
    (await axios.delete(`${BASE}/JobItems/Delete/${id}`)).data;

  const listProcessTemplates = async () =>
    (await axios.get(`${BASE}/ProcessTemplates`)).data;

  const getProcessTemplate = async (id) =>
    (await axios.get(`${BASE}/ProcessTemplates/${id}`)).data;

  const addProcessTemplate = async (payload) =>
    (await axios.post(`${BASE}/ProcessTemplates/Add`, payload)).data;

  const updateProcessTemplate = async (id, payload) =>
    (await axios.put(`${BASE}/ProcessTemplates/Edit/${id}`, payload)).data;

  const deleteProcessTemplate = async (id) =>
    (await axios.delete(`${BASE}/ProcessTemplates/Delete/${id}`)).data;

  const listEmployees = async () =>
    (await axios.get(`${BASE}/Employees`)).data;

  const addEmployee = async (payload) =>
    (await axios.post(`${BASE}/Employees/Add`, payload)).data;

  const updateEmployee = async (id, payload) =>
    (await axios.put(`${BASE}/Employees/Edit/${id}`, payload)).data;

  const deleteEmployee = async (id) =>
    (await axios.delete(`${BASE}/Employees/Delete/${id}`)).data;

  const previewEmployeeMapping = async (id, payload = {}) =>
    (
      await axios.post(`${BASE}/Plans/${id}/EmployeeMapping/Preview`, payload)
    ).data;

  const applyEmployeeMapping = async (id, payload) =>
    (
      await axios.post(`${BASE}/Plans/${id}/EmployeeMapping/Apply`, payload)
    ).data;

  const assignStationEmployee = async (id, payload) =>
    (
      await axios.post(
        `${BASE}/Plans/${id}/EmployeeMapping/AssignStation`,
        payload,
      )
    ).data;

  const listProcesses = async () =>
    (await axios.get(`${BASE}/Processes`)).data;

  const addProcess = async (payload) =>
    (await axios.post(`${BASE}/Processes/Add`, payload)).data;

  const estimateProcessTime = async (payload) =>
    (await axios.post(`${BASE}/Processes/Estimate`, payload)).data;

  const updateProcess = async (id, payload) =>
    (await axios.put(`${BASE}/Processes/Edit/${id}`, payload)).data;

  const deleteProcess = async (id) =>
    (await axios.delete(`${BASE}/Processes/Delete/${id}`)).data;

  const listStations = async (processId) =>
    (await axios.get(`${BASE}/Processes/${processId}/Stations`)).data;

  const addStation = async (processId, payload) =>
    (await axios.post(`${BASE}/Processes/${processId}/Stations/Add`, payload))
      .data;

  const updateStation = async (id, payload) =>
    (await axios.put(`${BASE}/Stations/Edit/${id}`, payload)).data;

  const deleteStation = async (id) =>
    (await axios.delete(`${BASE}/Stations/Delete/${id}`)).data;

  return {
    listPlans,
    getPlan,
    createPlan,
    updatePlan,
    deletePlan,
    calculatePlan,
    submitPlan,
    listPendingApprovals,
    transitionPlan,
    listApprovals,
    listVersions,
    getVersion,
    listSimulations,
    addSimulation,
    deleteSimulation,
    listActuals,
    addActual,
    analyzeActuals,
    deleteActual,
    listDowntime,
    addDowntime,
    deleteDowntime,
    listAllocations,
    addAllocation,
    deleteAllocation,
    listShifts,
    addShift,
    updateShift,
    deleteShift,
    listOrders,
    listDepartments,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    listJobItems,
    addJobItem,
    updateJobItem,
    deleteJobItem,
    listProcessTemplates,
    getProcessTemplate,
    addProcessTemplate,
    updateProcessTemplate,
    deleteProcessTemplate,
    listEmployees,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    previewEmployeeMapping,
    applyEmployeeMapping,
    assignStationEmployee,
    listProcesses,
    addProcess,
    estimateProcessTime,
    updateProcess,
    deleteProcess,
    listStations,
    addStation,
    updateStation,
    deleteStation,
  };
}
