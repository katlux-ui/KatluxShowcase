import fs from 'fs'
import { execSync } from 'child_process'
import {
	atomicTagArg,
	c,
	createPrompt,
	explicitOtpArg,
	explicitVersionArg,
	forceLatest,
	hasCliFlag,
	isDryRun,
	targetPkgArg
} from './cliAndConfig.mjs'
import {
	CORE_PACKAGES,
	findBlockedUpstream,
	formatSummaryTable,
	isPrereleaseVersion,
	prepareAndPrebuild,
	restoreUnpublishedPackages
} from './versioningAndPlans.mjs'

/** Synchronizes npm dist-tags across workspace packages with pre-release `latest` protection. */
export async function runSyncTags(pkgs, options = {}) {
	const dryRun = options.isDryRun !== undefined ? options.isDryRun : isDryRun
	const execFn = options.execFn || execSync
	const prompt = options.prompt || createPrompt()

	console.log(`\n${c.bold}${c.cyan}🏷️  Katlux Dist-Tag Synchronizer${c.reset}${dryRun ? ` ${c.yellow}(DRY-RUN MODE)${c.reset}` : ''}\n`)
	console.log(`Fetching dist-tags from npm registry for ${pkgs.length} packages...\n`)

	const tagSummary = []
	for (const pkg of pkgs) {
		try {
			const raw = execFn(`npm view ${pkg.name} dist-tags --json`, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'ignore'] })
			const parsed = JSON.parse(raw)
			const tags = (Array.isArray(parsed) ? parsed[0] : parsed) || {}
			tagSummary.push({ name: pkg.name, localVersion: pkg.version, tags })
		} catch {
			tagSummary.push({ name: pkg.name, localVersion: pkg.version, tags: {} })
		}
	}

	console.log(`─────────────────────────────────────────────────────────────────────────────────────────────`)
	console.log(`${'Package'.padEnd(28)} ${'Local'.padEnd(16)} ${'latest'.padEnd(16)} ${'alpha'.padEnd(16)} ${'beta'}`)
	console.log(`─────────────────────────────────────────────────────────────────────────────────────────────`)
	for (const item of tagSummary) {
		console.log(
			`${c.bold}${item.name.padEnd(28)}${c.reset} ${item.localVersion.padEnd(16)} ${c.green}${(item.tags?.latest || 'none').padEnd(16)}${c.reset} ${c.cyan}${(item.tags?.alpha || 'none').padEnd(16)}${c.reset} ${c.magenta}${item.tags?.beta || 'none'}${c.reset}`
		)
	}
	console.log(`─────────────────────────────────────────────────────────────────────────────────────────────\n`)

	let targetTag = (options.atomicTagArg || atomicTagArg) ? (options.atomicTagArg || atomicTagArg).toLowerCase() : null
	let targetVersion = options.explicitVersionArg || explicitVersionArg || null
	let otpFlag = options.otpFlag || (explicitOtpArg ? ` --otp=${explicitOtpArg}` : '')
	const isYesFlag = Boolean(options.isYes || hasCliFlag('yes', '-y'))
	const isForceLatest = Boolean(options.forceLatest !== undefined ? options.forceLatest : forceLatest)

	if (!targetTag) {
		const action = await prompt.ask(`${c.bold}Sync an npm dist-tag across packages? (Enter tag name, e.g. 'latest', 'alpha', 'beta', or 'q' to quit): ${c.reset}`)
		if (!action || action.toLowerCase() === 'q') {
			if (!options.prompt) prompt.close()
			return []
		}
		targetTag = action.trim().toLowerCase()
	}

	if (!targetVersion && !isYesFlag) {
		const verInput = await prompt.ask(`Target version to tag (press Enter to use each package's local version): `)
		if (verInput.trim()) targetVersion = verInput.trim()
	}

	const packagesToSync = (options.targetPkgArg || targetPkgArg)
		? tagSummary.filter(item => {
			const query = (options.targetPkgArg || targetPkgArg).toLowerCase()
			return item.name.toLowerCase() === query || item.name.toLowerCase().includes(query)
		})
		: tagSummary

	if (packagesToSync.length === 0) {
		console.log(`${c.yellow}No matching packages to sync.${c.reset}`)
		if (!options.prompt) prompt.close()
		return []
	}

	let guardConfirmed = false
	if (targetTag === 'latest') {
		const prereleaseTargets = packagesToSync
			.map(item => ({ name: item.name, version: targetVersion || item.localVersion }))
			.filter(t => isPrereleaseVersion(t.version))

		if (prereleaseTargets.length > 0) {
			console.warn(`\n${c.bold}${c.yellow}⚠️  WARNING: Pre-release Dist-Tag Protection Triggered!${c.reset}`)
			console.warn(`${c.yellow}You are attempting to assign the stable 'latest' dist-tag to pre-release version(s):${c.reset}`)
			for (const t of prereleaseTargets) console.warn(`   - ${c.bold}${t.name}@${t.version}${c.reset}`)

			if (dryRun) {
				console.log(`${c.yellow}   [dry-run] Live execution requires --force-latest or explicit confirmation.${c.reset}\n`)
			} else if (isForceLatest) {
				console.warn(`${c.yellow}   --force-latest enabled. Proceeding with pre-release 'latest' assignment.${c.reset}\n`)
				guardConfirmed = true
			} else if (isYesFlag) {
				console.error(`${c.red}❌ Refusing to assign 'latest' dist-tag to pre-release version(s) without --force-latest.${c.reset}`)
				if (!options.prompt) prompt.close()
				return []
			} else {
				const guardAnswer = await prompt.ask(`${c.bold}${c.red}Type 'force' or 'yes' to confirm setting 'latest' to pre-release version(s) (or press Enter to cancel): ${c.reset}`)
				const normalized = guardAnswer.trim().toLowerCase()
				if (normalized !== 'force' && normalized !== 'yes') {
					console.log(`${c.yellow}Tag synchronization cancelled by pre-release guard.${c.reset}`)
					if (!options.prompt) prompt.close()
					return []
				}
				guardConfirmed = true
			}
		}
	}

	if (!dryRun && !otpFlag && !options.skipOtpPrompt) {
		const otpAnswer = await prompt.ask(`🔑 Enter npm 2FA OTP code (if required, or press Enter to skip): `)
		otpFlag = otpAnswer ? ` --otp=${otpAnswer}` : ''
	}

	if (!isYesFlag && !guardConfirmed) {
		const confirm = await prompt.ask(`Proceed with syncing dist-tag '${targetTag}' on ${packagesToSync.length} package(s)? (Y/n): `)
		if (confirm.toLowerCase() === 'n' || confirm.toLowerCase() === 'no') {
			console.log(`${c.yellow}Tag synchronization cancelled.${c.reset}`)
			if (!options.prompt) prompt.close()
			return []
		}
	}
	if (!options.prompt) prompt.close()

	const results = []
	for (const item of packagesToSync) {
		const finalVer = targetVersion || item.localVersion
		const resultItem = { name: item.name, targetVersion: finalVer, targetChannel: targetTag, status: 'pending', details: '' }
		results.push(resultItem)
		console.log(`Setting dist-tag '${targetTag}' on ${item.name}@${finalVer}...`)

		if (dryRun) {
			console.log(`   ${c.dim}[dry-run] npm dist-tag add ${item.name}@${finalVer} ${targetTag}${otpFlag}${c.reset}`)
			resultItem.status = 'simulated'
			resultItem.details = `Simulated dist-tag add '${targetTag}' -> ${finalVer}`
			continue
		}

		let updated = false
		let attempt = 0
		while (!updated && attempt < 3) {
			attempt++
			try {
				execFn(`npm dist-tag add ${item.name}@${finalVer} ${targetTag}${otpFlag}`, { stdio: 'inherit' })
				updated = true
				resultItem.status = 'updated'
				resultItem.details = `Set dist-tag '${targetTag}' -> ${finalVer}`
				console.log(`   ✅ ${c.green}Updated ${item.name} dist-tag '${targetTag}' -> ${finalVer}${c.reset}`)
			} catch (err) {
				console.error(`   ${c.red}❌ Failed to update ${item.name} (attempt ${attempt}/3):${c.reset}`, err.message)
				if (attempt < 3) {
					const retryPrompt = createPrompt()
					const ans = (await retryPrompt.ask(`   🔑 Enter new 2FA OTP code to retry ${item.name} (or 's' to skip, 'a' to abort): `)).trim()
					retryPrompt.close()
					if (ans.toLowerCase() === 'a' || ans.toLowerCase() === 'abort') {
						console.error(`\n${c.yellow}⚠️ Tag synchronization aborted by operator.${c.reset}`)
						resultItem.status = 'failed'
						resultItem.details = 'Aborted by operator'
						for (let j = packagesToSync.indexOf(item) + 1; j < packagesToSync.length; j++) {
							const rem = packagesToSync[j]
							results.push({ name: rem.name, targetVersion: targetVersion || rem.localVersion, targetChannel: targetTag, status: 'skipped', details: 'Not attempted (aborted)' })
						}
						console.log(formatSummaryTable(results, { title: 'Dist-Tag Synchronization Summary', isDryRun: dryRun }))
						return results
					}
					if (ans.toLowerCase() === 's' || ans.toLowerCase() === 'skip') {
						console.warn(`   ${c.yellow}⚠️ Skipping ${item.name}...${c.reset}`)
						resultItem.status = 'skipped'
						resultItem.details = 'Skipped by operator'
						break
					}
					if (ans) otpFlag = ` --otp=${ans}`
				} else {
					resultItem.status = 'failed'
					resultItem.details = 'Max retries exhausted'
					console.error(`\n${c.red}❌ Max retries reached for ${item.name}.${c.reset}`)
				}
			}
		}
	}

	console.log(formatSummaryTable(results, { title: 'Dist-Tag Synchronization Summary', isDryRun: dryRun }))
	return results
}

