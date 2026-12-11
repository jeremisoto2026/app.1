jest.mock("../lib/payments", () => {
  class HttpError extends Error {
    constructor(statusCode, message) {
      super(message);
      this.statusCode = statusCode;
    }
  }
  return {
    HttpError,
    sendJson: jest.fn(),
    requirePost: jest.fn(),
    requireFirebaseUser: jest.fn(),
    getDocument: jest.fn(),
    listDocuments: jest.fn(),
    commitWrites: jest.fn(),
    documentName: jest.fn(),
    toFields: jest.fn(),
    assertPaymentConfiguration: jest.fn(),
    getPaymentConstants: jest.fn(),
    activateProWithPayment: jest.fn(),
    rpc: jest.fn(),
    errorResponse: jest.fn(),
    PAYMENT_DURATION_MS: 30 * 60 * 1000,
    BSC_USDT_CONTRACT: "0x55d398326f99059ff775485246999027b3197955",
    TRANSFER_TOPIC: "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
    USDT_DECIMALS: 18,
    REQUIRED_BSC_CONFIRMATIONS: 12,
    DEFAULT_RECEIVER_ADDRESS: "0x4c64b783f1babc0a2fe62f174873f415393c2269",
  };
});

jest.mock("../lib/payment-reference", () => ({
  getPaymentTransactionReferencePath: jest.fn(),
  getLegacyPaymentTransactionPath: jest.fn(),
}));

const payments = require("../lib/payments");
const paymentReference = require("../lib/payment-reference");
const createInvoice = require("../api/payments/blockchain/create-invoice");
const verifyPayment = require("../api/payments/blockchain/verify");

const RECEIVER = "0x4c64b783f1babc0a2fe62f174873f415393c2269";
const PAYER = "0x" + "1".repeat(40);
const ATTACKER_WALLET = "0x" + "2".repeat(40);
const PAYMENT_ID = "a".repeat(32);
const OTHER_PAYMENT_ID = "b".repeat(32);
const TX_HASH = "0x" + "c".repeat(64);

const topicFor = (address) => "0x" + "0".repeat(24) + address.slice(2);

function setUpPaymentMocks() {
  payments.requirePost.mockReturnValue(true);
  payments.requireFirebaseUser.mockResolvedValue({ sub: "user-a" });
  payments.sendJson.mockImplementation((res, status, payload) => {
    res.statusCode = status;
    res.body = payload;
    return res;
  });
  payments.errorResponse.mockImplementation((res, error) => {
    res.statusCode = error.statusCode || 500;
    res.body = { error: error.message };
    return res;
  });
  payments.documentName.mockImplementation((path) => "doc:" + path);
  payments.toFields.mockImplementation((data) => data);
  payments.getPaymentConstants.mockReturnValue({
    priceUsd: 15,
    amount: 15,
    currency: "USDT",
    providerAddress: RECEIVER,
    network: "BNB Smart Chain (BEP20)",
    chainId: 56,
    tokenContract: payments.BSC_USDT_CONTRACT,
    tokenDecimals: 18,
  });
  payments.listDocuments.mockResolvedValue([]);
  payments.commitWrites.mockResolvedValue({});
  payments.activateProWithPayment.mockResolvedValue({ expiresAt: "2027-01-10T00:00:00.000Z" });
  paymentReference.getPaymentTransactionReferencePath.mockReturnValue("paymentTransactions/hmac");
  paymentReference.getLegacyPaymentTransactionPath.mockReturnValue("paymentTransactions/legacy");
}

const originalPaymentsEnabled = process.env.PAYMENTS_ENABLED;
beforeAll(() => { process.env.PAYMENTS_ENABLED = "true"; });
afterAll(() => {
  if (originalPaymentsEnabled === undefined) delete process.env.PAYMENTS_ENABLED;
  else process.env.PAYMENTS_ENABLED = originalPaymentsEnabled;
});

describe("BEP20 invoice creation during the free beta", () => {
  test("refuses new payment orders while PAYMENTS_ENABLED is not true", async () => {
    jest.clearAllMocks();
    setUpPaymentMocks();
    process.env.PAYMENTS_ENABLED = "";
    try {
      const res = {};
      await createInvoice({ method: "POST", body: { mode: "exchange" } }, res);
      expect(res.statusCode).toBe(403);
      expect(res.body.error).toContain("beta gratuita");
      expect(payments.commitWrites).not.toHaveBeenCalled();
    } finally {
      process.env.PAYMENTS_ENABLED = "true";
    }
  });
});

