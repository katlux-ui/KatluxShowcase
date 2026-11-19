#!/usr/bin/env node
import path from 'path'
import { fileURLToPath } from 'url'
import {
	REPO_ROOT,
	getCliOption,
	hasCliFlag,
	isDryRun,
	isSyncTags,
	isYes,
	isAll,
	forceLatest,
	targetPkgArg,
	atomicTagArg,
	explicitVersionArg,
	explicitOtpArg,
	skipPreflight,
	skipChangelog,
	updateChangelog,
	c,
	getPackages,
	createPrompt
} from './scripts/publish/cliAndConfig.mjs'
import {
	ALLOWED_CHANNELS,
	CORE_PACKAGES,
	parseVersion,
	isPrereleaseVersion,
	suggestNextVersion,
	sortPackagesTopologically,
	snapshotPackageJsons,
	restoreUnpublishedPackages,
	formatSummaryTable,
	isDependentOnPackage,
	findBlockedUpstream,
	applyReleasePlanToPackageJsons,
	prebuildPackages,
	prepareAndPrebuild,
	runPreflight
} from './scripts/publish/versioningAndPlans.mjs'
import {
	syncSkillDocs,
	parseConventionalCommit,
	getCommitsSinceLastTag,
	generateChangelogSection,
	validateChangelog,
	syncChangelog,
	syncReadmeVersions
} from './scripts/publish/changelogAndDocs.mjs'
import { runSyncTags, executeReleasePlan } from './scripts/publish/releaseExecutor.mjs'

export {
	getCliOption,
	hasCliFlag,
	isDryRun,
	isSyncTags,
	isYes,
	isAll,
	forceLatest,
	targetPkgArg,
	atomicTagArg,
	explicitVersionArg,
	explicitOtpArg,
	skipPreflight,
	skipChangelog,
	updateChangelog,
	c,
	getPackages,
	createPrompt,
	ALLOWED_CHANNELS,
	CORE_PACKAGES,
	parseVersion,
	isPrereleaseVersion,
	suggestNextVersion,
	sortPackagesTopologically,
	snapshotPackageJsons,
	restoreUnpublishedPackages,
	formatSummaryTable,
	isDependentOnPackage,
	findBlockedUpstream,
	applyReleasePlanToPackageJsons,
	prebuildPackages,
	prepareAndPrebuild,
	runPreflight,
	syncSkillDocs,
	parseConventionalCommit,
	getCommitsSinceLastTag,
	generateChangelogSection,
	validateChangelog,
	syncChangelog,
	syncReadmeVersions,
	runSyncTags,
	executeReleasePlan
}

async function selectPackages(pkgs, prompt) {
	if (targetPkgArg) {
		const query = targetPkgArg.trim().toLowerCase()
		const matched = pkgs.filter(p => p.name.toLowerCase() === query || p.folder.toLowerCase() === query || p.name.toLowerCase().includes(query))
		if (matched.length === 0) {
			console.error(`${c.red}No package found matching '${targetPkgArg}'.${c.reset}`)
			process.exit(1)
		}
		console.log(`🎯 Targeting package(s): ${c.bold}${matched.map(p => p.name).join(', ')}${c.reset}\n`)
		return matched
	}
	if (isAll) return [...pkgs]

	console.log(`${c.bold}Available Packages:${c.reset}`)
	pkgs.forEach((p, idx) => {
		const parsed = parseVersion(p.version)
		const tagBadge = parsed.channel === 'latest' ? `${c.green}[latest]${c.reset}` : `${c.magenta}[${parsed.channel}]${c.reset}`
		console.log(`  ${c.cyan}${idx + 1}${c.reset}) ${c.bold}${p.name}${c.reset} ${c.dim}(current: ${p.version})${c.reset} ${tagBadge}`)
	})
	console.log(`  ${c.cyan}a${c.reset}) ${c.bold}Select ALL packages${c.reset}`)

	const sel = (await prompt.ask(`\n${c.bold}Select package(s) to publish (e.g. 1,3 or 1-4 or 'a' for all): ${c.reset}`)).trim().toLowerCase()
	if (sel === 'a' || sel === 'all' || sel === '*') return [...pkgs]
	if (!sel) return []

	const indices = new Set()
	for (const part of sel.split(/[\s,]+/)) {
		if (part.includes('-')) {
			const [start, end] = part.split('-').map(n => parseInt(n, 10))
			if (!isNaN(start) && !isNaN(end)) {
				for (let i = start; i <= end; i++) if (i >= 1 && i <= pkgs.length) indices.add(i - 1)
			}
		} else {
			const idx = parseInt(part, 10)
			if (!isNaN(idx) && idx >= 1 && idx <= pkgs.length) indices.add(idx - 1)
		}
	}
	return Array.from(indices).map(i => pkgs[i])
}

