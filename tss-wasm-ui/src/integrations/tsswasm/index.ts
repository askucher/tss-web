const tssClient = new (window as any).TSS_SDK(import.meta.env.VITE_GG18_SM_MANAGER_URL, {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
    debug: true,
    reconnect: true,
    maxReconnectAttempts: 3
});

export default tssClient;