describe("BEP20 invoice creation binds the sender wallet", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setUpPaymentMocks();
    payments.getDocument.mockImplementation(async (path) =>
      path === "users/user-a" ? { data: { uid: "user-a" } } : null
    );
  });

  test("requires a valid sender wallet before creating an order", async () => {
    const res = {};
    await createInvoice({ method: "POST", body: { senderAddress: "0x123" } }, res);

    expect(res.statusCode).toBe(400);
    expect(payments.commitWrites).not.toHaveBeenCalled();
  });

  test("stores the sender and reserves it atomically with the order", async () => {
    const res = {};
    await createInvoice({ method: "POST", body: { senderAddress: PAYER.toUpperCase().replace("0X", "0x") } }, res);

    expect(res.statusCode).toBe(201);
    expect(res.body).toMatchObject({ amount: 15, amountMode: "fixed_15_sender_v1", senderAddress: PAYER });
    const [writes] = payments.commitWrites.mock.calls[0];
    expect(writes).toHaveLength(2);
    expect(writes[0].update.fields).toMatchObject({ senderAddress: PAYER, amountMode: "fixed_15_sender_v1" });
    expect(writes[1].update.name).toBe("doc:blockchainSenderIndex/" + PAYER);
    expect(writes[1].update.fields).toMatchObject({ uid: "user-a", senderAddress: PAYER });
    expect(writes[1].currentDocument).toEqual({ exists: false });
  });

  test("refuses a wallet that another user holds in a live pending order", async () => {
    payments.getDocument.mockImplementation(async (path) => {
      if (path === "users/user-a") return { data: { uid: "user-a" } };
      if (path === "blockchainSenderIndex/" + PAYER) {
        return {
          updateTime: "index-version",
          data: { uid: "victim", paymentId: OTHER_PAYMENT_ID, expiresAt: new Date(Date.now() + 600000).toISOString() },
        };
      }
      if (path === "users/victim/payments/" + OTHER_PAYMENT_ID) return { data: { status: "pending" } };
      return null;
    });
    const res = {};
    await createInvoice({ method: "POST", body: { senderAddress: PAYER } }, res);

    expect(res.statusCode).toBe(409);
    expect(payments.commitWrites).not.toHaveBeenCalled();
  });

  test("takes over an expired reservation with an updateTime precondition", async () => {
    payments.getDocument.mockImplementation(async (path) => {
      if (path === "users/user-a") return { data: { uid: "user-a" } };
      if (path === "blockchainSenderIndex/" + PAYER) {
        return {
          updateTime: "index-version",
          data: { uid: "someone", paymentId: OTHER_PAYMENT_ID, expiresAt: new Date(Date.now() - 1000).toISOString() },
        };
      }
      return null;
    });
    const res = {};
    await createInvoice({ method: "POST", body: { senderAddress: PAYER } }, res);

    expect(res.statusCode).toBe(201);
    const [writes] = payments.commitWrites.mock.calls[0];
    expect(writes[1].currentDocument).toEqual({ updateTime: "index-version" });
  });

  test("does not reuse a pending order created without a sender wallet", async () => {
    payments.listDocuments.mockResolvedValue([{
      data: {
        paymentId: OTHER_PAYMENT_ID,
        provider: "blockchain_bep20",
        status: "pending",
        amountMode: "fixed_15_v1",
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      },
    }]);
    const res = {};
    await createInvoice({ method: "POST", body: { senderAddress: PAYER } }, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.paymentId).not.toBe(OTHER_PAYMENT_ID);
  });
});

