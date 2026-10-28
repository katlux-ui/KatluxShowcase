#!/usr/bin/env node
/**
 * katlux-add-ref (DEPRECATED)
 *
 * This command has been renamed to "katlux-ai-init".
 * Forwarding all arguments to katlux-ai-init for backwards compatibility.
 */

import { runAiInit } from './ai-init.mjs'

const YELLOW = '\x1b[33m'
const RESET = '\x1b[0m'
const BOLD = '\x1b[1m'

console.log(`${YELLOW}${BOLD}[katlux-add-ref] Notice:${RESET} ${YELLOW}"katlux-add-ref" is deprecated and will be removed in a future release. Please use "katlux-ai-init" instead.${RESET}\n`)

runAiInit().catch(err => {
	console.error(`\x1b[31m[katlux-add-ref] ✖\x1b[0m ${err.message}`)
	process.exit(1)
})
