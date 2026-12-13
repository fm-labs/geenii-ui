const quoteArg = (arg: string) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`)

/**
 * The command of a step's resolved config, for display: `command` of the command processors (a list
 * is joined with shell quoting), or `script` and `args` of scripts. Null for other processors.
 */
export const commandOf = (config: Record<string, any> | null | undefined): string | null => {
  if (!config) return null
  const join = (v: unknown) => (Array.isArray(v) ? v.map((a) => quoteArg(String(a))).join(' ') : typeof v === 'string' ? v : null)
  const command = join(config.command)
  if (command) return command
  if (typeof config.script === 'string') {
    const args = join(config.args)
    return args ? `${config.script} ${args}` : config.script
  }
  return null
}