describe("BEP20 verification only accepts the declared sender", () => {
  const createdAt = new Date(Date.now() - 10 * 60 * 1000);
  const expiresAt = new Date(createdAt.getTime() + 30 * 60 * 1000);

  const pendingPayment = (overrides = {}) => ({
    updateTime: "payment-version",
    data: {
      uid: "user-a",
      paymentId: PAYMENT_ID,
      provider: "blockchain_bep20",
      status: "pending",
      amount: 15,
      amountUnits8: 1500000000,
      amountMode: "fixed_15_sender_v1",
      senderAddress: ATTACKER_WALLET,
      recipient: RECEIVER,
      tokenContract: payments.BSC_USDT_CONTRACT,
      chainId: 56,
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      ...overrides,
    },
  });

  const mockChainTransfer = (from) => {
    const units = 15n * 10n ** 18n;
    payments.rpc.mockImplementation(async (method) => {
      if (method === "eth_getTransactionReceipt") {
        return {
          transactionHash: TX_HASH,
          status: "0x1",
          blockNumber: "0x64",
          logs: [{
            address: payments.BSC_USDT_CONTRACT,
            topics: [payments.TRANSFER_TOPIC, topicFor(from), topicFor(RECEIVER)],
            data: "0x" + units.toString(16),
          }],
        };
      }
      if (method === "eth_getBlockByNumber") {
        return { timestamp: "0x" + Math.floor((createdAt.getTime() + 60000) / 1000).toString(16) };
      }
      if (method === "eth_chainId") return "0x38";
      if (method === "eth_blockNumber") return "0x80";
      return null;
    });
  };

  const usePayment = (payment) => {
    payments.getDocument.mockImplementation(async (path) => {
      if (path === "users/user-a") return { data: { uid: "user-a" } };
      if (path === "users/user-a/payments/" + PAYMENT_ID) return payment;
      return null;
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    setUpPaymentMocks();
  });

  test("rejects another customer's 15 USDT transfer claimed from a different wallet", async () => {
    usePayment(pendingPayment());
    mockChainTransfer(PAYER);
    const res = {};
    await verifyPayment({ method: "POST", body: { paymentId: PAYMENT_ID, txHash: TX_HASH } }, res);

    expect(res.statusCode).toBe(400);
    expect(payments.activateProWithPayment).not.toHaveBeenCalled();
  });

  test("activates Pro for a transfer sent from the declared wallet", async () => {
    usePayment(pendingPayment({ senderAddress: PAYER }));
    mockChainTransfer(PAYER);
    const res = {};
    await verifyPayment({ method: "POST", body: { paymentId: PAYMENT_ID, txHash: TX_HASH } }, res);

    expect(res.statusCode).toBe(200);
    expect(payments.activateProWithPayment).toHaveBeenCalledTimes(1);
  });

  test("no longer verifies unbound fixed orders automatically", async () => {
    usePayment(pendingPayment({ amountMode: "fixed_15_v1", senderAddress: undefined }));
    mockChainTransfer(PAYER);
    const res = {};
    await verifyPayment({ method: "POST", body: { paymentId: PAYMENT_ID, txHash: TX_HASH } }, res);

    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/soporte/);
    expect(payments.rpc).not.toHaveBeenCalled();
    expect(payments.activateProWithPayment).not.toHaveBeenCalled();
  });
});

