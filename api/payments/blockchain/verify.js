const {
  HttpError,
  sendJson,
  requirePost,
  requireFirebaseUser,
  getDocument,
  activateProWithPayment,
  assertPaymentConfiguration,
  BSC_USDT_CONTRACT,
  TRANSFER_TOPIC,
  USDT_DECIMALS,
  REQUIRED_BSC_CONFIRMATIONS,
  DEFAULT_RECEIVER_ADDRESS,
  rpc,
  errorResponse,
} = require("../../../lib/payments");
const {
  getPaymentTransactionReferencePath,
  getLegacyPaymentTransactionPath,
} = require("../../../lib/payment-reference");
const {
  FIXED_SENDER_AMOUNT_MODE,
  FIXED_UNBOUND_AMOUNT_MODE,
  EXCHANGE_AMOUNT_MODE,
  normalizeSenderAddress,
  senderIndexPath,
} = require("../../../lib/blockchain-sender");

const parseTopicAddress = (topic) => {
  const value = String(topic || "").toLowerCase();
  return /^0x[0-9a-f]{64}$/.test(value) ? "0x" + value.slice(-40) : "";
};

module.exports = async function verifyBlockchainPayment(req, res) {
  if (!requirePost(req, res)) return;
  try {
    const claims = await requireFirebaseUser(req);
    assertPaymentConfiguration();

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const paymentId = String(body.paymentId || "").trim();
    const txHash = String(body.txHash || "").trim().toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(paymentId)) {
      throw new HttpError(400, "La orden de pago no es válida. Crea una nueva orden.");
    }
    if (!/^0x[a-f0-9]{64}$/.test(txHash)) {
      throw new HttpError(400, "Introduce un TxID válido de 66 caracteres que empiece por 0x.");
    }

    const userPath = "users/" + claims.sub;
    const paymentPath = userPath + "/payments/" + paymentId;
    const paymentDocument = await getDocument(paymentPath);
    if (!paymentDocument || paymentDocument.data.uid !== claims.sub ||
        paymentDocument.data.provider !== "blockchain_bep20") {
      throw new HttpError(404, "No se encontró esta orden de pago.");
    }
    if (paymentDocument.data.status === "paid") {
      if (paymentDocument.data.txHash === txHash) {
        return sendJson(res, 200, { success: true, alreadyVerified: true, message: "Este pago ya estaba verificado." });
      }
      throw new HttpError(409, "Esta orden ya se ha pagado con otra transacción.");
    }
    if (paymentDocument.data.status !== "pending") {
      throw new HttpError(409, "Esta orden ya no está disponible. Crea una nueva orden.");
    }
    const invoiceCreatedAt = Date.parse(paymentDocument.data.createdAt || "");
    const invoiceExpiresAt = Date.parse(paymentDocument.data.expiresAt || "");
    if (!Number.isFinite(invoiceCreatedAt) || !Number.isFinite(invoiceExpiresAt) ||
        invoiceExpiresAt <= invoiceCreatedAt) {
      throw new HttpError(409, "La orden no contiene una ventana de pago válida. Crea una nueva orden.");
    }

    const constants = {
      recipient: String(paymentDocument.data.recipient || "").toLowerCase(),
      tokenContract: String(paymentDocument.data.tokenContract || "").toLowerCase(),
      amount: Number(paymentDocument.data.amount),
      amountUnits8: Number(paymentDocument.data.amountUnits8),
      chainId: Number(paymentDocument.data.chainId),
    };
    if (constants.recipient !== process.env.BLOCKCHAIN_RECEIVER_ADDRESS?.toLowerCase() &&
        constants.recipient !== DEFAULT_RECEIVER_ADDRESS) {
      throw new HttpError(503, "La dirección de recepción configurada no coincide con esta orden. Contacta con soporte.");
    }
    if (paymentDocument.data.amountMode === FIXED_UNBOUND_AMOUNT_MODE) {
      // Every unbound fixed order expects the same 15 USDT to the same public
      // address, so the transfer cannot be attributed to this customer.
      throw new HttpError(409, "Esta orden se creó sin wallet de origen y no puede verificarse automáticamente. Si ya enviaste el pago, contacta con soporte con el TxID; si no, crea una nueva orden.");
    }
    const isSenderBound = paymentDocument.data.amountMode === FIXED_SENDER_AMOUNT_MODE;
    const isExchangeInvoice = paymentDocument.data.amountMode === EXCHANGE_AMOUNT_MODE;
    const isFixedAmountInvoice = isSenderBound || isExchangeInvoice;
    const senderAddress = isSenderBound
      ? normalizeSenderAddress(paymentDocument.data.senderAddress)
      : "";
    if (isSenderBound && !senderAddress) {
      throw new HttpError(503, "La orden no contiene una wallet de origen válida. Crea una nueva orden.");
    }
    const isValidFixedAmount = constants.amountUnits8 === 1500000000 && constants.amount === 15;
    const isValidLegacyAmount = Number.isSafeInteger(constants.amountUnits8) &&
      constants.amountUnits8 >= 1500010000 && constants.amountUnits8 <= 1500990000 &&
      constants.amountUnits8 % 10000 === 0 &&
      Math.round(constants.amount * 100000000) === constants.amountUnits8;
    if (constants.tokenContract !== BSC_USDT_CONTRACT || constants.chainId !== 56 ||
        (isFixedAmountInvoice ? !isValidFixedAmount : !isValidLegacyAmount)) {
      throw new HttpError(503, "La orden no coincide con la configuración de USDT BEP20 esperada.");
    }

    const claimedPath = getPaymentTransactionReferencePath("blockchain_bep20", txHash);
    const legacyClaimedPath = getLegacyPaymentTransactionPath("blockchain_bep20", txHash);
    const [hmacClaim, legacyClaim] = await Promise.all([
      getDocument(claimedPath),
      getDocument(legacyClaimedPath),
    ]);
    const existingClaims = [hmacClaim, legacyClaim].filter(Boolean);
    if (existingClaims.length) {
      const samePayment = existingClaims.every((document) => {
        const prior = document.data || {};
        return prior.uid === claims.sub && prior.paymentId === paymentId;
      });
      if (samePayment) {
        return sendJson(res, 200, { success: true, alreadyVerified: true, message: "Este pago ya estaba verificado." });
      }
      throw new HttpError(409, "Esta transacción ya se ha utilizado para otro pago y no puede reutilizarse.");
    }

    const receipt = await rpc("eth_getTransactionReceipt", [txHash]);
    if (!receipt) {
      throw new HttpError(409, "La transacción todavía no aparece en BNB Smart Chain. Comprueba el TxID e inténtalo de nuevo.");
    }
    if (String(receipt.transactionHash || "").toLowerCase() !== txHash) {
      throw new HttpError(400, "La transacción consultada no coincide con el TxID.");
    }
    if (receipt.status !== "0x1") {
      throw new HttpError(400, "La transacción ha fallado en la blockchain. No se ha activado el plan.");
    }
    if (!receipt.blockNumber) {
      throw new HttpError(409, "La transacción todavía no está incluida en un bloque confirmado.");
    }

    const transactionBlock = await rpc("eth_getBlockByNumber", [receipt.blockNumber, false]);
    const blockTimestampSeconds = Number.parseInt(transactionBlock?.timestamp || "", 16);
    const blockTimestampMs = blockTimestampSeconds * 1000;
    if (!Number.isFinite(blockTimestampMs) ||
        blockTimestampMs < invoiceCreatedAt - (isFixedAmountInvoice ? 0 : 120_000) ||
        blockTimestampMs > invoiceExpiresAt) {
      throw new HttpError(410, "La transferencia se incluyó fuera del periodo de validez de esta orden. Contacta con soporte para revisar el ingreso.");
    }

    const [chainIdHex, currentBlockHex] = await Promise.all([
      rpc("eth_chainId", []),
      rpc("eth_blockNumber", []),
    ]);
    if (Number.parseInt(chainIdHex, 16) !== 56) {
      throw new HttpError(503, "El RPC configurado no está conectado a BNB Smart Chain Mainnet.");
    }

    const txBlock = Number.parseInt(receipt.blockNumber, 16);
    const currentBlock = Number.parseInt(currentBlockHex, 16);
    const confirmations = currentBlock - txBlock + 1;
    if (!Number.isFinite(confirmations) || confirmations < REQUIRED_BSC_CONFIRMATIONS) {
      throw new HttpError(409, "La transacción está localizada, pero aún necesita " +
        REQUIRED_BSC_CONFIRMATIONS + " confirmaciones. Ahora tiene " +
        Math.max(0, confirmations) + ". Vuelve a verificar en unos segundos.");
    }

    const recipient = constants.recipient;
    let receivedUnits = 0n;
    let transferCount = 0;
    const transferSenders = new Set();
    for (const log of receipt.logs || []) {
      if (String(log.address || "").toLowerCase() !== constants.tokenContract) continue;
      if (!Array.isArray(log.topics) ||
          String(log.topics[0] || "").toLowerCase() !== TRANSFER_TOPIC ||
          parseTopicAddress(log.topics[2]) !== recipient) continue;
      if (isSenderBound && parseTopicAddress(log.topics[1]) !== senderAddress) continue;
      if (!/^0x[0-9a-f]+$/i.test(String(log.data || ""))) continue;
      receivedUnits += BigInt(log.data);
      transferCount += 1;
      transferSenders.add(parseTopicAddress(log.topics[1]));
    }

    const fractionalDigits = 8;
    const expectedUnits = BigInt(String(constants.amountUnits8)) *
      (10n ** BigInt(USDT_DECIMALS - fractionalDigits));
    if (!transferCount || receivedUnits !== expectedUnits ||
        (isExchangeInvoice && transferCount !== 1)) {
      throw new HttpError(400, isSenderBound
        ? "No se ha encontrado una transferencia de exactamente 15 USDT desde la wallet " + senderAddress + " a la dirección de recepción con el contrato BEP20 configurado. Revisa la wallet de origen, la red, el token y el destinatario."
        : isExchangeInvoice
          ? "No se ha encontrado un retiro de exactamente 15 USDT a la dirección de recepción con el contrato USDT BEP20. Si tu exchange descontó la comisión y llegó menos, contacta con soporte con el TxID."
          : "No se ha encontrado una transferencia por el importe exacto de esta orden pendiente del contrato USDT BEP20 configurado a la dirección de recepción.");
    }

    const fromAddress = [...transferSenders][0] || "";
    if (isExchangeInvoice) {
      // Exchange orders are not bound to a sender. Refuse a transfer sent from
      // a wallet another account reserved for an order whose window covers the
      // transfer, so a self-custody payment cannot be claimed by someone else.
      const reservation = fromAddress ? await getDocument(senderIndexPath(fromAddress)) : null;
      const reservedFrom = Date.parse(reservation?.data?.createdAt || "");
      const reservedUntil = Date.parse(reservation?.data?.expiresAt || "");
      const coversTransfer = !Number.isFinite(reservedFrom) || !Number.isFinite(reservedUntil) ||
        (blockTimestampMs >= reservedFrom && blockTimestampMs <= reservedUntil);
      if (reservation && reservation.data?.uid !== claims.sub && coversTransfer) {
        throw new HttpError(409, "Esta transferencia se envió desde una wallet vinculada a la orden de otra cuenta y no puede usarse aquí.");
      }
    }

    const userDocument = await getDocument(userPath);
    if (!userDocument) throw new HttpError(409, "No se encontró el perfil para activar la suscripción.");
    const now = new Date();
    const transactionData = {
      uid: claims.sub,
      paymentId,
      provider: "blockchain_bep20",
      amount: constants.amount,
      amountUnits8: constants.amountUnits8,
      currency: "USDT",
      network: "BNB Smart Chain (BEP20)",
      tokenContract: constants.tokenContract,
      recipient,
      blockNumber: txBlock,
      confirmations,
      verifiedAt: now,
    };
    const paymentUpdate = {
      status: "paid",
      txHash,
      ...(fromAddress ? { fromAddress } : {}),
      blockNumber: txBlock,
      confirmations,
      verifiedAt: now,
      updatedAt: now,
    };

    const activation = await activateProWithPayment({
      uid: claims.sub,
      paymentPath,
      paymentDocument,
      paymentUpdate: {
        ...paymentUpdate,
        paymentId,
        provider: "blockchain_bep20",
      },
      transactionPath: claimedPath,
      transactionData,
    });

    return sendJson(res, 200, {
      success: true,
      message: "Pago BEP20 confirmado. JJXCAPITAL Pro se ha activado.",
      plan: "pro",
      expiresAt: activation.expiresAt,
      txHash,
      network: "BNB Smart Chain (BEP20)",
    });
  } catch (error) {
    return errorResponse(res, error);
  }
};
