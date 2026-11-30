jest.mock("../services/ProductionPlanning/appSettings.service.js", () => ({
  getAiSettings: jest.fn(),
}));

jest.mock("../services/ProductionPlanning/aiEstimate.service.js", () => {
  const actual = jest.requireActual(
    "../services/ProductionPlanning/aiEstimate.service.js",
  );
  return {
    ...actual,
    callProvider: jest.fn(),
  };
});

const {
  getAiSettings,
} = require("../services/ProductionPlanning/appSettings.service.js");
const {
  callProvider,
} = require("../services/ProductionPlanning/aiEstimate.service.js");
const {
  DEFAULT_CONFIDENCE,
  AiPadProcessError,
  suggestPadProcess,
} = require("../services/Quotation/aiPadProcess.service.js");

function aiSettings(overrides = {}) {
  return {
    enabled: true,
    api_key: "test-key",
    provider: "groq",
    model: "test-model",
    ...overrides,
  };
}

describe("quotation aiPadProcess", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getAiSettings.mockResolvedValue(aiSettings());
  });

  test("maps valid suggestions by line_no", async () => {
    callProvider.mockResolvedValue(
      JSON.stringify({
        items: [
          {
            line_no: 1,
            pad_count: 32,
            process_code: "SMT",
            confidence: 0.92,
            reason: "QFN-32",
          },
        ],
      }),
    );

    const result = await suggestPadProcess({
      items: [
        {
          line_no: 1,
          mpn: "STM32",
          description: "QFN-32",
          package: "QFN",
        },
      ],
    });

    expect(result.items).toEqual([
      {
        line_no: 1,
        pad_count: 32,
        process_code: "SMT",
        confidence: 0.92,
        reason: "QFN-32",
      },
    ]);
    expect(result.warnings).toEqual([]);
    expect(callProvider).toHaveBeenCalledTimes(1);
    expect(callProvider).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "groq" }),
      expect.any(String),
      expect.any(String),
      { maxTokens: 4000, temperature: 0.1 },
    );
  });

  test("accepts a top-level array response", async () => {
    callProvider.mockResolvedValue(
      JSON.stringify([
        {
          line_no: 1,
          pad_count: 8,
          process_code: "HAND",
          confidence: 0.9,
        },
      ]),
    );

    const result = await suggestPadProcess({
      items: [{ line_no: 1, mpn: "CONN", description: "Header 1x8" }],
    });

    expect(result.items[0]).toMatchObject({
      line_no: 1,
      pad_count: 8,
      process_code: "HAND",
    });
  });

  test("accepts field aliases and defaults missing confidence", async () => {
    callProvider.mockResolvedValue(
      JSON.stringify({
        items: [
          {
            stt: 4,
            so_pad: "12 pins",
            process: "hand soldering",
          },
        ],
      }),
    );

    const result = await suggestPadProcess({
      items: [{ line_no: 4, mpn: "PART-4", description: "THT part" }],
    });

    expect(result.items[0]).toEqual({
      line_no: 4,
      pad_count: 12,
      process_code: "HAND",
      confidence: DEFAULT_CONFIDENCE,
      reason: "",
    });
  });

  test("retries once when the first response is invalid JSON", async () => {
    callProvider
      .mockResolvedValueOnce("không phải json")
      .mockResolvedValueOnce(
        JSON.stringify({
          items: [
            {
              line_no: 1,
              pad_count: 4,
              process_code: "SMT",
              confidence: 0.8,
            },
          ],
        }),
      );

    const result = await suggestPadProcess({
      items: [{ line_no: 1, mpn: "SOT23", description: "SOT-23" }],
    });

    expect(callProvider).toHaveBeenCalledTimes(2);
    expect(result.items).toHaveLength(1);
    expect(result.warnings).toEqual([]);
  });

  test("ignores PICK and invalid pad counts", async () => {
    callProvider.mockResolvedValue(
      JSON.stringify({
        items: [
          {
            line_no: 2,
            pad_count: 8,
            process_code: "PICK",
            confidence: 0.8,
          },
          {
            line_no: 3,
            pad_count: -1,
            process_code: "HAND",
            confidence: 0.9,
          },
        ],
      }),
    );

    const result = await suggestPadProcess({
      items: [
        { line_no: 2, mpn: "A" },
        { line_no: 3, mpn: "B" },
      ],
    });

    expect(result.items).toEqual([
      {
        line_no: 2,
        pad_count: 8,
        process_code: "",
        confidence: 0.8,
        reason: "",
      },
      {
        line_no: 3,
        pad_count: null,
        process_code: "HAND",
        confidence: 0.9,
        reason: "",
      },
    ]);
  });

  test("reports INVALID_PAD when pad and process are unusable", async () => {
    callProvider.mockResolvedValue(
      JSON.stringify({ items: [{ line_no: 1, pad_count: -1 }] }),
    );

    const result = await suggestPadProcess({
      items: [{ line_no: 1, mpn: "A" }],
    });

    expect(result.items).toEqual([]);
    expect(result.warnings[0]).toMatchObject({
      line_no: 1,
      code: "INVALID_PAD",
      message: expect.stringContaining("số pad"),
    });
  });

  test("does not retry provider errors", async () => {
    callProvider.mockRejectedValueOnce(new Error("timeout"));

    const result = await suggestPadProcess({
      items: [{ line_no: 7, mpn: "A" }],
    });

    expect(callProvider).toHaveBeenCalledTimes(1);
    expect(result.items).toEqual([]);
    expect(result.warnings).toEqual([
      {
        line_no: 7,
        code: "PROVIDER_ERROR",
        message: expect.stringContaining("AI provider lỗi"),
      },
    ]);
  });

  test("throws when AI is disabled or missing API key", async () => {
    getAiSettings.mockResolvedValueOnce(aiSettings({ enabled: false }));
    await expect(
      suggestPadProcess({ items: [{ line_no: 1, mpn: "A" }] }),
    ).rejects.toThrow(AiPadProcessError);

    getAiSettings.mockResolvedValueOnce(aiSettings({ api_key: "" }));
    await expect(
      suggestPadProcess({ items: [{ line_no: 1, mpn: "A" }] }),
    ).rejects.toThrow("Chưa cấu hình API key AI");
  });

  test("skips DNP and unit con items", async () => {
    const result = await suggestPadProcess({
      items: [
        { line_no: 1, mpn: "A", dnp: 1 },
        { line_no: 2, mpn: "B", unit: "con" },
      ],
    });

    expect(result.items).toEqual([]);
    expect(callProvider).not.toHaveBeenCalled();
  });

  test("returns INVALID_JSON warning after two failed parses", async () => {
    callProvider.mockResolvedValue("không phải json");

    const result = await suggestPadProcess({
      items: [{ line_no: 7, mpn: "A" }],
    });

    expect(callProvider).toHaveBeenCalledTimes(2);
    expect(result.items).toEqual([]);
    expect(result.warnings).toEqual([
      {
        line_no: 7,
        code: "INVALID_JSON",
        message: expect.stringContaining("AI trả JSON không hợp lệ"),
      },
    ]);
  });

  test("splits more than 10 items into batches", async () => {
    callProvider.mockImplementation(async (_settings, userPrompt) => {
      const json = userPrompt
        .split("Dữ liệu BOM cần phân tích:\n")[1]
        .split("\n\nTrả về")[0];
      const batch = JSON.parse(json);
      return JSON.stringify({
        items: batch.map((item) => ({
          line_no: item.line_no,
          pad_count: 2,
          process_code: "SMT",
          confidence: 0.9,
        })),
      });
    });

    const items = Array.from({ length: 11 }, (_, index) => ({
      line_no: index + 1,
      mpn: `MPN-${index + 1}`,
    }));

    await suggestPadProcess({ items });

    expect(callProvider).toHaveBeenCalledTimes(2);
  });
});
