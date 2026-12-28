/**
 * 会话控制插件的宿主入口（包根 Loader 行）。
 *
 * 做三件事：
 *   - 挂上 assist-suite 的 answer-mode 路由、工具 guard 与只读策略；
 *   - 向 Host 提供只读 effective answer mode 服务（answerMode），无消费者时不影响行为；
 *   - 提供功能开关的读取/写回路由（新路径 /session-control/features）。
 *
 * 主面板、输入框模式胶囊和协作方式都在 client.js 中。
 */
import z from '@deepseek-ai/schemastery'
import * as answerMode from './src/answer-mode/index.js'
import { createFeatureGate, mountFeatureRoutes } from './src/features.js'

export const name = 'session-control'
export { ANSWER_MODE_SERVICE } from './src/answer-mode/index.js'

/** answer-mode 需要宿主的路由服务；工具服务按 fail-closed 在模块内探测。 */
export const inject = ['webServer']

/**
 * Config 兼容旧的 features 键（含已移除的 features.grilling，读入后忽略）；answerMode 段可选，
 * 当前不改变默认存储位置（<DSH_HOME>/storages/assist-suite/answer-modes）。
 */
export const Config = z.object({
  features: z.any(),
  answerMode: z.any(),
})

const section = value => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {})

/**
 * 组装插件。
 * @param ctx - Cordis 宿主上下文
 * @param config - { features?, answerMode? }
 */
export function apply(ctx, config) {
  // One gate for both switches: modules read it on each use, so a flip takes
  // effect on the next model step instead of the next restart.
  const gate = createFeatureGate(section(config?.features))
  answerMode.apply(ctx, { gate })
  mountFeatureRoutes(ctx, gate)
}