async function buildInteractiveReleasePlan(selectedPkgs, prompt) {
	console.log(`\n${c.bold}Configuring release for ${selectedPkgs.length} package(s):${c.reset}\n`)
	const plan = []
	for (const pkg of selectedPkgs) {
		const parsed = parseVersion(pkg.version)
		console.log(`─────────────────────────────────────────────────────`)
		console.log(`📦 ${c.bold}${pkg.name}${c.reset} ${c.dim}(current: ${pkg.version})${c.reset}`)

		let targetChannel = parsed.channel
		if (atomicTagArg && ALLOWED_CHANNELS.includes(atomicTagArg.toLowerCase())) {
			targetChannel = atomicTagArg.toLowerCase()
			console.log(`   Channel / npm dist-tag set via flag: ${c.green}${targetChannel}${c.reset}`)
		} else if (isYes) {
			console.log(`   Channel / npm dist-tag defaulted (-y): ${c.green}${targetChannel}${c.reset}`)
		} else {
			while (true) {
				const chosen = (await prompt.ask(`   Channel / npm dist-tag [${c.cyan}alpha${c.reset}|${c.cyan}beta${c.reset}|${c.cyan}rc${c.reset}|${c.cyan}latest${c.reset}] (default: ${c.green}${parsed.channel}${c.reset}): `)).trim().toLowerCase() || parsed.channel
				if (ALLOWED_CHANNELS.includes(chosen)) {
					targetChannel = chosen
					break
				}
				console.log(`   ${c.red}Invalid channel '${chosen}'. Must be one of: ${ALLOWED_CHANNELS.join(', ')}${c.reset}`)
			}
		}

		const suggestedVersion = suggestNextVersion(pkg.version, targetChannel)
		let targetVersion = suggestedVersion
		if (explicitVersionArg) {
			targetVersion = explicitVersionArg
			console.log(`   Target version set via flag: ${c.green}${targetVersion}${c.reset}`)
		} else if (isYes) {
			console.log(`   Target version defaulted (-y): ${c.green}${targetVersion}${c.reset}`)
		} else {
			targetVersion = (await prompt.ask(`   New version (default: ${c.green}${suggestedVersion}${c.reset}): `)) || suggestedVersion
		}

		if (targetChannel === 'latest' && isPrereleaseVersion(targetVersion) && !forceLatest) {
			if (isYes) {
				console.error(`${c.red}❌ Refusing to publish pre-release ${pkg.name}@${targetVersion} with 'latest' dist-tag without --force-latest.${c.reset}`)
				process.exit(1)
			}
			const confirmLatest = (await prompt.ask(`   ${c.yellow}⚠️  Assign 'latest' dist-tag to pre-release ${targetVersion}? (y/N): ${c.reset}`)).trim().toLowerCase()
			if (confirmLatest !== 'y' && confirmLatest !== 'yes') {
				console.error(`${c.red}❌ Release cancelled: pre-release version cannot use 'latest' dist-tag without confirmation.${c.reset}`)
				process.exit(1)
			}
		}

		plan.push({ ...pkg, currentVersion: pkg.version, targetVersion, targetChannel })
	}
	return sortPackagesTopologically(plan)
}

