// Fixed-amount BEP20 invoices are bound to the wallet the customer declares
// before paying. All fixed invoices send the same 15 USDT to one public
// address, so the sender is the only on-chain field that ties a transfer to
// its order. The sender index keeps one live order per wallet across all users.

const FIXED_SENDER_AMOUNT_MODE = "fixed_15_sender_v1";
// Created by e00586a without a declared sender. These cannot be bound to a
// customer safely, so they are no longer verified automatically.
const FIXED_UNBOUND_AMOUNT_MODE = "fixed_15_v1";
// Withdrawals from an exchange leave from the exchange's own hot wallet, so the
// sender cannot be declared in advance. These orders are not bound to a sender;
// verify.js refuses a transfer whose sender another account has reserved.
const EXCHANGE_AMOUNT_MODE = "fixed_15_exchange_v1";
const SENDER_INDEX_COLLECTION = "blockchainSenderIndex";
const ZERO_ADDRESS = "0x" + "0".repeat(40);

function normalizeSenderAddress(value) {
  const address = String(value || "").trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(address) || address === ZERO_ADDRESS) return "";
  return address;
}

function senderIndexPath(address) {
  return SENDER_INDEX_COLLECTION + "/" + address;
}

module.exports = {
  FIXED_SENDER_AMOUNT_MODE,
  FIXED_UNBOUND_AMOUNT_MODE,
  EXCHANGE_AMOUNT_MODE,
  SENDER_INDEX_COLLECTION,
  normalizeSenderAddress,
  senderIndexPath,
};
