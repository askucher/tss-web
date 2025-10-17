import { ethers } from "ethers";

/**
 * Simulates distributed key generation by deriving a deterministic key
 * from session ID and participant IDs. In production MPC, no single party
 * would know the full private key.
 */
export function deriveSharedKey(sessionId: string, peerIds: string[]): {
  privateKey: string;
  address: string;
} {
  // Create deterministic seed from session + sorted peer IDs
  const sortedPeers = [...peerIds].sort();
  const seed = `${sessionId}-${sortedPeers.join("-")}`;
  
  // Hash to get private key
  const hash = ethers.keccak256(ethers.toUtf8Bytes(seed));
  const wallet = new ethers.Wallet(hash);
  
  return {
    privateKey: wallet.privateKey,
    address: wallet.address,
  };
}

/**
 * Signs a message with the derived key
 */
export async function signMessage(
  message: string,
  privateKey: string
): Promise<string> {
  const wallet = new ethers.Wallet(privateKey);
  const signature = await wallet.signMessage(message);
  return signature;
}

/**
 * Verifies a signature matches the expected address
 */
export function verifySignature(
  message: string,
  signature: string,
  expectedAddress: string
): boolean {
  try {
    const recoveredAddress = ethers.verifyMessage(message, signature);
    return recoveredAddress.toLowerCase() === expectedAddress.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Creates a partial signature for threshold signing simulation
 */
export function createPartialSignature(
  message: string,
  peerId: string,
  sessionId: string
): string {
  // Simulate a partial signature using peer-specific data
  const data = `${sessionId}-${peerId}-${message}`;
  return ethers.keccak256(ethers.toUtf8Bytes(data));
}
