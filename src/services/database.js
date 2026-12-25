// Operations are written through the server so plan limits and validation
// are enforced in one place. Reads go through accountData.js.
import { auth } from "../firebase";
import { trackServerChange } from "./accountData";

export const saveOperation = async (userId, operationData) => {
  try {
    const currentUser = auth.currentUser;
    if (!currentUser || currentUser.uid !== userId) {
      throw new Error("Tu sesión no está disponible. Vuelve a iniciar sesión.");
    }
    const token = await currentUser.getIdToken();
    const operationsChanged = trackServerChange("operations");
    const response = await fetch("/api/operations/create", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ operationData }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "No se pudo guardar el movimiento.");
    operationsChanged();
    return payload.operation;
  } catch (error) {
    console.error("Error saving operation:", error);
    throw error;
  }
};
