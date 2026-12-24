export function buildFetchOptions(options, signal) {
  const { timeoutMs, headers: requestHeaders, signal: callerSignal, ...fetchOptions } = options
  return {
    ...fetchOptions,
    headers: { 'Content-Type': 'application/json', ...requestHeaders },
    signal,
  }
}
