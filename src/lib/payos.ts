import PayOS from "@payos/node";

const payosClientId = process.env.PAYOS_CLIENT_ID || "";
const payosApiKey = process.env.PAYOS_API_KEY || "";
const payosChecksumKey = process.env.PAYOS_CHECKSUM_KEY || "";

export const payOS = new PayOS(payosClientId, payosApiKey, payosChecksumKey);
