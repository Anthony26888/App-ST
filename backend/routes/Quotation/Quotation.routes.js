const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const { requireAuthStrict } = require("../../middleware/auth.js");
const { requireSession } = require("../../middleware/license.js");

const router = express.Router();
const uploadComponentPrice = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});
fs.mkdirSync(path.join(__dirname, "..", "..", "uploads", "quotations-tmp"), { recursive: true });
const uploadArchive = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) =>
      cb(null, path.join(__dirname, "..", "..", "uploads", "quotations-tmp")),
    filename: (req, file, cb) =>
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname || "")}`),
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if ([".zip", ".rar"].includes(ext)) return cb(null, true);
    cb(new Error("Chỉ chấp nhận file .zip hoặc .rar"));
  },
});

module.exports = (io) => {
  const controller =
    require("../../controllers/Quotation/Quotation.controller.js")(io);
  const componentPriceController =
    require("../../controllers/Quotation/QuotationComponentPrice.controller.js")(io);

  // ---------- Customers ----------
  router.get("/Customers", requireAuthStrict, requireSession(), controller.customers);

  // ---------- Sale settings ----------
  router.get("/SaleSettings", requireAuthStrict, requireSession(), controller.getSaleSettings);
  router.put("/SaleSettings", requireAuthStrict, requireSession(), controller.updateSaleSettings);

  // ---------- Price books ----------
  router.get("/PriceBook/List", requireAuthStrict, requireSession(), controller.listPriceBooks);
  router.get("/PriceBook/:id", requireAuthStrict, requireSession(), controller.getPriceBook);
  router.post("/PriceBook/Add", requireAuthStrict, requireSession(), controller.createPriceBook);
  router.put("/PriceBook/Edit/:id", requireAuthStrict, requireSession(), controller.updatePriceBook);
  router.delete("/PriceBook/Delete/:id", requireAuthStrict, requireSession(), controller.deletePriceBook);
  router.put("/PriceBook/:id/PadRates", requireAuthStrict, requireSession(), controller.upsertPadRates);
  router.put("/PriceBook/:id/TaxKeywords", requireAuthStrict, requireSession(), controller.upsertTaxKeywords);

  router.post("/PriceBook/:id/Group", requireAuthStrict, requireSession(), controller.createGroup);
  router.put("/PriceBook/Group/:groupId", requireAuthStrict, requireSession(), controller.updateGroup);
  router.delete("/PriceBook/Group/:groupId", requireAuthStrict, requireSession(), controller.deleteGroup);

  router.post("/PriceBook/:id/Override", requireAuthStrict, requireSession(), controller.createOverride);
  router.delete("/PriceBook/Override/:overrideId", requireAuthStrict, requireSession(), controller.deleteOverride);

  // ---------- Learned MPN pad/process ----------
  router.get("/Parts/Learned", requireAuthStrict, requireSession(), controller.learnedParts);
  router.put("/Parts/Learned/:id", requireAuthStrict, requireSession(), controller.updateLearnedPart);

  // ---------- BOM resolver ----------
  router.post("/ResolveBom", requireAuthStrict, requireSession(), controller.resolveBom);
  router.post("/AI/PadProcess", requireAuthStrict, requireSession(), controller.aiPadProcess);

  // ---------- Quotations ----------
  router.get(
    "/ExchangeRate/Vietcombank",
    requireAuthStrict,
    requireSession(),
    controller.getVietcombankRate,
  );
  router.get("/Quotes", requireAuthStrict, requireSession(), controller.listQuotes);
  router.post("/Quotes", requireAuthStrict, requireSession(), uploadArchive.single("archive"), controller.createQuote);
  router.get(
    "/Quotes/:id/Attachments/:attachmentId/download",
    requireAuthStrict,
    requireSession(),
    controller.downloadAttachment,
  );
  router.get("/Quotes/:id", requireAuthStrict, requireSession(), controller.getQuote);
  router.put("/Quotes/:id", requireAuthStrict, requireSession(), controller.updateQuote);
  router.put("/Quotes/:id/Info", requireAuthStrict, requireSession(), controller.updateQuoteInfo);
  router.delete("/Quotes/:id", requireAuthStrict, requireSession(), controller.deleteQuote);
  router.post("/Quotes/:id/Clone", requireAuthStrict, requireSession(), controller.cloneQuote);
  router.put("/Quotes/:id/Status", requireAuthStrict, requireSession(), controller.updateStatus);
  router.get("/Quotes/:id/Audit", requireAuthStrict, requireSession(), controller.getAudit);
  router.get("/Quotes/:id/Export", requireAuthStrict, requireSession(), controller.exportQuote);
  router.post("/Quotes/ExportConsolidated", requireAuthStrict, requireSession(), controller.exportConsolidatedQuotes);
  router.get(
    "/Quotes/:id/UnmappedExport",
    requireAuthStrict,
    requireSession(),
    controller.exportUnmapped,
  );

  // ---------- Giá linh kiện DigiKey ----------
  router.post(
    "/ComponentPrices/PreviewFetch",
    requireAuthStrict,
    requireSession(),
    componentPriceController.previewFetch,
  );
  router.get(
    "/Quotes/:id/ComponentPrices",
    requireAuthStrict,
    requireSession(),
    componentPriceController.get,
  );
  router.post(
    "/Quotes/:id/ComponentPrices/FetchDigiKey",
    requireAuthStrict,
    requireSession(),
    componentPriceController.fetchDigiKey,
  );
  router.post(
    "/Quotes/:id/ComponentPrices/Import",
    requireAuthStrict,
    requireSession(),
    uploadComponentPrice.single("file"),
    componentPriceController.importManual,
  );
  router.post(
    "/Quotes/:id/ComponentPrices/Manual",
    requireAuthStrict,
    requireSession(),
    componentPriceController.saveManual,
  );
  router.put(
    "/Quotes/:id/ComponentPrices/Manual/:priceId",
    requireAuthStrict,
    requireSession(),
    componentPriceController.saveManual,
  );
  router.put(
    "/Quotes/:id/ComponentPrices/ExchangeRate",
    requireAuthStrict,
    requireSession(),
    componentPriceController.updateExchangeRate,
  );
  router.put(
    "/Quotes/:id/ComponentPrices/PriceAdjust",
    requireAuthStrict,
    requireSession(),
    componentPriceController.updatePriceAdjust,
  );
  router.delete(
    "/Quotes/:id/ComponentPrices",
    requireAuthStrict,
    requireSession(),
    componentPriceController.remove,
  );
  router.get(
    "/Quotes/:id/ComponentPrices/Export",
    requireAuthStrict,
    requireSession(),
    componentPriceController.export,
  );

  return router;
};
