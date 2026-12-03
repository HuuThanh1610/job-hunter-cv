/** Local error with stable code (compatible with HarnessError routing). */
export class PluginError extends Error {
  /**
   * @param {string} message
   * @param {string} code
   */
  constructor(message, code) {
    super(message)
    this.name = 'PluginError'
    this.code = code
  }
}

export const Codes = Object.freeze({
  INVALID_ARGS: 'INVALID_ARGS',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  RENDER_FAILED: 'RENDER_FAILED',
  PATH_ESCAPE: 'PATH_ESCAPE',
})
