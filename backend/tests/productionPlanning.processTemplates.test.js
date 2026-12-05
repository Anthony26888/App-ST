const fs = require("fs");
const path = require("path");

const tempDbPath = path.join(
  "/var/folders/fr/qr7bthmx39sbvptr1r07by8r0000gn/T/opencode",
  "appst-pp-process-templates-test.db",
);
process.env.DB_PATH = tempDbPath;

try {
  fs.unlinkSync(tempDbPath);
} catch {
  // ignore missing file
}

const controller = require("../controllers/Manufacture/ProductionPlanning.controller.js")({
  emit: () => {},
});
const db = require("../database.js");

function fakeRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

async function addJob(code, name) {
  const res = fakeRes();
  await controller.addJobItem(
    {
      body: {
        code,
        name,
        work_type: "MANUAL",
        is_active: 1,
      },
    },
    res,
  );
  expect(res.statusCode).toBe(200);
  return res.body.id;
}

afterAll(async () => {
  await new Promise((resolve) => db.close(resolve));
});

describe("Production Planning - quy trình chuẩn", () => {
  let jobA;
  let jobB;
  let jobC;

  beforeAll(async () => {
    jobA = await addJob("NV-TPL-A", "Công đoạn A");
    jobB = await addJob("NV-TPL-B", "Công đoạn B");
    jobC = await addJob("NV-TPL-C", "Công đoạn C");
  });

  test("thêm, đọc và cập nhật thứ tự bước", async () => {
    const addRes = fakeRes();
    await controller.addProcessTemplate(
      {
        body: {
          code: "RT-TPL",
          name: "Quy trình mẫu",
          description: "Dùng cho test",
          is_active: 1,
          items: [
            { job_item_id: jobC },
            { job_item_id: jobA },
            { job_item_id: jobB },
          ],
        },
      },
      addRes,
    );
    expect(addRes.statusCode).toBe(200);

    const listRes = fakeRes();
    await controller.listProcessTemplates({}, listRes);
    expect(listRes.statusCode).toBe(200);
    const template = listRes.body.find((item) => item.code === "RT-TPL");
    expect(template.item_count).toBe(3);
    expect(template.items.map((item) => item.job_item_id)).toEqual([
      jobC,
      jobA,
      jobB,
    ]);

    const detailRes = fakeRes();
    await controller.getProcessTemplate({ params: { id: template.id } }, detailRes);
    expect(detailRes.body.name).toBe("Quy trình mẫu");

    const updateRes = fakeRes();
    await controller.updateProcessTemplate(
      {
        params: { id: template.id },
        body: {
          code: "RT-TPL",
          name: "Quy trình mẫu 2",
          is_active: 1,
          items: [
            { job_item_id: jobB },
            { job_item_id: jobC },
            { job_item_id: jobA },
          ],
        },
      },
      updateRes,
    );
    expect(updateRes.statusCode).toBe(200);

    const afterRes = fakeRes();
    await controller.getProcessTemplate({ params: { id: template.id } }, afterRes);
    expect(afterRes.body.name).toBe("Quy trình mẫu 2");
    expect(afterRes.body.items.map((item) => item.job_item_id)).toEqual([
      jobB,
      jobC,
      jobA,
    ]);

    const deleteJobRes = fakeRes();
    await controller.deleteJobItem({ params: { id: jobA } }, deleteJobRes);
    expect(deleteJobRes.statusCode).toBe(400);

    const deleteTemplateRes = fakeRes();
    await controller.deleteProcessTemplate(
      { params: { id: template.id } },
      deleteTemplateRes,
    );
    expect(deleteTemplateRes.statusCode).toBe(200);

    const afterDeleteRes = fakeRes();
    await controller.getProcessTemplate({ params: { id: template.id } }, afterDeleteRes);
    expect(afterDeleteRes.statusCode).toBe(404);
  });

  test("từ chối nghiệp vụ không tồn tại", async () => {
    const res = fakeRes();
    await controller.addProcessTemplate(
      {
        body: {
          code: "RT-TPL-BAD",
          name: "Quy trình sai",
          items: [{ job_item_id: 999999 }],
        },
      },
      res,
    );
    expect(res.statusCode).toBe(400);
  });
});