export async function main() {
	console.log(`\n${c.bold}${c.cyan}📦 Katlux Monorepo Release Tool${c.reset}${isDryRun ? ` ${c.yellow}(DRY-RUN MODE)${c.reset}` : ''}\n`)
	const pkgs = getPackages()
	if (pkgs.length === 0) {
		console.error(`${c.red}No publishable packages found in packages/ directory.${c.reset}`)
		process.exit(1)
	}

	const packageSnapshots = snapshotPackageJsons(pkgs)
	if (isSyncTags) {
		await runSyncTags(pkgs)
		return
	}

	const prompt = createPrompt()
	const selectedPkgs = await selectPackages(pkgs, prompt)
	if (selectedPkgs.length === 0) {
		console.log(`${c.yellow}No packages selected. Exiting.${c.reset}`)
		prompt.close()
		return
	}

	const releasePlan = await buildInteractiveReleasePlan(selectedPkgs, prompt)
	console.log(`\n${c.bold}📋 Release Plan Summary (Topologically Sorted):${c.reset}`)
	console.log(`─────────────────────────────────────────────────────────────────────────────`)
	console.log(`${'Package'.padEnd(30)} ${'Current'.padEnd(18)} ${'Next'.padEnd(18)} ${'Tag'}`)
	console.log(`─────────────────────────────────────────────────────────────────────────────`)
	for (const item of releasePlan) {
		console.log(`${c.bold}${item.name.padEnd(30)}${c.reset} ${item.currentVersion.padEnd(18)} ${c.green}${item.targetVersion.padEnd(18)}${c.reset} ${c.cyan}${item.targetChannel}${c.reset}`)
	}
	console.log(`─────────────────────────────────────────────────────────────────────────────\n`)

	if (!isYes) {
		const confirm = await prompt.ask(`${c.bold}Proceed with release? (Y/n): ${c.reset}`)
		if (confirm.toLowerCase() === 'n' || confirm.toLowerCase() === 'no') {
			prompt.close()
			console.log(`${c.yellow}Release cancelled.${c.reset}`)
			return
		}
	}
	prompt.close()

	const changelogPath = path.join(REPO_ROOT, 'CHANGELOG.md')
	if (!skipChangelog) {
		try {
			const validation = validateChangelog(changelogPath, releasePlan, { willAutoGenerate: updateChangelog })
			console.log(`${c.green}✅ CHANGELOG.md validated (${validation.releaseSectionsCount} release section(s)).${c.reset}`)
		} catch (err) {
			console.error(`${c.red}❌ ${err.message}${c.reset}`)
			if (!isDryRun) process.exit(1)
		}
	}

	if (!isDryRun) runPreflight()

	const publishedPackages = new Set()
	const results = releasePlan.map(item => ({
		name: item.name, targetVersion: item.targetVersion, targetChannel: item.targetChannel,
		currentVersion: item.currentVersion, status: 'pending', details: ''
	}))

	const handleInterrupt = (signal) => {
		console.warn(`\n\n${c.yellow}⚠️ Received ${signal}. Restoring unpublished package.json files...${c.reset}`)
		const restored = restoreUnpublishedPackages(releasePlan, publishedPackages, packageSnapshots)
		if (restored.length > 0) console.log(`   ${c.yellow}Restored ${restored.length} package.json file(s): ${restored.join(', ')}${c.reset}`)
		if (publishedPackages.size > 0 && !isDryRun) {
			const publishedItems = releasePlan.filter(item => publishedPackages.has(item.name))
			try {
				if (updateChangelog && !skipChangelog) {
					syncChangelog(changelogPath, publishedItems, { isDryRun: false })
				}
				syncSkillDocs(publishedItems, { isDryRun: false })
				syncReadmeVersions(publishedItems, { isDryRun: false })
			} catch (syncErr) {
				console.warn(`   ${c.yellow}⚠️ Partial doc sync during ${signal} cleanup: ${syncErr.message}${c.reset}`)
			}
		}
		for (const r of results) {
			if (!publishedPackages.has(r.name) && r.status !== 'skipped' && r.status !== 'failed') {
				r.status = 'reverted'
				r.details = `Aborted due to ${signal}`
			}
		}
		console.log(formatSummaryTable(results, { isDryRun }))
		process.exit(130)
	}

	const onSigint = () => handleInterrupt('SIGINT')
	const onSigterm = () => handleInterrupt('SIGTERM')
	process.once('SIGINT', onSigint)
	process.once('SIGTERM', onSigterm)

	try {
		if (!isDryRun) {
			try {
				prepareAndPrebuild(releasePlan, packageSnapshots, { isDryRun })
			} catch {
				console.error(`${c.red}Release aborted due to pre-build failure.${c.reset}`)
				process.exit(1)
			}
		}

		let otpFlag = explicitOtpArg ? ` --otp=${explicitOtpArg}` : ''
		if (!isDryRun && !otpFlag) {
			console.log(`${c.green}✅ All packages pre-built and ready!${c.reset}`)
			const otpPrompt = createPrompt()
			const otp = await otpPrompt.ask(`🔑 Enter your npm 2FA OTP code (or press Enter to skip): `)
			otpPrompt.close()
			otpFlag = otp ? ` --otp=${otp}` : ''
		}

		const execResult = await executeReleasePlan(releasePlan, packageSnapshots, {
			isDryRun, otpFlag, results, publishedPackages, alreadyPrepared: !isDryRun
		})

		const publishedPlan = releasePlan.filter(p => publishedPackages.has(p.name))
		if (publishedPlan.length > 0 || isDryRun) {
			const effectivePlan = isDryRun ? releasePlan : publishedPlan
			if (updateChangelog) {
				const primaryTarget = effectivePlan.find(p => p.name === '@katlux/toolkit')?.targetVersion || effectivePlan[0]?.targetVersion
				const changelogResult = syncChangelog(changelogPath, { version: primaryTarget, releasePlan: effectivePlan, isDryRun })
				if (changelogResult.updated) {
					const verb = isDryRun ? `${c.dim}[dry-run] Would insert` : `${c.green}✅ Inserted`
					console.log(`${verb} CHANGELOG.md section for [${changelogResult.version}]${c.reset}`)
				}
			}
			syncSkillDocs(effectivePlan, isDryRun)
			syncReadmeVersions(effectivePlan, isDryRun)
		}

		console.log(formatSummaryTable(results, { isDryRun }))
		if (execResult.maxRetriesExhausted && execResult.failedItem) {
			const failedItem = execResult.failedItem
			console.error(`${c.yellow}💡 Recovery guidance:${c.reset}`)
			console.error(`   If publish succeeded on npm but tag assignment failed, run:`)
			console.error(`     npm dist-tag add ${failedItem.name}@${failedItem.targetVersion} ${failedItem.targetChannel}`)
			console.error(`   To resume with remaining packages, re-run: npm run release`)
		}

		if (results.some(r => r.status === 'failed')) {
			console.error(`\n${c.red}❌ Release completed with failures. Check summary table above.${c.reset}\n`)
			process.exit(1)
		} else if (results.some(r => r.status === 'reverted')) {
			console.error(`\n${c.red}❌ Release partially aborted: dependent packages were reverted due to skipped upstream dependencies. Check summary table above.${c.reset}\n`)
			process.exit(1)
		} else if (results.some(r => r.status === 'skipped')) {
			console.warn(`\n${c.yellow}⚠️ Release completed with skipped packages. Check summary table above.${c.reset}\n`)
		} else {
			console.log(`\n${c.bold}${c.green}🎉 Release process finished successfully!${c.reset}\n`)
		}
	} finally {
		process.removeListener('SIGINT', onSigint)
		process.removeListener('SIGTERM', onSigterm)
	}
}

const isDirectExecution = () => {
	if (!process.argv[1]) return false
	try {
		return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
	} catch {
		return false
	}
}

if (isDirectExecution()) {
	main().catch(err => {
		console.error(`${c.red}Fatal release error:${c.reset}`, err)
		process.exit(1)
	})
}
