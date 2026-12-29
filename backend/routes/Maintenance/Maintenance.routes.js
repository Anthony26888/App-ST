const express = require("express");
const { requireAuthStrict } = require("../../middleware/auth.js");
const router = express.Router();

module.exports = (io) => {
  const controller =
    require("../../controllers/Maintenance/Maintenance.controller.js")(io);

  router.post("/Add-item",
    requireAuthStrict, controller.addItem);

  router.put("/Edit-item/:id",
    requireAuthStrict, controller.editItem);

  router.delete("/Delete-item/:id",
    requireAuthStrict, controller.deleteItem);

  router.get("/Export/LichSuMay/:id", requireAuthStrict, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const {
        buildMachineHistoryDocx,
      } = require("../../utils/machineHistoryDocx.js");
      const result = await buildMachineHistoryDocx(id);
      if (!result) {
        return res.status(404).json({ error: "Không tìm thấy thiết bị" });
      }
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${result.filename}"`,
      );
      res.send(result.buffer);
    } catch (error) {
      console.error("Export ly lịch thiết bị lỗi:", error);
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
