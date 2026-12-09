export interface ManagementCapabilities { save: boolean, enable: boolean }
export interface PluginHealth { schema: number, version: string, storage: 'healthy' | 'unavailable' }

/** Native rpc.methods is read-only. Discover writes without issuing trial mutations. */
export function managementCapabilities(raw: unknown): ManagementCapabilities {
  if (!Array.isArray(raw) || raw.length > 10000 || !raw.every(method => typeof method === 'string'))
    return { save: false, enable: false }
  const methods = new Set(raw)
  const readable = ['admin:listPlugins', 'admin:getPluginConfiguration', 'public:getPublicSettings'].every(method => methods.has(method))
  return {
    save: readable && methods.has('admin:setPluginConfiguration'),
    enable: readable && methods.has('admin:setPluginEnabled'),
  }
}

export function parsePluginHealth(raw: unknown, pluginVersion: string): PluginHealth {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('插件健康协议不兼容')
  const health = raw as PluginHealth
  if (health.schema !== 1 || typeof health.version !== 'string' || !health.version || health.version !== pluginVersion || !['healthy', 'unavailable'].includes(health.storage))
    throw new Error('插件版本或健康协议不一致')
  return { schema: health.schema, version: health.version, storage: health.storage }
}