/** Executes the publishing loop for a prepared release plan with cascade abort protection. */
export async function executeReleasePlan(releasePlan, packageSnapshots, options = {}) {
	const dryRun = options.isDryRun !== undefined ? options.isDryRun : isDryRun
	const execFn = options.execFn || execSync
	const askFn = options.askFn || null
	const publishedPackages = options.publishedPackages || new Set()
	const results = options.results || releasePlan.map(item => ({
		name: item.name, targetVersion: item.targetVersion, targetChannel: item.targetChannel,
		currentVersion: item.currentVersion, status: 'pending', details: ''
	}))
	let otpFlag = options.otpFlag || ''

	const toolkitItem = releasePlan.find(p => p.name === '@katlux/toolkit')
	const providersItem = releasePlan.find(p => p.name === '@katlux/providers')
	const mcpItem = releasePlan.find(p => p.name === '@katlux/mcp')
	const unavailablePackages = new Set()

	const restorePackage = (item) => {
		if (packageSnapshots?.has(item.jsonPath)) fs.writeFileSync(item.jsonPath, packageSnapshots.get(item.jsonPath), 'utf-8')
	}

	const allowForceLatest = options.forceLatest !== undefined ? options.forceLatest : forceLatest
	if (!dryRun && !allowForceLatest) {
		const unsafeLatest = releasePlan.filter(
			item => item.targetChannel === 'latest' && isPrereleaseVersion(item.targetVersion)
		)
		if (unsafeLatest.length > 0) {
			const list = unsafeLatest.map(i => `${i.name}@${i.targetVersion}`).join(', ')
			throw new Error(
				`Pre-release version(s) cannot be published with 'latest' dist-tag without --force-latest: ${list}`
			)
		}
	}

	if (!dryRun && !options.alreadyPrepared) {
		prepareAndPrebuild(releasePlan, packageSnapshots, { isDryRun: false, execFn })
	}

	for (let i = 0; i < releasePlan.length; i++) {
		const item = releasePlan[i]
		const itemResult = results[i]
		const blockedBy = findBlockedUpstream(item, unavailablePackages)
		if (blockedBy) {
			if (!dryRun) restorePackage(item)
			itemResult.status = 'reverted'
			itemResult.details = `Aborted: upstream dependency ${blockedBy} was not published`
			unavailablePackages.add(item.name)
			console.error(`   ${c.red}🛑 Aborting ${item.name}: upstream dependency ${blockedBy} was not published.${c.reset}`)
			continue
		}

		console.log(`\n🚀 Processing ${c.bold}${item.name}${c.reset} → ${c.green}${item.targetVersion}${c.reset} (${item.targetChannel})...`)
		if (dryRun) {
			console.log(`   ${c.dim}[dry-run] Update ${item.jsonPath} version to ${item.targetVersion}${c.reset}`)
			if (toolkitItem && item.name !== '@katlux/toolkit') console.log(`   ${c.dim}[dry-run] Sync dependency @katlux/toolkit to ^${toolkitItem.targetVersion}${c.reset}`)
			if (providersItem && item.name !== '@katlux/providers') console.log(`   ${c.dim}[dry-run] Sync dependency @katlux/providers to ^${providersItem.targetVersion}${c.reset}`)
			if (mcpItem && item.name === '@katlux/toolkit') console.log(`   ${c.dim}[dry-run] Sync katlux.mcpVersion in @katlux/toolkit to ${mcpItem.targetVersion}${c.reset}`)
			console.log(`   ${c.dim}[dry-run] cd ${item.dir} && npm publish --tag ${item.targetChannel} --access public --ignore-scripts${c.reset}`)
			console.log(`   ✅ ${item.name} simulated successfully`)
			itemResult.status = 'simulated'
			itemResult.details = 'Simulated publish'
			continue
		}

		try {
			let published = false
			let attempt = 0
			while (!published && attempt < 3) {
				attempt++
				try {
					console.log(`   Publishing to npm with tag '${item.targetChannel}' (--ignore-scripts)...`)
					execFn(`npm publish --tag ${item.targetChannel} --access public --ignore-scripts${otpFlag}`, { cwd: item.dir, stdio: 'inherit' })
					published = true
					publishedPackages.add(item.name)
					itemResult.status = 'published'
					itemResult.details = `Published to npm (tag: ${item.targetChannel})`
					console.log(`   ✅ ${c.green}${item.name}@${item.targetVersion} published successfully!${c.reset}`)
				} catch (err) {
					console.error(`   ${c.red}❌ Publish failed on ${item.name} (attempt ${attempt}/3):${c.reset}`, err.message)
					if (attempt < 3) {
						let retryAnswer = ''
						const retryQuestion = `   🔑 Enter new 2FA OTP code to retry ${item.name} (or 's' to skip, 'a' to abort): `
						if (askFn) retryAnswer = await askFn(retryQuestion)
						else {
							const retryPrompt = createPrompt()
							retryAnswer = await retryPrompt.ask(retryQuestion)
							retryPrompt.close()
						}
						const ans = (retryAnswer || '').trim()
						if (ans.toLowerCase() === 'a' || ans.toLowerCase() === 'abort') {
							console.error(`\n${c.yellow}⚠️ Release aborted by operator. Rolling back unpublished packages...${c.reset}`)
							restorePackage(item)
							itemResult.status = 'failed'
							itemResult.details = `Aborted during attempt ${attempt}`
							unavailablePackages.add(item.name)
							for (let j = i + 1; j < releasePlan.length; j++) {
								results[j].status = 'reverted'
								results[j].details = 'Not attempted (release aborted)'
							}
							restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
							return { results, publishedPackages, aborted: true, exitCode: 1, failedItem: item }
						}
						if (ans.toLowerCase() === 's' || ans.toLowerCase() === 'skip') {
							console.warn(`   ${c.yellow}⚠️ Skipping ${item.name}. Reverting package.json to original version...${c.reset}`)
							restorePackage(item)
							itemResult.status = 'skipped'
							itemResult.details = 'Skipped by operator'
							unavailablePackages.add(item.name)
							if (CORE_PACKAGES.has(item.name)) console.warn(`   ${c.red}🛑 Core package ${item.name} was skipped. Dependent packages will be aborted.${c.reset}`)
							break
						}
						if (ans) otpFlag = ` --otp=${ans}`
					} else {
						console.error(`\n${c.red}❌ Max publish retries reached for ${item.name}.${c.reset}`)
						restorePackage(item)
						itemResult.status = 'failed'
						itemResult.details = 'Max retries exhausted'
						unavailablePackages.add(item.name)
						for (let j = i + 1; j < releasePlan.length; j++) {
							results[j].status = 'reverted'
							results[j].details = 'Not attempted (prior package failed)'
						}
						restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
						return { results, publishedPackages, aborted: true, exitCode: 1, failedItem: item, maxRetriesExhausted: true }
					}
				}
			}
		} catch (err) {
			console.error(`   ${c.red}❌ Error preparing ${item.name}:${c.reset}`, err.message)
			restorePackage(item)
			itemResult.status = 'failed'
			itemResult.details = `Preparation error: ${err.message}`
			unavailablePackages.add(item.name)
			for (let j = i + 1; j < releasePlan.length; j++) {
				results[j].status = 'reverted'
				results[j].details = 'Not attempted (prior error)'
			}
			restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
			return { results, publishedPackages, aborted: true, exitCode: 1, failedItem: item }
		}
	}

	restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
	const hasFailureOrRevert = results.some(r => r.status === 'failed' || r.status === 'reverted')
	return { results, publishedPackages, aborted: hasFailureOrRevert, exitCode: hasFailureOrRevert ? 1 : 0 }
}