describe("BEP20 orders paid from an exchange", () => {
  const createdAt = new Date(Date.now() - 10 * 60 * 1000);
  const expiresAt = new Date(createdAt.getTime() + 30 * 60 * 1000);
  const blockTimeMs = createdAt.getTime() + 60000;
  const EXCHANGE_HOT_WALLET = "0x" + "3".repeat(40);

  const exchangePayment = () => ({
    updateTime: "payment-version",
    data: {
      uid: "user-a",
      paymentId: PAYMENT_ID,
      provider: "blockchain_bep20",
      status: "pending",
      amount: 15,
      amountUnits8: 1500000000,
      amountMode: "fixed_15_exchange_v1",
      recipient: RECEIVER,
      tokenContract: payments.BSC_USDT_CONTRACT,
      chainId: 56,
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    },
  });

  const mockTransfer = (from, units = 15n * 10n ** 18n) => {
    payments.rpc.mockImplementation(async (method) => {
      if (method === "eth_getTransactionReceipt") {
        return {
          transactionHash: TX_HASH,
          status: "0x1",
          blockNumber: "0x64",
          logs: [{
            address: payments.BSC_USDT_CONTRACT,
            topics: [payments.TRANSFER_TOPIC, topicFor(from), topicFor(RECEIVER)],
            data: "0x" + units.toString(16),
          }],
        };
      }
      if (method === "eth_getBlockByNumber") return { timestamp: "0x" + Math.floor(blockTimeMs / 1000).toString(16) };
      if (method === "eth_chainId") return "0x38";
      if (method === "eth_blockNumber") return "0x80";
      return null;
    });
  };

  const useDocuments = (extra = {}) => {
    payments.getDocument.mockImplementation(async (path) => {
      if (path === "users/user-a") return { data: { uid: "user-a" } };
      if (path === "users/user-a/payments/" + PAYMENT_ID) return exchangePayment();
      return extra[path] || null;
    });
  };

  const verify = async () => {
    const res = {};
    await verifyPayment({ method: "POST", body: { paymentId: PAYMENT_ID, txHash: TX_HASH } }, res);
    return res;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    setUpPaymentMocks();
  });

  test("creates an exchange order without a sender wallet or reservation", async () => {
    useDocuments();
    const res = {};
    await createInvoice({ method: "POST", body: { mode: "exchange" } }, res);

    expect(res.statusCode).toBe(201);
    expect(res.body).toMatchObject({ amount: 15, amountMode: "fixed_15_exchange_v1" });
    expect(res.body.senderAddress).toBeUndefined();
    const [writes] = payments.commitWrites.mock.calls[0];
    expect(writes).toHaveLength(1);
    expect(writes[0].update.fields).toMatchObject({ amountMode: "fixed_15_exchange_v1", status: "pending" });
    expect(writes[0].update.fields.senderAddress).toBeUndefined();
  });

  test("does not hand a pending own-wallet order to an exchange request", async () => {
    useDocuments();
    payments.listDocuments.mockResolvedValue([{
      data: {
        paymentId: OTHER_PAYMENT_ID,
        provider: "blockchain_bep20",
        status: "pending",
        amountMode: "fixed_15_sender_v1",
        senderAddress: PAYER,
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      },
    }]);
    const res = {};
    await createInvoice({ method: "POST", body: { mode: "exchange" } }, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.paymentId).not.toBe(OTHER_PAYMENT_ID);
    expect(res.body.amountMode).toBe("fixed_15_exchange_v1");
  });

  test("activates Pro for a 15 USDT withdrawal from an exchange hot wallet", async () => {
    useDocuments();
    mockTransfer(EXCHANGE_HOT_WALLET);
    const res = await verify();

    expect(res.statusCode).toBe(200);
    expect(payments.activateProWithPayment).toHaveBeenCalledTimes(1);
    const [{ paymentUpdate }] = payments.activateProWithPayment.mock.calls[0];
    expect(paymentUpdate).toMatchObject({ status: "paid", txHash: TX_HASH, fromAddress: EXCHANGE_HOT_WALLET });
  });

  test("refuses a transfer from a wallet another account reserved for that time", async () => {
    useDocuments({
      ["blockchainSenderIndex/" + PAYER]: {
        data: {
          uid: "victim",
          paymentId: OTHER_PAYMENT_ID,
          createdAt: new Date(blockTimeMs - 60000).toISOString(),
          expiresAt: new Date(blockTimeMs + 60000).toISOString(),
        },
      },
    });
    mockTransfer(PAYER);
    const res = await verify();

    expect(res.statusCode).toBe(409);
    expect(payments.activateProWithPayment).not.toHaveBeenCalled();
  });

  test("accepts a wallet whose other-account reservation does not cover the transfer", async () => {
    useDocuments({
      ["blockchainSenderIndex/" + PAYER]: {
        data: {
          uid: "someone",
          paymentId: OTHER_PAYMENT_ID,
          createdAt: new Date(blockTimeMs - 7200000).toISOString(),
          expiresAt: new Date(blockTimeMs - 5400000).toISOString(),
        },
      },
    });
    mockTransfer(PAYER);
    const res = await verify();

    expect(res.statusCode).toBe(200);
  });

  test("rejects a withdrawal that arrived short after the exchange fee", async () => {
    useDocuments();
    mockTransfer(EXCHANGE_HOT_WALLET, 149n * 10n ** 17n);
    const res = await verify();

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/soporte/);
    expect(payments.activateProWithPayment).not.toHaveBeenCalled();
  });
});
