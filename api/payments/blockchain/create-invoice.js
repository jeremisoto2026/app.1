const crypto = require("crypto");
const {
  HttpError,
  sendJson,
  requirePost,
  requireFirebaseUser,
  getDocument,
  listDocuments,
  commitWrites,
  documentName,
  toFields,
  assertPaymentConfiguration,
  getPaymentConstants,
  PAYMENT_DURATION_MS,
  errorResponse,
} = require("../../../lib/payments");
const {
  FIXED_SENDER_AMOUNT_MODE,
  FIXED_UNBOUND_AMOUNT_MODE,
  EXCHANGE_AMOUNT_MODE,
  normalizeSenderAddress,
  senderIndexPath,
} = require("../../../lib/blockchain-sender");

const EXCHANGE_INSTRUCTIONS = "Retira exactamente 15 USDT desde tu exchange por BNB Smart Chain (BEP20) a la dirección de recepción. Si tu exchange descuenta la comisión del importe, aumenta el retiro para que lleguen 15 USDT exactos. Después introduce el TxID del retiro.";

module.exports = async function createBlockchainInvoice(req, res) {
  if (!requirePost(req, res)) return;
  // Free closed beta: no new payment orders until PAYMENTS_ENABLED is "true".
  // Verifying an order that already exists stays available in verify.js.
  if (process.env.PAYMENTS_ENABLED !== "true") {
    return sendJson(res, 403, { error: "Los pagos están en pausa durante la beta gratuita de JJXCAPITAL." });
  }
  try {
    const claims = await requireFirebaseUser(req);
    assertPaymentConfiguration();

    const userPath = "users/" + claims.sub;
    const user = await getDocument(userPath);
    if (!user) throw new HttpError(409, "No se encontró el perfil de tu cuenta.");

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const fromExchange = body.mode === "exchange";
    const constants = getPaymentConstants();
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + PAYMENT_DURATION_MS);
    const existingPayments = await listDocuments(userPath + "/payments", 50);
    const existingInvoice = existingPayments.find(({ data }) =>
      data?.provider === "blockchain_bep20" &&
      data?.status === "pending" &&
      // Unbound fixed invoices can no longer be verified automatically: issue a new one.
      data?.amountMode !== FIXED_UNBOUND_AMOUNT_MODE &&
      // Reuse only an order of the kind requested (own wallet or exchange).
      (data?.amountMode === EXCHANGE_AMOUNT_MODE) === fromExchange &&
      data?.expiresAt &&
      Date.parse(data.expiresAt) > createdAt.getTime()
    );

    if (existingInvoice) {
      const old = existingInvoice.data;
      const boundToSender = old.amountMode === FIXED_SENDER_AMOUNT_MODE;
      return sendJson(res, 200, {
        paymentId: old.paymentId,
        amount: old.amount,
        amountUnits8: old.amountUnits8,
        amountMode: old.amountMode || "legacy_fractional",
        senderAddress: boundToSender ? old.senderAddress : undefined,
        currency: old.currency,
        priceUsd: constants.priceUsd,
        network: old.network,
        chainId: old.chainId,
        recipient: old.recipient,
        tokenContract: old.tokenContract,
        expiresAt: old.expiresAt,
        instructions: boundToSender
          ? "Ya tienes una orden BEP20 pendiente. Envía exactamente 15 USDT desde la wallet " + old.senderAddress + " y después introduce el TxID."
          : old.amountMode === EXCHANGE_AMOUNT_MODE
            ? "Ya tienes una orden pendiente para pagar desde un exchange. " + EXCHANGE_INSTRUCTIONS
            : "Ya tienes una orden BEP20 pendiente creada con el importe indicado. Envía ese importe y después introduce el TxID.",
      });
    }

    if (fromExchange) {
      const paymentId = crypto.randomUUID().replace(/-/g, "");
      const payment = {
        paymentId,
        uid: claims.sub,
        provider: "blockchain_bep20",
        status: "pending",
        plan: "pro",
        amount: 15,
        amountUnits8: 1500000000,
        amountMode: EXCHANGE_AMOUNT_MODE,
        currency: constants.currency,
        network: constants.network,
        chainId: constants.chainId,
        recipient: constants.providerAddress,
        tokenContract: constants.tokenContract,
        tokenDecimals: constants.tokenDecimals,
        createdAt,
        expiresAt,
      };
      await commitWrites([{
        update: { name: documentName(userPath + "/payments/" + paymentId), fields: toFields(payment) },
        currentDocument: { exists: false },
      }]);
      return sendJson(res, 201, {
        paymentId,
        amount: 15,
        amountUnits8: 1500000000,
        amountMode: EXCHANGE_AMOUNT_MODE,
        currency: constants.currency,
        priceUsd: constants.priceUsd,
        network: constants.network,
        chainId: constants.chainId,
        recipient: constants.providerAddress,
        tokenContract: constants.tokenContract,
        expiresAt: expiresAt.toISOString(),
        instructions: EXCHANGE_INSTRUCTIONS,
      });
    }

    const senderAddress = normalizeSenderAddress(body.senderAddress);
    if (!senderAddress) {
      throw new HttpError(400, "Introduce la dirección BEP20 de tu propia wallet desde la que enviarás el pago (0x seguido de 40 caracteres).");
    }
    if (senderAddress === String(constants.providerAddress || "").toLowerCase()) {
      throw new HttpError(400, "La wallet de origen no puede ser la dirección de recepción de JJXCAPITAL.");
    }

    // Reserve the sender wallet so that no two users hold a live order for the
    // same wallet. Otherwise anyone could declare a known payer's wallet and
    // race to claim their transfer.
    const indexPath = senderIndexPath(senderAddress);
    const previousIndex = await getDocument(indexPath);
    if (previousIndex && previousIndex.data?.uid !== claims.sub) {
      const previousExpiry = Date.parse(previousIndex.data?.expiresAt || "");
      // Treat malformed reservations as live rather than risk a shared wallet.
      let reservationIsLive = !Number.isFinite(previousExpiry) || previousExpiry > createdAt.getTime();
      if (reservationIsLive && previousIndex.data?.uid &&
          /^[a-f0-9]{32}$/.test(String(previousIndex.data?.paymentId || ""))) {
        const previousPayment = await getDocument(
          "users/" + previousIndex.data.uid + "/payments/" + previousIndex.data.paymentId
        );
        reservationIsLive = previousPayment?.data?.status === "pending";
      }
      if (reservationIsLive) {
        throw new HttpError(409, "Esa wallet ya está vinculada a otra orden de pago pendiente. Usa otra wallet propia o inténtalo de nuevo cuando caduque.");
      }
    }

    const paymentId = crypto.randomUUID().replace(/-/g, "");
    const paymentPath = userPath + "/payments/" + paymentId;
    const amountUnits8 = 1500000000;
    const amount = 15;
    const payment = {
      paymentId,
      uid: claims.sub,
      provider: "blockchain_bep20",
      status: "pending",
      plan: "pro",
      amount,
      amountUnits8,
      amountMode: FIXED_SENDER_AMOUNT_MODE,
      senderAddress,
      currency: constants.currency,
      network: constants.network,
      chainId: constants.chainId,
      recipient: constants.providerAddress,
      tokenContract: constants.tokenContract,
      tokenDecimals: constants.tokenDecimals,
      createdAt,
      expiresAt,
    };

    try {
      await commitWrites([
        {
          update: { name: documentName(paymentPath), fields: toFields(payment) },
          currentDocument: { exists: false },
        },
        {
          update: {
            name: documentName(indexPath),
            fields: toFields({ uid: claims.sub, paymentId, senderAddress, createdAt, expiresAt }),
          },
          currentDocument: previousIndex
            ? (previousIndex.updateTime ? { updateTime: previousIndex.updateTime } : { exists: true })
            : { exists: false },
        },
      ]);
    } catch (error) {
      if (!(error instanceof HttpError) || error.statusCode >= 500) throw error;
      throw new HttpError(409, "Esa wallet se acaba de vincular a otra orden. Inténtalo de nuevo en unos segundos.");
    }
    return sendJson(res, 201, {
      paymentId,
      amount,
      amountUnits8,
      amountMode: FIXED_SENDER_AMOUNT_MODE,
      senderAddress,
      currency: constants.currency,
      priceUsd: constants.priceUsd,
      network: constants.network,
      chainId: constants.chainId,
      recipient: constants.providerAddress,
      tokenContract: constants.tokenContract,
      expiresAt: expiresAt.toISOString(),
      instructions: "Envía exactamente 15 USDT por BNB Smart Chain (BEP20) desde la wallet " + senderAddress + ". El servidor verificará el TxID, el remitente, el contrato, el destinatario, el importe y las confirmaciones.",
    });
  } catch (error) {
    return errorResponse(res, error);
  }
};
