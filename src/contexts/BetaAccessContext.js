import { createContext, useContext } from "react";

export const BetaAccessContext = createContext({ owner: false });
export const useBetaAccess = () => useContext(BetaAccessContext);
