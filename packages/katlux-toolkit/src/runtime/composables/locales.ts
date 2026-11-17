/**
 * Built-in locale dictionaries for Katlux Toolkit (LTR Official Country Languages).
 */

import { en, es, fr, de, pt, it, nl } from './locales/westernEuropean'
import { pl, ru, uk, sv, da, fi, cs, el, tr } from './locales/northernAndEasternEuropean'
import { zh, ja, ko, hi, bn, id, vi, th } from './locales/asianAndPacific'

export {
	en, es, fr, de, pt, it, nl,
	pl, ru, uk, sv, da, fi, cs, el, tr,
	zh, ja, ko, hi, bn, id, vi, th
}

const rawLocales: Record<string, Record<string, string>> = {
	en, tr, es, fr, de, pt, it, nl, pl, ru, uk, zh, ja, ko, hi, bn, id, vi, th, sv, da, fi, cs, el
}

export const builtInLocales: Record<string, Record<string, string>> = Object.fromEntries(
	Object.entries(rawLocales).map(([code, dict]) => [code, { ...en, ...dict }])
)
