const ethers = require('ethers');

class TSS_SDK {

  constructor(addr, options = {}) {

    // wasm module configuration
    this.initialized = false;
    this.wasmModule = null;
    this.addr = addr;
  }

  //initialize wasm module
  async init() {
    if (this.initialized) return;

    try {
      // Dynamic import for WASM
      const wasmModule = await import('./tss-wasm/pkg/tss_wasm.js');
      
      // Fetch and instantiate WASM
      const wasmResponse = await fetch('./tss-wasm/pkg/tss_wasm_bg.wasm');
      const wasmBytes = await wasmResponse.arrayBuffer();
      await wasmModule.default(wasmBytes);
      
      this.wasmModule = wasmModule;
      this.initialized = true;
      
      console.log('TSS SDK initialized successfully');
    } catch (error) {
      console.error('Failed to initialize TSS SDK:', error);
      throw error;
    }
  }

  async keygenProcess(parties = 5, threshold = 3) {
    let {derivedAddress, keygen_json} = await this.generateKey(parties, threshold);
    
    return {
      address: derivedAddress, 
      keyData: keygen_json
    };
  }

  async signMessage(keyData, message, parties, threshold) {
    let signature = await this.signKeyDataWithMessage(keyData, message, parties, threshold);
    let recoverAddress = await this.recoverAddress(signature, message);
    return recoverAddress;
  }

  async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async generateKey(parties = 5, threshold = 3) {
    console.log("Starting key generation...");
    try {
      await this.ensureInitialized();

      let delayMs = Math.max(Math.random() % 500, 100);
      await this.delay(delayMs);

      let context = await this.wasmModule.gg18_keygen_client_new_context(this.addr, threshold, parties, delayMs);
      console.log("keygen new context: ");
      context = await this.wasmModule.gg18_keygen_client_round1(context, delayMs);
      console.log("keygen round1: ");
      context = await this.wasmModule.gg18_keygen_client_round2(context, delayMs);
      console.log("keygen round2: ");
      context = await this.wasmModule.gg18_keygen_client_round3(context, delayMs);
      console.log("keygen round3: ");
      context = await this.wasmModule.gg18_keygen_client_round4(context, delayMs);
      console.log("keygen round4: ");
      let keygen_json = await this.wasmModule.gg18_keygen_client_round5(context, delayMs);
      console.log("keygen json: ", keygen_json);

      const keygen_json_parsed = JSON.parse(keygen_json);

      if (!Array.isArray(keygen_json_parsed) || keygen_json_parsed.length === 0) {
        throw new Error("Invalid keygen_json: must be a non-empty array");
      }

      // The joint public key is typically the last element in GG18 JSON
      const jointPub = keygen_json_parsed[keygen_json_parsed.length - 1];

      if (!jointPub || !jointPub.x || !jointPub.y) {
        throw new Error("Invalid keygen_json: missing joint public key");
      }

      // Build uncompressed public key: 0x04 + x + y
      const uncompressed = "0x04" + jointPub.x + jointPub.y;

      // Compute Ethereum address
      const hash = ethers.utils.keccak256(uncompressed);
      const ethAddress = ethers.utils.getAddress("0x" + hash.slice(-40));

      console.log("Derived Ethereum address:", ethAddress);

      return {
        derivedAddress: ethAddress, 
        keygen_json: keygen_json
      };
    }
    catch(error) {
      console.error('Key generation failed:', error);
      throw error;
    }
  }

  async signKeyDataWithMessage(keyShare, message, parties, threshold) {

    try {
      await this.ensureInitialized();
      console.log("Starting signing...");

      let digest = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(message)); // Algorithm to generate etherium 40 digit address
      let delayMs = Math.max(Math.random() % 500, 100);

      let context = await this.wasmModule.gg18_sign_client_new_context(
          this.addr,
          threshold,
          parties,
          keyShare,
          digest.slice(2)
      );

      console.log('sign new context: ', context);

      context = await this.wasmModule.gg18_sign_client_round0(context, delayMs);
      console.log('sign round0: ');
      context = await this.wasmModule.gg18_sign_client_round1(context, delayMs);
      console.log('sign round1: ');
      context = await this.wasmModule.gg18_sign_client_round2(context, delayMs);
      console.log('sign round2: ');
      context = await this.wasmModule.gg18_sign_client_round3(context, delayMs);
      console.log('sign round3: ');
      context = await this.wasmModule.gg18_sign_client_round4(context, delayMs);
      console.log('sign round4: ');
      context = await this.wasmModule.gg18_sign_client_round5(context, delayMs)
      console.log('sign round5: ')
      context = await this.wasmModule.gg18_sign_client_round6(context, delayMs)
      console.log('sign round6: ')
      context = await this.wasmModule.gg18_sign_client_round7(context, delayMs)
      console.log('sign round7: ')
      context = await this.wasmModule.gg18_sign_client_round8(context, delayMs)
      console.log('sign round8: ')
      let sign_json = await this.wasmModule.gg18_sign_client_round9(context, delayMs)
      console.log('signing steps done');

      return JSON.parse(sign_json)

    }
    catch (error) {
      console.error('Signing failed:', error);
      throw error;
    }
  }

  async recoverAddress(signature, message) {
    try {
      let digest = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(message)); // Algorithm to generate etherium 40 digit address
      let address = ethers.utils.recoverAddress(digest, {
        r: '0x'+signature[0],
        s: '0x'+signature[1],
        v: signature[2]
      });
      return address;
    }
    catch (error) {
      console.error('Recovering Address failed:', error);
      throw error;
    }
  }

  async ensureInitialized() {
    if (!this.initialized) {
      throw new Error('TSS SDK not initialized. Call init() first.');
    }
  }
}

// Export for different environments
if (typeof window !== 'undefined') {
  window.TSS_SDK = TSS_SDK;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TSS_SDK;
}

export default TSS_SDK;